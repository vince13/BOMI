#!/usr/bin/env node
/**
 * Delete a disposable M2 verification tenant (hosted). Refuses assurance/pilot/production names.
 */
import { existsSync, readFileSync, unlinkSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "../database/load-env-local.mjs";
import { G_C4_TENANT, G_C4_BUSINESS } from "../database/g-c4-postflight.mjs";
import { PILOT } from "./hosted-impl-018-pilot-ids.mjs";

loadEnvLocal();

if (process.env.HOSTED_M2_DISPOSABLE_TEARDOWN_APPROVED !== "1") {
  console.error(JSON.stringify({ event: "deferred", need: "HOSTED_M2_DISPOSABLE_TEARDOWN_APPROVED=1" }));
  process.exit(3);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const statePath = path.join(root, ".local/d-sams-provision-state.json");
const tenantId = process.env.HOSTED_DSAMS_TENANT?.trim() ?? JSON.parse(readFileSync(statePath, "utf8")).tenantId;

const FORBIDDEN = new Set([G_C4_TENANT, PILOT.tenantId, G_C4_BUSINESS]);
if (!tenantId || FORBIDDEN.has(tenantId)) {
  console.error(JSON.stringify({ event: "refused", reason: "forbidden_tenant_id", tenantId }));
  process.exit(2);
}

const adminUrl = process.env.DATABASE_ADMIN_URL?.trim();
if (!adminUrl) {
  console.error("DATABASE_ADMIN_URL required");
  process.exit(2);
}

const client = new pg.Client({ connectionString: adminUrl, ssl: pgSslOption() });
await client.connect();

const tenantRow = await client.query(`SELECT id, legal_name FROM tenants WHERE id = $1::uuid`, [tenantId]);
if (tenantRow.rowCount === 0) {
  console.log(JSON.stringify({ event: "m2_disposable_teardown_noop", tenantId }));
  process.exit(0);
}
const legalName = String(tenantRow.rows[0].legal_name ?? "");
const stateDisposable = existsSync(statePath) && JSON.parse(readFileSync(statePath, "utf8")).disposable === true;
const disposable =
  process.env.HOSTED_M2_FORCE_TEARDOWN === "1" ||
  (stateDisposable &&
    (legalName.includes("M2 Disposable Verification") || legalName.includes("(delete me)")));
if (!disposable) {
  console.error(
    JSON.stringify({
      event: "refused",
      reason: "legal_name_not_marked_disposable",
      legalName,
      hint: "Use HOSTED_M2_FORCE_TEARDOWN=1 only if you are certain",
    }),
  );
  process.exit(2);
}

const tables = await client.query(
  `SELECT DISTINCT n.nspname AS schema_name, c.relname AS table_name
     FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace
     JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND a.attname = 'tenant_id'
    ORDER BY 1, 2`,
);

await client.query("BEGIN");
await client.query("SET session_replication_role = replica");
let totalDeleted = 0;
for (let pass = 1; pass <= 8; pass += 1) {
  let passDeleted = 0;
  for (const row of tables.rows) {
    const q = `DELETE FROM "${row.schema_name}"."${row.table_name}" WHERE tenant_id = $1::uuid`;
    const r = await client.query(q, [tenantId]);
    passDeleted += r.rowCount ?? 0;
  }
  totalDeleted += passDeleted;
  if (passDeleted === 0) break;
}
const tDel = await client.query(`DELETE FROM tenants WHERE id = $1::uuid`, [tenantId]);
await client.query("SET session_replication_role = origin");
await client.query("COMMIT");

if (existsSync(statePath)) {
  try {
    const s = JSON.parse(readFileSync(statePath, "utf8"));
    if (s.tenantId === tenantId && s.disposable) unlinkSync(statePath);
  } catch {
    /* noop */
  }
}

console.log(
  JSON.stringify({
    event: "m2_disposable_teardown_ok",
    tenantId,
    rowsDeleted: totalDeleted,
    tenantRowDeleted: tDel.rowCount,
  }),
);