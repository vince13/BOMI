#!/usr/bin/env node
/**
 * Apply 0028 forms scope/sharing/daily expense and policy 025 to hosted.
 * Additive: one table, five functions, two triggers, one template and four policies.
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 * FORMS_0028_VERIFY_ONLY=1 verifies only.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.FORMS_0028_VERIFY_ONLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!approved || !url) {
  console.error(
    JSON.stringify({
      event: "forms_0028_refused",
      need: ["HOSTED_EXECUTION_APPROVED=1", "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const files = [
  "database/migrations/0028_forms_scope_sharing_daily_expense.sql",
  "database/policies/025_forms_scope_sharing_rls.sql",
];

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const checks = {};
  const objects = await client.query(
    `SELECT
       to_regclass('public.form_instance_members') IS NOT NULL AS members_table,
       to_regprocedure('bomi.actor_has_any_grant_at(text,uuid)') IS NOT NULL AS scope_fn,
       to_regprocedure('bomi.actor_holds_workflow_permission(text,text,uuid)') IS NOT NULL AS workflow_fn,
       to_regprocedure('bomi.actor_is_shared_on_form(uuid)') IS NOT NULL AS shared_fn,
       to_regprocedure('bomi.enforce_form_instance_member()') IS NOT NULL AS member_trigger_fn,
       to_regprocedure('bomi.enforce_daily_expense_lock()') IS NOT NULL AS daily_trigger_fn,
       EXISTS (
         SELECT 1 FROM pg_trigger
          WHERE tgrelid='public.form_instances'::regclass
            AND tgname='form_instances_daily_expense_lock' AND NOT tgisinternal
       ) AS daily_trigger,
       EXISTS (
         SELECT 1 FROM pg_trigger
          WHERE tgrelid='public.form_instance_members'::regclass
            AND tgname='form_instance_members_enforce' AND NOT tgisinternal
       ) AS member_trigger,
       EXISTS (
         SELECT 1 FROM public.form_templates
          WHERE code='daily_expense' AND status='active'
       ) AS daily_template`,
  );
  Object.assign(checks, objects.rows[0]);

  const policies = await client.query(
    `SELECT
       count(*) FILTER (WHERE tablename='form_instance_members')::int AS member_policies,
       count(*) FILTER (
         WHERE tablename='form_instances' AND policyname='form_instances_select'
       )::int AS select_policy,
       count(*) FILTER (
         WHERE tablename='form_instances' AND policyname='form_instances_update'
       )::int AS update_policy,
       max(CASE WHEN policyname='form_instances_select' THEN qual END) AS select_qual,
       max(CASE WHEN policyname='form_instances_update' THEN qual END) AS update_qual
       FROM pg_policies
      WHERE schemaname='public'
        AND tablename IN ('form_instances','form_instance_members')`,
  );
  const policyRow = policies.rows[0];
  checks.member_policies = policyRow.member_policies === 3;
  checks.scope_select_policy =
    policyRow.select_policy === 1 &&
    String(policyRow.select_qual ?? "").includes("actor_has_any_grant_at");
  checks.creator_update_policy =
    policyRow.update_policy === 1 &&
    String(policyRow.update_qual ?? "").includes("actor_holds_workflow_permission");

  const rls = await client.query(
    `SELECT relname, relrowsecurity, relforcerowsecurity
       FROM pg_class
      WHERE relname IN ('form_instances','form_instance_members')`,
  );
  checks.rls_force =
    rls.rows.length === 2 &&
    rls.rows.every((row) => row.relrowsecurity === true && row.relforcerowsecurity === true);

  const privileges = await client.query(
    `SELECT
       has_table_privilege('bomi_app','public.form_instance_members','SELECT') AS select_ok,
       has_table_privilege('bomi_app','public.form_instance_members','INSERT') AS insert_ok,
       has_table_privilege('bomi_app','public.form_instance_members','DELETE') AS delete_ok,
       has_function_privilege('bomi_app','bomi.actor_has_any_grant_at(text,uuid)','EXECUTE') AS scope_exec,
       has_function_privilege('bomi_app','bomi.actor_is_shared_on_form(uuid)','EXECUTE') AS shared_exec,
       has_function_privilege('bomi_app','bomi.enforce_daily_expense_lock()','EXECUTE') AS daily_exec`,
  );
  Object.assign(checks, privileges.rows[0]);

  const counts = await client.query(
    `SELECT
       (SELECT count(*)::int FROM public.form_templates WHERE status='active') AS active_templates,
       (SELECT count(*)::int FROM public.form_instances) AS form_instances,
       (SELECT count(*)::int FROM public.form_instance_members) AS shared_members,
       (SELECT count(*)::int FROM public.tenants) AS tenants`,
  );
  const ok = Object.values(checks).every((value) => value === true);
  return { ok, checks, counts: counts.rows[0] };
}

try {
  const existing = await client.query(
    `SELECT to_regclass('public.form_instance_members') IS NOT NULL AS table_exists,
            EXISTS (
              SELECT 1 FROM public.form_templates
               WHERE code='daily_expense' AND status='active'
            ) AS template_exists`,
  );
  if (verifyOnly) {
    const result = await verify();
    console.log(JSON.stringify({ event: "forms_0028_verify", ...result }));
    process.exitCode = result.ok ? 0 : 1;
  } else if (existing.rows[0].table_exists || existing.rows[0].template_exists) {
    console.error(
      JSON.stringify({
        event: "forms_0028_refused",
        reason: "0028 already present; use FORMS_0028_VERIFY_ONLY=1",
      }),
    );
    process.exitCode = 2;
  } else {
    await client.query("BEGIN");
    for (const file of files) await client.query(readFileSync(path.join(root, file), "utf8"));
    const result = await verify();
    if (!result.ok) throw new Error("post-apply verification failed");
    await client.query("COMMIT");
    console.log(JSON.stringify({ event: "forms_0028_applied", ...result }));
  }
} catch (error) {
  try {
    await client.query("ROLLBACK");
  } catch {
    /* noop */
  }
  console.error(JSON.stringify({ event: "forms_0028_fail", reason: error.message }));
  process.exitCode = 1;
} finally {
  await client.end();
}
