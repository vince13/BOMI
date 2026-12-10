#!/usr/bin/env node
/**
 * M6.05 — Idempotent grant backfill for M6 pilot permissions on one actor at one business.
 *
 * Requires: DATABASE_ADMIN_URL (or DATABASE_URL_ADMIN), M6_TENANT_ID, M6_BUSINESS_ID, M6_ACTOR_USER_ACCOUNT_ID
 * Optional: M6_DRY_RUN=1 (log only)
 */
import pg from "pg";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();

const M6_CODES = [
  "finance.record_payment",
  "inventory.count",
  "procurement.match_invoice",
  "reporting.read",
  "reporting.record_exception",
  "reporting.review_exception",
  "evidence.read",
  "evidence.capture",
];

const GRANT_TABLE_BY_PREFIX = [
  { prefix: "finance.", table: "finance_permission_grants" },
  { prefix: "inventory.", table: "inventory_permission_grants" },
  { prefix: "procurement.", table: "procurement_permission_grants" },
  { prefix: "reporting.", table: "reporting_permission_grants" },
  { prefix: "evidence.", table: "evidence_permission_grants" },
];

function grantTableForCode(code) {
  const row = GRANT_TABLE_BY_PREFIX.find((r) => code.startsWith(r.prefix));
  if (!row) throw new Error(`unknown permission code ${code}`);
  return row.table;
}

const tenantId = process.env.M6_TENANT_ID?.trim() ?? process.env.HOSTED_DSAMS_TENANT?.trim() ?? "";
const businessId = process.env.M6_BUSINESS_ID?.trim() ?? process.env.HOSTED_DSAMS_BUSINESS_ID?.trim() ?? "";
const actorId =
  process.env.M6_ACTOR_USER_ACCOUNT_ID?.trim() ?? process.env.HOSTED_DSAMS_ADMIN_USER_ACCOUNT_ID?.trim() ?? "";
const adminUrl =
  process.env.DATABASE_ADMIN_URL?.trim() ?? process.env.DATABASE_URL_ADMIN?.trim() ?? "";
const dryRun = process.env.M6_DRY_RUN === "1";

if (!adminUrl || !tenantId || !businessId || !actorId) {
  console.error(
    JSON.stringify({
      event: "m6_grant_delta_deferred",
      need: ["DATABASE_ADMIN_URL", "M6_TENANT_ID", "M6_BUSINESS_ID", "M6_ACTOR_USER_ACCOUNT_ID"],
    }),
  );
  process.exit(0);
}

const client = new pg.Client({ connectionString: adminUrl });
await client.connect();

let inserted = 0;
let skipped = 0;

try {
  await client.query("BEGIN");
  for (const code of M6_CODES) {
    const table = grantTableForCode(code);
    const sql = `INSERT INTO ${table} (
        tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
      )
      SELECT $1::uuid, $2::uuid, p.id, 'business', $3::uuid, 'active', $2::uuid
        FROM permissions AS p
       WHERE p.code = $4
         AND NOT EXISTS (
           SELECT 1 FROM ${table} AS g
            WHERE g.tenant_id = $1::uuid
              AND g.actor_user_account_id = $2::uuid
              AND g.permission_id = p.id
              AND g.scope_type = 'business'
              AND g.scope_id = $3::uuid
              AND g.status = 'active'
         )
      RETURNING id`;
    if (dryRun) {
      const exists = await client.query(`SELECT 1 FROM permissions WHERE code = $1`, [code]);
      console.log(`dry_run code=${code} catalogue=${exists.rowCount > 0}`);
      continue;
    }
    const res = await client.query(sql, [tenantId, actorId, businessId, code]);
    if (res.rowCount > 0) inserted += 1;
    else skipped += 1;
  }
  await client.query(dryRun ? "ROLLBACK" : "COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}

console.log(
  JSON.stringify({
    event: dryRun ? "m6_grant_delta_dry_run" : "m6_grant_delta_ok",
    tenantId,
    businessId,
    actorId,
    inserted,
    skipped,
    codes: M6_CODES,
  }),
);