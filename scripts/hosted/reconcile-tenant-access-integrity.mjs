#!/usr/bin/env node
/**
 * Tenant grant integrity reconciliation.
 * - Inventory/verification uses the DB admin (RLS bypass) for accurate counts.
 * - All writes use the application role (bomi_app) + a genuine tenant admin actor,
 *   so grant-administration triggers, RLS and audit triggers remain enforced.
 * - Revokes grants held by non-members (unusable / unjustified).
 * - Ratifies valid unaudited grants with an authorised no-op update (audit only).
 * - Reissues self-owned valid grants under another administrator (no self-grant).
 * No replication-role suppression, no permission widening, no new codes.
 */
import pg from "pg";
import { randomUUID } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { loadEnvLocal, pgSslOption } from "../database/load-env-local.mjs";

loadEnvLocal();
const tenantId = process.env.RECONCILE_TENANT_ID?.trim();
const adminA = process.env.RECONCILE_ADMIN_A_ID?.trim();
const adminB = process.env.RECONCILE_ADMIN_B_ID?.trim();
const apply = process.env.APPLY === "1";
const adminUrl = process.env.DATABASE_ADMIN_URL?.trim();
const appFile = process.env.APP_DATABASE_URL_FILE?.trim() ?? ".local/render-database-url-app.txt";
const appUrl =
  (existsSync(appFile) ? readFileSync(appFile, "utf8").trim() : "") ||
  process.env.DATABASE_URL_APP?.trim();
if (!tenantId || !adminA || !adminB || !adminUrl || !appUrl) {
  console.error(
    JSON.stringify({
      event: "reconcile_deferred",
      need: [
        "RECONCILE_TENANT_ID",
        "RECONCILE_ADMIN_A_ID",
        "RECONCILE_ADMIN_B_ID",
        "DATABASE_ADMIN_URL",
        "app DB url",
      ],
    }),
  );
  process.exit(2);
}

const TABLES = [
  "access_permission_grants",
  "workflow_permission_grants",
  "workforce_permission_grants",
  "evidence_permission_grants",
  "finance_permission_grants",
  "procurement_permission_grants",
  "inventory_permission_grants",
  "fb_permission_grants",
  "asset_permission_grants",
  "ai_permission_grants",
  "reporting_permission_grants",
  "hospitality_permission_grants",
  "construction_permission_grants",
];
const summary = {
  event: apply ? "reconcile_applied" : "reconcile_preview",
  apply,
  tenantId,
  ratified: 0,
  reissued: 0,
  orphansRevoked: 0,
  blocked: [],
  errors: [],
};

const admin = new pg.Client({ connectionString: adminUrl, ssl: pgSslOption() });
const app = new pg.Client({ connectionString: appUrl, ssl: pgSslOption() });
await admin.connect();
await app.connect();

async function load() {
  const rows = [];
  for (const table of TABLES) {
    const exists = await admin.query(`SELECT to_regclass($1) IS NOT NULL AS ok`, [
      `public.${table}`,
    ]);
    if (!exists.rows[0].ok) continue;
    const r = await admin.query(
      `SELECT g.id, g.actor_user_account_id AS actor, p.code, g.scope_type, g.scope_id,
              g.owner_user_account_id AS owner,
              EXISTS (SELECT 1 FROM audit_events a WHERE a.tenant_id=g.tenant_id AND a.object_type=$2 AND a.object_id=g.id) AS audited,
              EXISTS (SELECT 1 FROM tenant_memberships tm WHERE tm.tenant_id=g.tenant_id AND tm.user_account_id=g.actor_user_account_id AND tm.status='active') AS member
         FROM ${table} g JOIN permissions p ON p.id=g.permission_id
        WHERE g.tenant_id=$1::uuid AND g.status='active'
        ORDER BY g.actor_user_account_id, p.code, g.scope_type, g.scope_id`,
      [tenantId, table],
    );
    for (const row of r.rows) rows.push({ table, ...row });
  }
  return rows;
}

async function withActor(adminId, fn) {
  await app.query("BEGIN");
  try {
    await app.query("SET LOCAL ROLE bomi_app");
    await app.query("SELECT set_config('bomi.tenant_id',$1,true)", [tenantId]);
    await app.query("SELECT set_config('bomi.user_account_id',$1,true)", [adminId]);
    const out = await fn();
    await app.query("COMMIT");
    return out;
  } catch (e) {
    try {
      await app.query("ROLLBACK");
    } catch {
      /* noop */
    }
    throw e;
  }
}

const before = await load();
const valid = before.filter((r) => r.member && !r.audited);
const orphans = before.filter((r) => !r.member);
summary.before = { active: before.length, unaudited: valid.length, orphans: orphans.length };
console.log(JSON.stringify({ event: "reconcile_inventory", ...summary.before }));

if (apply) {
  const assign = (r) => (r.actor === adminA ? adminB : adminA);
  const groups = new Map();
  for (const r of valid) {
    const who = assign(r);
    if (!groups.has(who)) groups.set(who, { valid: [], orphans: [] });
    groups.get(who).valid.push(r);
  }
  for (const r of orphans) {
    if (!groups.has(adminA)) groups.set(adminA, { valid: [], orphans: [] });
    groups.get(adminA).orphans.push(r);
  }
  for (const [adminId, work] of groups) {
    try {
      await withActor(adminId, async () => {
        let sp = 0;
        const step = async (label, fn) => {
          const tag = "s" + ++sp;
          await app.query("SAVEPOINT " + tag);
          try {
            await fn();
            await app.query("RELEASE SAVEPOINT " + tag);
            return true;
          } catch (e) {
            await app.query("ROLLBACK TO SAVEPOINT " + tag);
            if (String(e.message).includes("cannot be widened"))
              summary.blocked.push(`${label}: ${e.message}`);
            else summary.errors.push(`${label}: ${e.message}`);
            return false;
          }
        };
        for (const r of work.valid) {
          const label = `${r.table}:${r.code}:${r.actor}`;
          const ok = await step(label, async () => {
            if (r.owner !== r.actor) {
              await app.query(`UPDATE ${r.table} SET updated_at=now() WHERE id=$1::uuid`, [r.id]);
              return;
            }
            const revoked = await app.query(
              `UPDATE ${r.table} SET status='revoked', updated_at=now() WHERE id=$1::uuid AND status='active'`,
              [r.id],
            );
            if (!revoked.rowCount) return; // already handled
            await app.query(
              `INSERT INTO ${r.table} (id,tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id)
               SELECT $1::uuid,$2::uuid,$3::uuid,p.id,$4,$5::uuid,'active',$6::uuid
                FROM permissions p WHERE p.code=$7`,
              [randomUUID(), tenantId, r.actor, r.scope_type, r.scope_id, adminId, r.code],
            );
          });
          if (!ok) continue;
          if (r.owner === r.actor) summary.reissued += 1;
          else summary.ratified += 1;
        }
        for (const r of work.orphans) {
          const label = `${r.table}:${r.code}:orphan`;
          const ok = await step(label, async () => {
            await app.query(
              `UPDATE ${r.table} SET status='revoked', updated_at=now() WHERE id=$1::uuid AND status='active'`,
              [r.id],
            );
          });
          if (ok) summary.orphansRevoked += 1;
        }
      });
    } catch (e) {
      summary.errors.push(`${adminId}: ${e.message}`);
    }
  }
}

const after = await load();
summary.after = {
  active: after.length,
  unaudited: after.filter((r) => !r.audited).length,
  orphans: after.filter((r) => !r.member).length,
};
const key = (r) => `${r.table}|${r.actor}|${r.code}|${r.scope_type}|${r.scope_id ?? ""}`;
const expected = new Set(before.filter((r) => r.member).map(key));
const actual = new Set(after.filter((r) => r.member).map(key));
summary.permissionSetUnchanged =
  expected.size === actual.size && [...expected].every((x) => actual.has(x));
const dup = await admin.query(
  `SELECT count(*)::int n FROM (
     SELECT actor_user_account_id FROM access_permission_grants
      WHERE tenant_id=$1::uuid AND status='active'
      GROUP BY actor_user_account_id, permission_id, scope_type, scope_id HAVING count(*)>1) d`,
  [tenantId],
);
summary.accessDuplicates = dup.rows[0].n;
console.log(JSON.stringify(summary, null, 2));
await admin.end();
await app.end();
if (
  summary.errors.length ||
  summary.after.unaudited ||
  !summary.permissionSetUnchanged ||
  summary.after.orphans
)
  process.exit(1);
