#!/usr/bin/env node
/**
 * Apply 0087 expense vendor → procurement supplier promotion link columns.
 * Read-only: FORMS_0087_VERIFY_ONLY=1 (requires DATABASE_ADMIN_URL only).
 * Apply: HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const verifyOnly = process.env.FORMS_0087_VERIFY_ONLY === "1";
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
const expectedProject = process.env.SUPABASE_PROJECT_REF?.trim();

if (!url || (!verifyOnly && !approved)) {
  console.error(
    JSON.stringify({
      event: "forms_0087_refused",
      verify_only: verifyOnly,
      need: [
        "DATABASE_ADMIN_URL",
        ...(verifyOnly ? [] : ["HOSTED_EXECUTION_APPROVED=1"]),
      ],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sqlPath = path.join(root, "database/migrations/0087_expense_vendor_procurement_promotion.sql");
const migrationId = "0087";
const migrationFile = "0087_expense_vendor_procurement_promotion.sql";
const prerequisiteMigrations = [
  "0029_daily_expense_vendors_and_dates.sql (expense_vendors table)",
  "0008_procurement_inventory_assets.sql (procurement_suppliers table)",
];

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function inspectHost() {
  const db = await client.query(`SELECT current_database() AS name`);
  const project = url.match(/@db\.([^.]+)\.supabase/)?.[1] ?? null;
  return {
    database: db.rows[0]?.name ?? null,
    project_ref_from_url: project,
    expected_project_ref: expectedProject ?? null,
    project_ref_matches:
      !expectedProject || !project ? null : project === expectedProject,
  };
}

async function verifyPrerequisites() {
  const expenseVendors = await client.query(`SELECT to_regclass('public.expense_vendors') AS r`);
  const suppliers = await client.query(`SELECT to_regclass('public.procurement_suppliers') AS r`);
  const supplierComposite = await client.query(
    `SELECT 1
       FROM pg_constraint c
       JOIN pg_class t ON t.oid = c.conrelid
      WHERE t.relname = 'procurement_suppliers'
        AND c.contype = 'p'
      LIMIT 1`,
  );
  return {
    ok: Boolean(expenseVendors.rows[0]?.r && suppliers.rows[0]?.r && supplierComposite.rowCount === 1),
    expense_vendors_table: Boolean(expenseVendors.rows[0]?.r),
    procurement_suppliers_table: Boolean(suppliers.rows[0]?.r),
    expected_prior_migrations: prerequisiteMigrations,
  };
}

async function verifyPostIntegrity() {
  const linkedRows = await client.query(
    `SELECT count(*)::int AS c FROM expense_vendors WHERE linked_procurement_supplier_id IS NOT NULL`,
  );
  const invalidPairs = await client.query(
    `SELECT count(*)::int AS c
       FROM expense_vendors
      WHERE NOT (
        (linked_procurement_supplier_id IS NULL AND promoted_procurement_scope_type IS NULL AND promoted_procurement_scope_id IS NULL)
        OR (
          linked_procurement_supplier_id IS NOT NULL
          AND promoted_procurement_scope_type IS NOT NULL
          AND promoted_procurement_scope_id IS NOT NULL
        )
      )`,
  );
  const orphanedFkey = await client.query(
    `SELECT count(*)::int AS c
       FROM expense_vendors v
      WHERE v.linked_procurement_supplier_id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM procurement_suppliers s
           WHERE s.tenant_id = v.tenant_id AND s.id = v.linked_procurement_supplier_id
        )`,
  );
  return {
    expense_vendors_with_link: linkedRows.rows[0]?.c ?? 0,
    scope_pair_violations: invalidPairs.rows[0]?.c ?? 0,
    broken_supplier_fkey_rows: orphanedFkey.rows[0]?.c ?? 0,
    ok:
      (invalidPairs.rows[0]?.c ?? 0) === 0 &&
      (orphanedFkey.rows[0]?.c ?? 0) === 0,
  };
}

async function verify() {
  const columns = await client.query(
    `SELECT column_name
       FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'expense_vendors'
        AND column_name IN (
          'linked_procurement_supplier_id',
          'promoted_procurement_scope_type',
          'promoted_procurement_scope_id'
        )
      ORDER BY column_name`,
  );
  const fkey = await client.query(
    `SELECT c.conname
       FROM pg_constraint c
       JOIN pg_class t ON t.oid = c.conrelid
      WHERE t.relname = 'expense_vendors'
        AND c.conname = 'expense_vendors_linked_supplier_fkey'`,
  );
  const check = await client.query(
    `SELECT c.conname
       FROM pg_constraint c
       JOIN pg_class t ON t.oid = c.conrelid
      WHERE t.relname = 'expense_vendors'
        AND c.conname = 'expense_vendors_promoted_scope_pair'`,
  );
  const uniqueIdx = await client.query(
    `SELECT indexname
       FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename = 'expense_vendors'
        AND indexname = 'expense_vendors_one_vendor_link_per_supplier'`,
  );
  const triggerFn = await client.query(
    `SELECT p.proname
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi'
        AND p.proname = 'guard_expense_vendor_promotion_link'`,
  );
  const trigger = await client.query(
    `SELECT tgname
       FROM pg_trigger
      WHERE tgrelid = 'public.expense_vendors'::regclass
        AND tgname = 'expense_vendors_guard_promotion_link'
        AND NOT tgisinternal`,
  );

  const columnNames = columns.rows.map((row) => row.column_name);
  const partial =
    columnNames.length > 0 &&
    (columnNames.length < 3 ||
      fkey.rowCount === 0 ||
      check.rowCount === 0 ||
      uniqueIdx.rowCount === 0);

  const ok =
    columnNames.length === 3 &&
    fkey.rowCount === 1 &&
    check.rowCount === 1 &&
    uniqueIdx.rowCount === 1 &&
    triggerFn.rowCount === 1 &&
    trigger.rowCount === 1;

  return {
    ok,
    partial_state_refused: partial && !ok,
    columns: columnNames,
    foreign_key: fkey.rowCount === 1,
    scope_pair_check: check.rowCount === 1,
    unique_index: uniqueIdx.rowCount === 1,
    guard_function: triggerFn.rowCount === 1,
    guard_trigger: trigger.rowCount === 1,
  };
}

function operatorReport(host, prereq, schema, integrity) {
  return {
    migration_id: migrationId,
    migration_file: migrationFile,
    mode: verifyOnly ? "verify_only" : approved ? "apply" : "refused",
    host,
    prerequisites: prereq,
    schema,
    post_integrity: integrity,
    recommended_next_steps: verifyOnly
      ? schema.ok
        ? ["0087 schema complete; safe to use promotion API on this database."]
        : ["Apply missing migration via HOSTED_EXECUTION_APPROVED=1 pnpm db:apply-forms-0087 after owner approval."]
      : [],
    rollback_note:
      "Do not drop link columns after promotions exist. Rollback requires a forward migration and data review; see docs/implementation/BOMI-FORMS-0087-HOSTED-APPLY-001.md.",
  };
}

try {
  const host = await inspectHost();
  const prereq = await verifyPrerequisites();
  if (!prereq.ok) {
    console.error(
      JSON.stringify({
        event: "forms_0087_prerequisites_fail",
        report: operatorReport(host, prereq, null, null),
      }),
    );
    process.exit(1);
  }

  const before = await verify();
  const integrity = before.ok ? await verifyPostIntegrity() : null;

  if (before.partial_state_refused) {
    console.error(
      JSON.stringify({
        event: "forms_0087_partial_state_refused",
        host,
        before,
        message: "Unexpected partial 0087 schema; manual review required.",
      }),
    );
    process.exit(1);
  }

  if (verifyOnly) {
    const ok = before.ok && (integrity?.ok ?? true);
    console.log(
      JSON.stringify({
        event: ok ? "forms_0087_verify_ok" : "forms_0087_verify_fail",
        report: operatorReport(host, prereq, before, integrity),
      }),
    );
    process.exit(ok ? 0 : 1);
  }

  if (before.ok) {
    console.log(
      JSON.stringify({
        event: "forms_0087_already_applied",
        report: operatorReport(host, prereq, before, integrity),
      }),
    );
    process.exit(0);
  }

  await client.query(readFileSync(sqlPath, "utf8"));
  const after = await verify();
  const afterIntegrity = after.ok ? await verifyPostIntegrity() : null;
  if (!after.ok || !afterIntegrity?.ok) {
    console.error(
      JSON.stringify({
        event: "forms_0087_apply_failed",
        report: operatorReport(host, prereq, after, afterIntegrity),
      }),
    );
    process.exit(1);
  }
  console.log(
    JSON.stringify({
      event: "forms_0087_applied",
      report: operatorReport(host, prereq, after, afterIntegrity),
    }),
  );
} finally {
  await client.end();
}