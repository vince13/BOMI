#!/usr/bin/env node
/**
 * M6.05 — Idempotent grant backfill for M6 pilot permissions on one actor at one business.
 *
 * Requires: DATABASE_ADMIN_URL (or DATABASE_URL_ADMIN), M6_TENANT_ID, M6_BUSINESS_ID, M6_ACTOR_USER_ACCOUNT_ID
 * Optional: M6_DRY_RUN=1 (log only), M6_GRANT_OWNER_USER_ACCOUNT_ID=<granting admin>
 *
 * GOVERNANCE NOTE: this script runs as the DB admin and sets session_replication_role=replica,
 * which suppresses user triggers (grant-administration enforcement + audit) and RI checks for
 * the transaction. It is a bootstrap tool only. For audited grants prefer the PWA/API
 * role-template path (`POST /organisation/role-templates/:id/apply`) with a real admin session.
 */
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "../database/load-env-local.mjs";
import { resolveDsamsContext } from "./hosted-m6-resolve-dsams-context.mjs";

loadEnvLocal();
const resolved = resolveDsamsContext();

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

const { tenantId, businessId, actorId, adminUrl, adminUserAccountId, sources } = resolved;
const grantOwnerId =
  process.env.M6_GRANT_OWNER_USER_ACCOUNT_ID?.trim() || adminUserAccountId || actorId;
const dryRun = process.env.M6_DRY_RUN === "1";
const grantAllMembers = process.env.M6_GRANT_ALL_ACTIVE_MEMBERS === "1";

if (!adminUrl || !tenantId || !businessId || (!actorId && !grantAllMembers)) {
  console.error(
    JSON.stringify({
      event: "m6_grant_delta_deferred",
      need: [
        "DATABASE_ADMIN_URL",
        "M6_TENANT_ID or .local/d-sams-provision-state.json",
        "M6_BUSINESS_ID",
        "M6_ACTOR_USER_ACCOUNT_ID",
      ],
      resolved: {
        tenantId: tenantId || null,
        businessId: businessId || null,
        actorId: actorId || null,
        sources,
      },
    }),
  );
  process.exit(1);
}

const client = new pg.Client({ connectionString: adminUrl, ssl: pgSslOption() });
await client.connect();

let actorIds = actorId ? [actorId] : [];
if (grantAllMembers) {
  const members = await client.query(
    `SELECT user_account_id::text AS id FROM tenant_memberships
     WHERE tenant_id = $1::uuid AND status = 'active' ORDER BY created_at`,
    [tenantId],
  );
  actorIds = members.rows.map((r) => r.id);
}

let inserted = 0;
let skipped = 0;
const perActor = [];

async function applyForActor(oneActor) {
  let aIns = 0;
  let aSkip = 0;
  for (const code of M6_CODES) {
    const table = grantTableForCode(code);
    const sql = `INSERT INTO ${table} (
        tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
      )
      SELECT $1::uuid, $2::uuid, p.id, 'business', $3::uuid, 'active', $4::uuid
        FROM permissions AS p
       WHERE p.code = $5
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
      console.log(`dry_run actor=${oneActor} code=${code} catalogue=${exists.rowCount > 0}`);
      continue;
    }
    const res = await client.query(sql, [tenantId, oneActor, businessId, grantOwnerId, code]);
    if (res.rowCount > 0) aIns += 1;
    else aSkip += 1;
  }
  return { actorId: oneActor, inserted: aIns, skipped: aSkip };
}

try {
  await client.query("BEGIN");
  await client.query(`SELECT set_config('bomi.tenant_id', $1, true)`, [tenantId]);
  await client.query("SET LOCAL session_replication_role = replica");
  for (const one of actorIds) {
    perActor.push(await applyForActor(one));
    inserted += perActor[perActor.length - 1].inserted;
    skipped += perActor[perActor.length - 1].skipped;
  }
  await client.query("SET LOCAL session_replication_role = origin");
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
    actors: perActor,
    inserted,
    skipped,
    codes: M6_CODES,
  }),
);
