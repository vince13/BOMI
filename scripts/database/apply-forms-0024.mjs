#!/usr/bin/env node
/**
 * Apply 0024 forms foundation + 024 RLS to the hosted database.
 * Additive only: four new tables, five templates, two public-link functions.
 * Requires HOSTED_EXECUTION_APPROVED=1 and a fresh backup.
 * Refuses if the tables already exist; run verify-only with FORMS_VERIFY_ONLY=1.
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
      event: "forms_0024_refused",
      need: ["HOSTED_EXECUTION_APPROVED=1", "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const files = [
  "database/migrations/0024_forms_foundation.sql",
  "database/policies/024_forms_rls.sql",
];

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const checks = {};
  const tables = await client.query(
    `SELECT relname, relrowsecurity, relforcerowsecurity
       FROM pg_class
      WHERE relname IN ('form_templates','form_instances','form_attachments','document_links')`,
  );
  checks.tables = tables.rows.length;
  checks.rls = tables.rows.every((row) => row.relrowsecurity && row.relforcerowsecurity);
  const templates = await client.query(
    "SELECT count(*)::int n FROM form_templates WHERE status='active' AND tenant_id IS NULL",
  );
  checks.platform_templates = templates.rows[0].n;
  const functions = await client.query(
    `SELECT to_regprocedure('bomi.form_public_get(text)') IS NOT NULL AS get,
            to_regprocedure('bomi.form_public_submit(text,jsonb,text,text)') IS NOT NULL AS submit`,
  );
  checks.public_functions = functions.rows[0].get && functions.rows[0].submit;
  const policies = await client.query(
    `SELECT tablename, count(*)::int n
       FROM pg_policies
      WHERE tablename IN ('form_templates','form_instances','form_attachments','document_links')
      GROUP BY tablename`,
  );
  checks.policies = Object.fromEntries(policies.rows.map((row) => [row.tablename, row.n]));
  const triggers = await client.query(
    `SELECT tgname FROM pg_trigger
      WHERE tgrelid='public.form_instances'::regclass AND NOT tgisinternal ORDER BY 1`,
  );
  checks.triggers = triggers.rows.map((row) => row.tgname);
  const ok =
    checks.tables === 4 &&
    checks.rls &&
    checks.platform_templates === 5 &&
    checks.public_functions &&
    checks.policies.form_templates >= 3 &&
    checks.policies.form_instances >= 3 &&
    checks.policies.form_attachments >= 2 &&
    checks.policies.document_links >= 2 &&
    checks.triggers.includes("form_instances_enforce") &&
    checks.triggers.includes("form_instances_audit");
  return { ok, checks };
}

try {
  const existing = await client.query(
    "SELECT to_regclass('public.form_templates') IS NOT NULL AS present",
  );
  if (verifyOnly) {
    const result = await verify();
    console.log(JSON.stringify({ event: "forms_0024_verify", ...result }));
    process.exitCode = result.ok ? 0 : 1;
  } else {
    if (existing.rows[0].present) {
      console.error(
        JSON.stringify({
          event: "forms_0024_refused",
          reason: "form_templates already exists; use FORMS_VERIFY_ONLY=1",
        }),
      );
      process.exitCode = 2;
    } else {
      await client.query("BEGIN");
      for (const file of files) await client.query(readFileSync(path.join(root, file), "utf8"));
      const result = await verify();
      if (!result.ok) throw new Error("post-apply verification failed");
      await client.query("COMMIT");
      console.log(JSON.stringify({ event: "forms_0024_applied", ...result }));
    }
  }
} catch (error) {
  try {
    await client.query("ROLLBACK");
  } catch {
    /* noop */
  }
  console.error(JSON.stringify({ event: "forms_0024_fail", reason: error.message }));
  process.exitCode = 1;
} finally {
  await client.end();
}
