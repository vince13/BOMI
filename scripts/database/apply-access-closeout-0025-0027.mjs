#!/usr/bin/env node
/**
 * Apply 0025 membership status control, 0026 role-template metadata and 0027 resend audit to hosted.
 * Additive: one function, one audit trigger, two read policies and one nullable column.
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 * Refuses if the function or column already exists; FORMS_VERIFY_ONLY=1 verifies only.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.FORMS_VERIFY_ONLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!approved || !url) {
  console.error(
    JSON.stringify({
      event: "access_closeout_refused",
      need: ["HOSTED_EXECUTION_APPROVED=1", "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const files = [
  "database/migrations/0025_membership_status_control.sql",
  "database/migrations/0026_employment_role_template.sql",
  "database/migrations/0027_invitation_resend_audit.sql",
];

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const checks = {};
  const fn = await client.query(
    "SELECT to_regprocedure('bomi.set_tenant_membership_status(uuid,text)') IS NOT NULL AS ok",
  );
  checks.function = fn.rows[0].ok;
  const trigger = await client.query(
    `SELECT count(*)::int n FROM pg_trigger
      WHERE tgrelid='public.tenant_memberships'::regclass
        AND tgname='tenant_memberships_audit' AND NOT tgisinternal`,
  );
  checks.audit_trigger = trigger.rows[0].n === 1;
  const policies = await client.query(
    `SELECT tablename, policyname FROM pg_policies
      WHERE policyname IN ('tenant_memberships_admin_select','user_accounts_tenant_admin_select')`,
  );
  checks.policies = policies.rows.length === 2;
  const column = await client.query(
    `SELECT is_nullable FROM information_schema.columns
      WHERE table_schema='public' AND table_name='employments' AND column_name='role_template_id'`,
  );
  checks.role_column = column.rows[0]?.is_nullable === "YES";
  const execute = await client.query(
    `SELECT has_function_privilege('bomi_app','bomi.set_tenant_membership_status(uuid,text)','EXECUTE') AS ok`,
  );
  checks.bomi_app_execute = execute.rows[0].ok === true;
  const resend = await client.query(
    `SELECT to_regprocedure('bomi.record_invitation_resend(uuid,text)') IS NOT NULL AS ok,
            has_function_privilege('bomi_app','bomi.record_invitation_resend(uuid,text)','EXECUTE') AS exec`,
  );
  checks.resend_audit_function = resend.rows[0].ok === true;
  checks.resend_audit_execute = resend.rows[0].exec === true;
  const ok = Object.values(checks).every(Boolean);
  return { ok, checks };
}

try {
  const existing = await client.query(
    `SELECT to_regprocedure('bomi.set_tenant_membership_status(uuid,text)') IS NOT NULL AS fn,
            EXISTS (
              SELECT 1 FROM information_schema.columns
               WHERE table_schema='public' AND table_name='employments' AND column_name='role_template_id'
            ) AS col,
            to_regprocedure('bomi.record_invitation_resend(uuid,text)') IS NOT NULL AS resend`,
  );
  if (verifyOnly) {
    const result = await verify();
    console.log(JSON.stringify({ event: "access_closeout_verify", ...result }));
    process.exitCode = result.ok ? 0 : 1;
  } else if (existing.rows[0].fn || existing.rows[0].col || existing.rows[0].resend) {
    console.error(
      JSON.stringify({
        event: "access_closeout_refused",
        reason: "0025, 0026 or 0027 already present; use FORMS_VERIFY_ONLY=1",
      }),
    );
    process.exitCode = 2;
  } else {
    await client.query("BEGIN");
    for (const file of files) await client.query(readFileSync(path.join(root, file), "utf8"));
    const result = await verify();
    if (!result.ok) throw new Error("post-apply verification failed");
    await client.query("COMMIT");
    console.log(JSON.stringify({ event: "access_closeout_applied", ...result }));
  }
} catch (error) {
  try {
    await client.query("ROLLBACK");
  } catch {
    /* noop */
  }
  console.error(JSON.stringify({ event: "access_closeout_fail", reason: error.message }));
  process.exitCode = 1;
} finally {
  await client.end();
}
