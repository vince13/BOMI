#!/usr/bin/env node
/**
 * Apply F&B + hospitality operational grants for hosted assurance admin (pilot readiness).
 * Separate from G-C4 finance/procurement (12-code contract unchanged).
 */
import pg from "pg";
import { G_C4_BUSINESS, G_C4_TENANT } from "./g-c4-postflight.mjs";

const { Client } = pg;

const TENANT = process.env.HOSTED_SEED_TENANT ?? G_C4_TENANT;
const ADMIN = process.env.HOSTED_SEED_ADMIN ?? "55555555-5555-4555-8555-555555555555";
const SUBMITTER =
  process.env.HOSTED_SEED_SUBMITTER ?? "11111111-1111-4111-8111-111111111111";
const BUSINESS = process.env.HOSTED_ASSURANCE_BUSINESS ?? G_C4_BUSINESS;
const MANAGE_GRANTS = "11111111-1111-4111-8111-111111111121";

const CONS = [
  "construction.read",
  "construction.manage_projects",
  "construction.manage_sites",
  "construction.manage_scope",
  "construction.record_progress",
  "construction.verify_progress",
  "construction.record_delay",
];

export const INDUSTRY_EXPECTED_PERMISSION_CODES = [
  "food_and_beverage.read",
  "food_and_beverage.manage_catalogue",
  "food_and_beverage.record_service",
  "food_and_beverage.manage_production",
  "food_and_beverage.record_waste",
  "hospitality.read",
  "hospitality.manage_rooms",
  "hospitality.record_reservation",
  "hospitality.record_stay",
  "hospitality.record_guest",
  "hospitality.record_housekeeping",
  ...CONS,
];

const FB = [
  "food_and_beverage.read",
  "food_and_beverage.manage_catalogue",
  "food_and_beverage.record_service",
  "food_and_beverage.manage_production",
  "food_and_beverage.record_waste",
];
const HOSP = [
  "hospitality.read",
  "hospitality.manage_rooms",
  "hospitality.record_reservation",
  "hospitality.record_stay",
  "hospitality.record_guest",
  "hospitality.record_housekeeping",
];

const poolerHost = process.env.SUPABASE_POOLER_HOST ?? "aws-0-eu-west-1.pooler.supabase.com";
const poolerTenant = process.env.SUPABASE_POOLER_TENANT ?? "wadhuazwjgyvdcfceunu";
const poolerPort = process.env.SUPABASE_POOLER_APP_PORT ?? "6543";
const poolerSslMode =
  process.env.SUPABASE_POOLER_SSLMODE ??
  (process.env.SUPABASE_POOLER_SSL_NO_VERIFY === "1" ? "no-verify" : "require");

function poolerUrlForDbUser(dbUser, password) {
  const u = new URL(`postgresql://${poolerHost}:${poolerPort}/postgres`);
  u.username = `${dbUser}.${poolerTenant}`;
  u.password = password;
  u.searchParams.set("sslmode", poolerSslMode);
  if (poolerSslMode === "require" && process.env.SUPABASE_POOLER_LIBPQ_COMPAT !== "0") {
    u.searchParams.set("uselibpqcompat", "true");
  }
  return u.toString();
}

function poolerClientOptions(connectionString) {
  if (poolerSslMode === "no-verify") {
    return { connectionString, ssl: { rejectUnauthorized: false } };
  }
  return { connectionString };
}

async function openApp(client, tenantId, actorId) {
  await client.query("SET LOCAL ROLE bomi_app");
  await client.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantId]);
  await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [actorId]);
}

async function insertGrants(client, table, codes) {
  return client.query(
    `INSERT INTO ${table} (
       tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
     )
     SELECT $1::uuid, $2::uuid, perm.id, 'business', $3::uuid, 'active', $4::uuid
     FROM permissions AS perm
     WHERE perm.code = ANY($5::text[])
       AND NOT EXISTS (
         SELECT 1 FROM ${table} AS g
         WHERE g.tenant_id = $1::uuid
           AND g.actor_user_account_id = $2::uuid
           AND g.permission_id = perm.id
           AND g.scope_type = 'business'
           AND g.scope_id = $3::uuid
           AND g.status = 'active'
       )
     RETURNING permission_id`,
    [TENANT, ADMIN, BUSINESS, SUBMITTER, codes],
  );
}

async function ensureModule(client, moduleCode) {
  await client.query(
    `INSERT INTO industry_module_activations (tenant_id, module_code, scope_type, scope_id, status, owner_user_account_id)
     SELECT $1::uuid, $2, 'business', $3::uuid, 'active', $4::uuid
     WHERE NOT EXISTS (
       SELECT 1 FROM industry_module_activations AS a
       WHERE a.tenant_id = $1::uuid AND a.module_code = $2
         AND a.scope_type = 'business' AND a.scope_id = $3::uuid AND a.status = 'active'
     )`,
    [TENANT, moduleCode, BUSINESS, SUBMITTER],
  );
}

const adminUrl = process.env.DATABASE_ADMIN_URL?.trim();
if (!adminUrl) {
  console.error("DATABASE_ADMIN_URL required");
  process.exit(2);
}
const adminParsed = new URL(adminUrl);
const poolerPassword =
  process.env.BOMI_LOGIN_POOLER_PASSWORD?.trim() || adminParsed.password || "";
if (!poolerPassword) {
  console.error("Set BOMI_LOGIN_POOLER_PASSWORD or include password in DATABASE_ADMIN_URL");
  process.exit(2);
}

const pool = new Client(poolerClientOptions(poolerUrlForDbUser("bomi_login", poolerPassword)));
await pool.connect();
try {
  await pool.query("BEGIN");
  await openApp(pool, TENANT, SUBMITTER);
  await ensureModule(pool, "food_and_beverage");
  await ensureModule(pool, "hospitality");
  await ensureModule(pool, "construction");
  const fb = await insertGrants(pool, "fb_permission_grants", FB);
  const hosp = await insertGrants(pool, "hospitality_permission_grants", HOSP);
  const cons = await insertGrants(pool, "construction_permission_grants", CONS);
  await pool.query("COMMIT");

  const verify = new Client({ connectionString: adminUrl });
  await verify.connect();
  const { rows } = await verify.query(
    `SELECT p.code FROM fb_permission_grants g
       JOIN permissions p ON p.id = g.permission_id
       WHERE g.tenant_id = $1::uuid AND g.actor_user_account_id = $2::uuid
         AND g.scope_type = 'business' AND g.scope_id = $3::uuid AND g.status = 'active'
     UNION
     SELECT p.code FROM hospitality_permission_grants g
       JOIN permissions p ON p.id = g.permission_id
       WHERE g.tenant_id = $1::uuid AND g.actor_user_account_id = $2::uuid
         AND g.scope_type = 'business' AND g.scope_id = $3::uuid AND g.status = 'active'
     UNION
     SELECT p.code FROM construction_permission_grants g
       JOIN permissions p ON p.id = g.permission_id
       WHERE g.tenant_id = $1::uuid AND g.actor_user_account_id = $2::uuid
         AND g.scope_type = 'business' AND g.scope_id = $3::uuid AND g.status = 'active'
     ORDER BY 1`,
    [TENANT, ADMIN, BUSINESS],
  );
  await verify.end();
  const found = rows.map((r) => r.code);
  const missing = INDUSTRY_EXPECTED_PERMISSION_CODES.filter((c) => !found.includes(c));

  const payload = {
    event: missing.length === 0 ? "hosted_industry_grants_ok" : "hosted_industry_grants_incomplete",
    fbRowsInserted: fb.rowCount,
    hospitalityRowsInserted: hosp.rowCount,
    constructionRowsInserted: cons.rowCount,
    foundCount: found.length,
    missing,
    expectedCount: INDUSTRY_EXPECTED_PERMISSION_CODES.length,
    business: BUSINESS,
    granteeAdmin: ADMIN,
  };
  if (missing.length) {
    console.error(JSON.stringify(payload));
    process.exit(1);
  }
  console.log(JSON.stringify(payload));
} catch (error) {
  await pool.query("ROLLBACK").catch(() => undefined);
  console.error(error);
  process.exit(1);
} finally {
  await pool.end();
}