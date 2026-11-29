import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const adminUrl =
  process.env.DATABASE_ADMIN_URL ?? "postgresql://postgres:postgres@127.0.0.1:54329/postgres";
const databaseName = "bomi_isolation";

const tenantA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const tenantB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const userA = "11111111-1111-4111-8111-111111111111";
const userSuspended = "22222222-2222-4222-8222-222222222222";

const sqlFiles = [
  "database/migrations/0001_tenant_foundation.sql",
  "database/functions/001_tenant_access.sql",
  "database/policies/001_rls_tenant_isolation.sql",
];

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function recreateDatabase() {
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

async function applySql(client) {
  for (const relativePath of sqlFiles) {
    const sql = readFileSync(path.join(root, relativePath), "utf8");
    await client.query(sql);
  }
}

async function expectFailure(operation, description) {
  try {
    await operation();
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? error.code : "unknown";
    console.log(`  blocked as required: ${description} (${code})`);
    return;
  }
  throw new Error(`Expected failure: ${description}`);
}

async function main() {
  console.log("Applying the tenant foundation to a disposable database.");
  await recreateDatabase();
  const url = new URL(adminUrl);
  url.pathname = `/${databaseName}`;
  const client = new Client({ connectionString: url.toString() });
  await client.connect();
  await applySql(client);

  await client.query(
    `INSERT INTO tenants (id, legal_name, status) VALUES
      ($1, 'Tenant A', 'active'),
      ($2, 'Tenant B', 'active')`,
    [tenantA, tenantB],
  );
  await client.query(
    `INSERT INTO user_accounts (id, status) VALUES ($1, 'active'), ($2, 'active')`,
    [userA, userSuspended],
  );
  await client.query(
    `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES
      ($1, $2, 'active'),
      ($3, $4, 'suspended')`,
    [tenantA, userA, tenantA, userSuspended],
  );
  await client.query(
    `INSERT INTO organisations (tenant_id, name, status) VALUES
      ($1, 'Organisation A', 'active'),
      ($2, 'Organisation B', 'active')`,
    [tenantA, tenantB],
  );
  await client.query(
    `INSERT INTO audit_events (tenant_id, actor_user_account_id, action, object_type)
     VALUES ($1, $2, 'foundation.created', 'organisation')`,
    [tenantA, userA],
  );

  await client.query("SET ROLE bomi_app");
  await client.query("SELECT set_config('bomi.user_account_id', $1, false)", [userA]);

  const visible = await client.query("SELECT name FROM organisations ORDER BY name");
  assert(
    visible.rows.length === 1 && visible.rows[0].name === "Organisation A",
    `User A saw unexpected organisations: ${JSON.stringify(visible.rows)}`,
  );
  console.log("  passed: active member sees only their tenant");

  await expectFailure(
    () =>
      client.query(
        "INSERT INTO organisations (tenant_id, name, status) VALUES ($1, 'Smuggled', 'active')",
        [tenantB],
      ),
    "insert into another tenant",
  );

  await expectFailure(
    () => client.query("UPDATE audit_events SET action = 'tampered'"),
    "update of an audit event",
  );

  await client.query("SELECT set_config('bomi.user_account_id', '', false)");
  const anonymous = await client.query("SELECT count(*)::int AS count FROM organisations");
  assert(anonymous.rows[0].count === 0, "An empty actor setting still returned rows");
  console.log("  passed: missing actor sees nothing");

  await client.query("SELECT set_config('bomi.user_account_id', $1, false)", [userSuspended]);
  const suspended = await client.query("SELECT count(*)::int AS count FROM organisations");
  assert(suspended.rows[0].count === 0, "A suspended membership still returned rows");
  console.log("  passed: suspended membership sees nothing");

  await client.query("RESET ROLE");
  await client.end();

  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(
    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()",
    [databaseName],
  );
  await admin.query(`DROP DATABASE IF EXISTS ${databaseName}`);
  await admin.end();
  console.log("tenant isolation: passed");
}

main().catch((error) => {
  console.error("tenant isolation: failed");
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
