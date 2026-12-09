#!/usr/bin/env node
/**
 * Apply finance + procurement + receipt inventory grants for hosted assurance admin.
 * No self-grant: submitter appoints grants to admin (same pattern as evidence script).
 */
import pg from "pg";

const { Client } = pg;

const TENANT = process.env.HOSTED_SEED_TENANT ?? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ADMIN = process.env.HOSTED_SEED_ADMIN ?? "55555555-5555-4555-8555-555555555555";
const SUBMITTER =
  process.env.HOSTED_SEED_SUBMITTER ?? "11111111-1111-4111-8111-111111111111";
const BUSINESS = process.env.HOSTED_ASSURANCE_BUSINESS ?? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const MANAGE_GRANTS = "11111111-1111-4111-8111-111111111121";

const FINANCE = [
  "finance.read",
  "finance.manage_accounts",
  "finance.post",
  "finance.record_invoice",
];
const PROCUREMENT = [
  "procurement.read",
  "procurement.manage_suppliers",
  "procurement.request",
  "procurement.order",
  "procurement.receive",
];
const INVENTORY = ["inventory.read", "inventory.manage", "inventory.move"];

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
  await openApp(pool, TENANT, ADMIN);
  const appointed = await pool.query(
    `INSERT INTO access_permission_grants (
       tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
     )
     SELECT $1::uuid, $2::uuid, $3::uuid, 'business', $4::uuid, 'active', $5::uuid
     WHERE NOT EXISTS (
       SELECT 1 FROM access_permission_grants AS g
       WHERE g.tenant_id = $1::uuid AND g.actor_user_account_id = $2::uuid AND g.permission_id = $3::uuid
         AND g.scope_type = 'business' AND g.scope_id = $4::uuid AND g.status = 'active'
     )
     RETURNING id`,
    [TENANT, SUBMITTER, MANAGE_GRANTS, BUSINESS, ADMIN],
  );
  await pool.query("COMMIT");

  await pool.query("BEGIN");
  await openApp(pool, TENANT, SUBMITTER);
  const finance = await insertGrants(pool, "finance_permission_grants", FINANCE);
  const procurement = await insertGrants(pool, "procurement_permission_grants", PROCUREMENT);
  const inventory = await insertGrants(pool, "inventory_permission_grants", INVENTORY);
  await pool.query("COMMIT");

  console.log(
    JSON.stringify({
      event: "hosted_operational_grants_ok",
      businessGrantAdminAppointed: appointed.rowCount > 0,
      financeRowsInserted: finance.rowCount,
      procurementRowsInserted: procurement.rowCount,
      inventoryRowsInserted: inventory.rowCount,
      granteeAdmin: ADMIN,
      business: BUSINESS,
    }),
  );
} catch (error) {
  await pool.query("ROLLBACK").catch(() => undefined);
  console.error(error);
  process.exit(1);
} finally {
  await pool.end();
}