#!/usr/bin/env node
/**
 * Apply 0029 daily-expense vendor directory and one-form-per-day index,
 * then policy 026 vendor RLS, to hosted.
 * Additive: one table, one trigger function, two triggers, one unique index, three policies.
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 * FORMS_0029_VERIFY_ONLY=1 verifies only.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.FORMS_0029_VERIFY_ONLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!approved || !url) {
  console.error(
    JSON.stringify({
      event: "forms_0029_refused",
      need: ["HOSTED_EXECUTION_APPROVED=1", "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const files = [
  "database/migrations/0029_daily_expense_vendors_and_dates.sql",
  "database/policies/026_expense_vendors_rls.sql",
];

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const checks = {};
  const objects = await client.query(
    `SELECT
       to_regclass('public.expense_vendors') IS NOT NULL AS vendor_table,
       to_regprocedure('bomi.enforce_expense_vendor_write()') IS NOT NULL AS vendor_fn,
       EXISTS (
         SELECT 1 FROM information_schema.columns
          WHERE table_schema='public' AND table_name='expense_vendors'
            AND column_name='name_key'
       ) AS name_key_column,
       EXISTS (
         SELECT 1 FROM pg_indexes
          WHERE schemaname='public' AND indexname='form_instances_daily_expense_one_per_day'
       ) AS one_per_day_index,
       EXISTS (
         SELECT 1 FROM pg_trigger
          WHERE tgrelid='public.expense_vendors'::regclass
            AND tgname='expense_vendors_enforce' AND NOT tgisinternal
       ) AS vendor_trigger,
       EXISTS (
         SELECT 1 FROM pg_trigger
          WHERE tgrelid='public.expense_vendors'::regclass
            AND tgname='expense_vendors_audit' AND NOT tgisinternal
       ) AS vendor_audit`,
  );
  Object.assign(checks, objects.rows[0]);

  const policies = await client.query(
    `SELECT count(*)::int AS vendor_policies
       FROM pg_policies
      WHERE schemaname='public' AND tablename='expense_vendors'`,
  );
  checks.vendor_policies = policies.rows[0].vendor_policies === 3;

  const rls = await client.query(
    `SELECT relrowsecurity, relforcerowsecurity
       FROM pg_class WHERE relname='expense_vendors'`,
  );
  checks.rls_force =
    rls.rows[0]?.relrowsecurity === true && rls.rows[0]?.relforcerowsecurity === true;

  const privileges = await client.query(
    `SELECT
       has_table_privilege('bomi_app','public.expense_vendors','SELECT') AS select_ok,
       has_table_privilege('bomi_app','public.expense_vendors','INSERT') AS insert_ok,
       has_table_privilege('bomi_app','public.expense_vendors','UPDATE') AS update_ok,
       has_function_privilege('bomi_app','bomi.enforce_expense_vendor_write()','EXECUTE') AS fn_exec`,
  );
  Object.assign(checks, privileges.rows[0]);

  const duplicates = await client.query(
    `SELECT count(*)::int AS duplicate_days FROM (
       SELECT tenant_id, created_by, data->>'purchaseDate' AS day
         FROM public.form_instances
        WHERE template_code='daily_expense'
          AND status <> 'void'
          AND data->>'purchaseDate' IS NOT NULL
        GROUP BY 1,2,3 HAVING count(*) > 1
     ) AS duplicate_rows`,
  );
  checks.no_duplicate_days = duplicates.rows[0].duplicate_days === 0;

  const counts = await client.query(
    `SELECT
       (SELECT count(*)::int FROM public.expense_vendors) AS vendors,
       (SELECT count(*)::int FROM public.form_instances WHERE template_code='daily_expense') AS daily_forms,
       (SELECT count(*)::int FROM public.form_templates WHERE status='active') AS active_templates,
       (SELECT count(*)::int FROM public.form_instances) AS form_instances`,
  );
  const ok = Object.values(checks).every((value) => value === true);
  return { ok, checks, counts: counts.rows[0] };
}

try {
  const existing = await client.query(
    `SELECT to_regclass('public.expense_vendors') IS NOT NULL AS table_exists,
            EXISTS (
              SELECT 1 FROM pg_indexes
               WHERE schemaname='public' AND indexname='form_instances_daily_expense_one_per_day'
            ) AS index_exists`,
  );
  if (verifyOnly) {
    const result = await verify();
    console.log(JSON.stringify({ event: "forms_0029_verify", ...result }));
    process.exitCode = result.ok ? 0 : 1;
  } else if (existing.rows[0].table_exists || existing.rows[0].index_exists) {
    console.error(
      JSON.stringify({
        event: "forms_0029_refused",
        reason: "0029 already present; use FORMS_0029_VERIFY_ONLY=1",
      }),
    );
    process.exitCode = 2;
  } else {
    await client.query("BEGIN");
    for (const file of files) await client.query(readFileSync(path.join(root, file), "utf8"));
    const result = await verify();
    if (!result.ok) throw new Error("post-apply verification failed");
    await client.query("COMMIT");
    console.log(JSON.stringify({ event: "forms_0029_applied", ...result }));
  }
} catch (error) {
  try {
    await client.query("ROLLBACK");
  } catch {
    /* noop */
  }
  console.error(JSON.stringify({ event: "forms_0029_fail", reason: error.message }));
  process.exitCode = 1;
} finally {
  await client.end();
}
