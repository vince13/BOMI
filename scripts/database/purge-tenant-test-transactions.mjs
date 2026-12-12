#!/usr/bin/env node
/**
 * One-off controlled reset of TEST transactions for one tenant.
 * Keeps master data, users, grants, organisation, onboarding history and audit.
 * Requires PURGE_APPROVED=1 and DATABASE_ADMIN_URL. Dry run unless APPLY=1.
 * Uses a single transaction and session_replication_role=replica so the append-only
 * enforcement triggers do not block deletion; this is a reset tool, not an app path.
 */
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const tenant = process.env.PURGE_TENANT_ID?.trim();
const approved = process.env.PURGE_APPROVED === "1";
const apply = process.env.APPLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!tenant || !url || !approved) {
  console.error(JSON.stringify({ event: "purge_refused", need: ["PURGE_TENANT_ID", "DATABASE_ADMIN_URL", "PURGE_APPROVED=1"] }));
  process.exit(2);
}

// Child → parent. Missing tables are skipped.
const TX = [
  "exception_reviews",
  "operational_exceptions",
  "finance_payments",
  "finance_invoices",
  "finance_journal_lines",
  "finance_journals",
  "finance_budgets",
  "finance_commitments",
  "procurement_invoice_matches",
  "procurement_receipts",
  "procurement_orders",
  "procurement_requisitions",
  "inventory_movements",
  "inventory_counts",
  "fb_service_lines",
  "fb_service_settlements",
  "fb_service_orders",
  "fb_production_consumptions",
  "fb_production_batches",
  "fb_dispatches",
  "fb_returns",
  "fb_waste_records",
];
const MASTER = [
  "inventory_items",
  "inventory_locations",
  "fb_products",
  "fb_menus",
  "fb_recipe_lines",
  "workforce_members",
  "departments",
  "teams",
  "positions",
  "tenant_memberships",
  "access_permission_grants",
  "workflow_permission_grants",
  "workforce_permission_grants",
  "finance_permission_grants",
  "procurement_permission_grants",
  "inventory_permission_grants",
  "fb_permission_grants",
  "reporting_permission_grants",
  "evidence_permission_grants",
];

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();
async function count(table) {
  const exists = await client.query("SELECT to_regclass($1) IS NOT NULL AS ok", [`public.${table}`]);
  if (!exists.rows[0].ok) return null;
  const r = await client.query(`SELECT count(*)::int n FROM public.${table} WHERE tenant_id=$1::uuid`, [tenant]);
  return r.rows[0].n;
}
const beforeTx = {};
const beforeMaster = {};
for (const t of TX) beforeTx[t] = await count(t);
for (const t of MASTER) beforeMaster[t] = await count(t);

const report = { event: apply ? "purge_applied" : "purge_dry_run", tenant, beforeTx, beforeMaster, deleted: {} };
if (!apply) {
  console.log(JSON.stringify(report, null, 2));
  await client.end();
  process.exit(0);
}

try {
  await client.query("BEGIN");
  await client.query("SET LOCAL session_replication_role = replica");
  for (const t of TX) {
    if (beforeTx[t] === null) continue;
    const r = await client.query(`DELETE FROM public.${t} WHERE tenant_id=$1::uuid`, [tenant]);
    report.deleted[t] = r.rowCount ?? 0;
  }
  await client.query("COMMIT");
} catch (e) {
  try { await client.query("ROLLBACK"); } catch { /* noop */ }
  console.error(JSON.stringify({ event: "purge_failed", reason: e.message }));
  await client.end();
  process.exit(1);
}

const afterTx = {};
const afterMaster = {};
for (const t of TX) afterTx[t] = await count(t);
for (const t of MASTER) afterMaster[t] = await count(t);
report.afterTx = afterTx;
report.masterUnchanged = MASTER.every((t) => beforeMaster[t] === afterMaster[t]);
report.remainingTransactions = Object.values(afterTx).reduce((a, n) => a + (n ?? 0), 0);
console.log(JSON.stringify(report, null, 2));
await client.end();
process.exit(report.remainingTransactions === 0 && report.masterUnchanged ? 0 : 1);
