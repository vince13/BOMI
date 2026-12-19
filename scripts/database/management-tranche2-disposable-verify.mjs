/**
 * Disposable verification for migration 0051 (timezone + workforce scoped uniqueness).
 * Does not touch hosted Supabase.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { CORE_API_HTTP_SCHEMA_FILES } from "./core-api-http-disposable-schema.mjs";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-mgmt-t2-pg";
const hostPort = 54333;
const databaseName = "bomi_mgmt_t2";
const adminUrl = `postgresql://postgres@127.0.0.1:${hostPort}/postgres`;
const databaseUrl = `postgresql://postgres@127.0.0.1:${hostPort}/${databaseName}`;
const migration0051 = path.join(
  root,
  "database/migrations/0051_tenant_display_timezone_workforce_unique.sql",
);

function docker(args, opts = {}) {
  return execFileSync("docker", args, { stdio: opts.stdio ?? "pipe", encoding: "utf8" });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function stopContainer() {
  try {
    docker(["rm", "-f", container], { stdio: "ignore" });
  } catch {
    /* noop */
  }
}

async function waitReady() {
  for (let i = 0; i < 30; i += 1) {
    try {
      docker(["exec", container, "pg_isready", "-U", "postgres"], { stdio: "ignore" });
      return;
    } catch {
      await sleep(1000);
    }
  }
  throw new Error("PostgreSQL not ready");
}

async function recreateDb() {
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(
    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()",
    [databaseName],
  );
  await admin.query(`DROP DATABASE IF EXISTS ${databaseName}`);
  await admin.query(`CREATE DATABASE ${databaseName}`);
  await admin.end();
}

async function applySchema(client) {
  for (const relativePath of CORE_API_HTTP_SCHEMA_FILES) {
    await client.query(readFileSync(path.join(root, relativePath), "utf8"));
  }
  await client.query(readFileSync(migration0051, "utf8"));
  await client.query(
    readFileSync(
      path.join(root, "database/migrations/0052_workforce_audit_record_function.sql"),
      "utf8",
    ),
  );
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function verifyTimezoneDefaults(client) {
  const cols = await client.query(
    `SELECT column_name, column_default
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'tenants'
       AND column_name IN ('display_time_zone', 'display_time_zone_label')
     ORDER BY column_name`,
  );
  assert(cols.rows.length === 2, "expected two timezone columns on tenants");
  const byName = Object.fromEntries(cols.rows.map((r) => [r.column_name, r.column_default]));
  assert(
    String(byName.display_time_zone).includes("Africa/Lagos"),
    `display_time_zone default: ${byName.display_time_zone}`,
  );
  assert(
    String(byName.display_time_zone_label).includes("Nigeria"),
    `display_time_zone_label default: ${byName.display_time_zone_label}`,
  );
  console.log("  timezone columns and defaults OK");
}

async function verifyUniqueIndexes(client) {
  const idx = await client.query(
    `SELECT indexname FROM pg_indexes
     WHERE schemaname = 'public'
       AND indexname IN (
         'departments_name_active_per_scope',
         'teams_name_active_per_department',
         'positions_name_active_per_scope'
       )
     ORDER BY indexname`,
  );
  assert(idx.rows.length === 3, `expected 3 partial unique indexes, got ${idx.rows.length}`);
  console.log("  partial unique indexes present");
}

async function seedWorkforceScope(client, tenantId, userId, businessId) {
  await client.query("BEGIN");
  await client.query("SET session_replication_role = replica");
  await client.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantId]);
  await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userId]);
  await client.query(
    `INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'T', 'active')`,
    [tenantId],
  );
  await client.query(
    `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1, $2, 'active')`,
    [userId, "44444444-4444-4444-8444-444444444444"],
  );
  await client.query(
    `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1, $2, 'active')`,
    [tenantId, userId],
  );
  const legal = await client.query(
    `INSERT INTO legal_entities (tenant_id, name, status, owner_user_account_id)
     VALUES ($1, 'L', 'active', $2) RETURNING id`,
    [tenantId, userId],
  );
  await client.query(
    `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id)
     VALUES ($1, $2, $3, 'B1', 'active', $4)`,
    [businessId, tenantId, legal.rows[0].id, userId],
  );
  const dept = await client.query(
    `INSERT INTO departments (tenant_id, name, status, scope_type, scope_id, owner_user_account_id)
     VALUES ($1, 'Ops', 'active', 'business', $2, $3) RETURNING id`,
    [tenantId, businessId, userId],
  );
  await client.query("SET session_replication_role = origin");
  await client.query("COMMIT");
  return { departmentId: dept.rows[0].id };
}

async function expect23505(client, sql, params) {
  try {
    await client.query(sql, params);
    throw new Error("expected unique violation");
  } catch (error) {
    const code = error && typeof error === "object" ? error.code : "";
    assert(code === "23505", `expected 23505, got ${code}: ${error.message}`);
  }
}

async function verifyDuplicateBehaviour(client) {
  const tenantId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const userId = "11111111-1111-4111-8111-111111111111";
  const businessA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
  const businessB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const { departmentId } = await seedWorkforceScope(client, tenantId, userId, businessA);

  await client.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantId]);
  await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userId]);
  await client.query("SET session_replication_role = replica");

  const legalB = await client.query(
    `INSERT INTO legal_entities (tenant_id, name, status, owner_user_account_id)
     VALUES ($1, 'L2', 'active', $2) RETURNING id`,
    [tenantId, userId],
  );
  await client.query(
    `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id)
     VALUES ($1, $2, $3, 'B2', 'active', $4)`,
    [businessB, tenantId, legalB.rows[0].id, userId],
  );
  await expect23505(
    client,
    `INSERT INTO departments (tenant_id, name, status, scope_type, scope_id, owner_user_account_id)
     VALUES ($1, 'Ops', 'active', 'business', $2, $3)`,
    [tenantId, businessA, userId],
  );
  await client.query(
    `INSERT INTO departments (tenant_id, name, status, scope_type, scope_id, owner_user_account_id)
     VALUES ($1, 'Ops', 'active', 'business', $2, $3)`,
    [tenantId, businessB, userId],
  );

  await client.query(
    `INSERT INTO teams (tenant_id, department_id, name, status, scope_type, scope_id, owner_user_account_id)
     VALUES ($1, $2, 'Alpha', 'active', 'business', $3, $4)`,
    [tenantId, departmentId, businessA, userId],
  );
  await expect23505(
    client,
    `INSERT INTO teams (tenant_id, department_id, name, status, scope_type, scope_id, owner_user_account_id)
     VALUES ($1, $2, 'alpha', 'active', 'business', $3, $4)`,
    [tenantId, departmentId, businessA, userId],
  );

  await client.query(
    `INSERT INTO positions (tenant_id, name, status, scope_type, scope_id, owner_user_account_id, responsibility)
     VALUES ($1, 'Chef', 'active', 'business', $2, $3, 'Kitchen')`,
    [tenantId, businessA, userId],
  );
  await expect23505(
    client,
    `INSERT INTO positions (tenant_id, name, status, scope_type, scope_id, owner_user_account_id, responsibility)
     VALUES ($1, ' chef ', 'active', 'business', $2, $3, 'Kitchen')`,
    [tenantId, businessA, userId],
  );

  const archived = await client.query(
    `UPDATE departments SET status = 'archived' WHERE tenant_id = $1 AND scope_id = $2 AND name = 'Ops' AND scope_type = 'business'
     RETURNING id`,
    [tenantId, businessA],
  );
  await client.query(
    `INSERT INTO departments (tenant_id, name, status, scope_type, scope_id, owner_user_account_id)
     VALUES ($1, 'Ops', 'active', 'business', $2, $3)`,
    [tenantId, businessA, userId],
  );
  assert(archived.rows[0]?.id, "archived department");
  await client.query("SET session_replication_role = origin");
  console.log("  duplicate + cross-scope + archive re-create behaviour OK");
}

async function verifyRepeatApply(client) {
  await client.query(readFileSync(migration0051, "utf8"));
  console.log("  migration 0051 re-apply idempotent OK");
}

async function main() {
  stopContainer();
  docker([
    "run",
    "-d",
    "--name",
    container,
    "-e",
    "POSTGRES_PASSWORD=postgres",
    "-e",
    "POSTGRES_USER=postgres",
    "-e",
    "POSTGRES_HOST_AUTH_METHOD=trust",
    "-p",
    `127.0.0.1:${hostPort}:5432`,
    "postgres:16-alpine",
  ]);
  try {
    await waitReady();
    await recreateDb();
    const client = new Client({ connectionString: databaseUrl });
    await client.connect();
    console.log("Applying schema through 0051…");
    await applySchema(client);
    await verifyTimezoneDefaults(client);
    await verifyUniqueIndexes(client);
    await verifyDuplicateBehaviour(client);
    await verifyRepeatApply(client);
    await client.end();
    console.log("\nManagement Tranche 2 disposable migration verification: PASSED");
  } finally {
    stopContainer();
  }
}

main().catch((error) => {
  stopContainer();
  console.error(error);
  process.exit(1);
});