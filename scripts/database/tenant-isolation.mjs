import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const adminUrl = process.env.DATABASE_ADMIN_URL;
const databaseName = "bomi_isolation";

if (!adminUrl) {
  throw new Error("DATABASE_ADMIN_URL is required. scripts/database/run-isolation.mjs sets it.");
}

const tenantA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const tenantB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const userA = "11111111-1111-4111-8111-111111111111";
const userB = "33333333-3333-4333-8333-333333333333";
const userSuspended = "22222222-2222-4222-8222-222222222222";
const subjectA = "44444444-4444-4444-8444-444444444444";
const userDisabled = "99999999-9999-4999-8999-999999999999";
const subjectDisabled = "66666666-6666-4666-8666-666666666666";

const sqlFiles = [
  "database/migrations/0001_tenant_foundation.sql",
  "database/functions/001_tenant_access.sql",
  "database/policies/001_rls_tenant_isolation.sql",
  "database/functions/002_subject_identity.sql",
  "database/roles/002_bomi_login.sql",
];

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function log(message) {
  console.log(`  ${message}`);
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
    await client.query(readFileSync(path.join(root, relativePath), "utf8"));
  }
}

async function withActor(client, userId, tenantId, fn) {
  await client.query("BEGIN");
  try {
    await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userId]);
    await client.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantId]);
    await fn();
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

async function expectFailure(client, sql, params, description) {
  await client.query("SAVEPOINT bomi_expect");
  try {
    await client.query(sql, params);
    await client.query("ROLLBACK TO SAVEPOINT bomi_expect");
    throw new Error(`Expected failure: ${description}`);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Expected failure")) {
      throw error;
    }
    await client.query("ROLLBACK TO SAVEPOINT bomi_expect");
    const code = typeof error === "object" && error && "code" in error ? error.code : "unknown";
    log(`blocked: ${description} (${code})`);
  }
}

async function expectZeroRows(client, sql, params, description) {
  const result = await client.query(sql, params);
  assert(result.rowCount === 0, `${description} affected ${result.rowCount} rows`);
  log(`blocked: ${description} (0 rows)`);
}

async function main() {
  console.log("Reconstructing a fresh disposable database from the reviewed SQL.");
  await recreateDatabase();
  const url = new URL(adminUrl);
  url.pathname = `/${databaseName}`;
  const client = new Client({ connectionString: url.toString() });
  const peer = new Client({ connectionString: url.toString() });
  await client.connect();
  await applySql(client);

  const version = await client.query("SHOW server_version");
  console.log(`PostgreSQL ${version.rows[0].server_version}`);

  const role = await client.query(
    `SELECT rolsuper, rolbypassrls, rolcanlogin, rolcreatedb, rolcreaterole, rolinherit
     FROM pg_roles WHERE rolname = 'bomi_app'`,
  );
  assert(role.rowCount === 1, "bomi_app role is missing");
  const attributes = role.rows[0];
  console.log(`bomi_app attributes: ${JSON.stringify(attributes)}`);
  assert(attributes.rolsuper === false, "bomi_app is superuser");
  assert(attributes.rolbypassrls === false, "bomi_app bypasses row-level security");
  assert(attributes.rolcanlogin === false, "bomi_app can log in directly");
  assert(attributes.rolcreatedb === false, "bomi_app can create databases");
  assert(attributes.rolcreaterole === false, "bomi_app can create roles");
  assert(attributes.rolinherit === false, "bomi_app inherits privileges from member roles");

  const memberships = await client.query(
    `SELECT parent.rolname AS parent
     FROM pg_auth_members AS member
     JOIN pg_roles AS child ON child.oid = member.member
     JOIN pg_roles AS parent ON parent.oid = member.roleid
     WHERE child.rolname = 'bomi_app'`,
  );
  assert(memberships.rowCount === 0, `bomi_app inherits ${JSON.stringify(memberships.rows)}`);
  log("bomi_app inherits no roles");

  const login = await client.query(
    `SELECT rolsuper, rolbypassrls, rolcanlogin, rolinherit
     FROM pg_roles WHERE rolname = 'bomi_login'`,
  );
  assert(login.rowCount === 1, "bomi_login role is missing");
  assert(login.rows[0].rolsuper === false, "bomi_login is superuser");
  assert(login.rows[0].rolbypassrls === false, "bomi_login bypasses row-level security");
  assert(login.rows[0].rolcanlogin === false, "bomi_login can log in directly");
  assert(login.rows[0].rolinherit === false, "bomi_login inherits member privileges");
  const loginMembership = await client.query(
    `SELECT parent.rolname AS parent
     FROM pg_auth_members AS member
     JOIN pg_roles AS child ON child.oid = member.member
     JOIN pg_roles AS parent ON parent.oid = member.roleid
     WHERE child.rolname = 'bomi_login'`,
  );
  assert(
    loginMembership.rowCount === 1 && loginMembership.rows[0].parent === "bomi_app",
    `bomi_login membership is ${JSON.stringify(loginMembership.rows)}`,
  );
  log("bomi_login is NOLOGIN and can assume bomi_app without inheriting its grants");

  const functions = await client.query(
    `SELECT proc.proname AS name,
            proc.prosecdef AS security_definer,
            proc.proconfig AS config,
            pg_get_userbyid(proc.proowner) AS owner
     FROM pg_proc AS proc
     JOIN pg_namespace AS namespace ON namespace.oid = proc.pronamespace
     WHERE namespace.nspname = 'bomi'
     ORDER BY proc.proname`,
  );
  const functionNames = functions.rows.map((row) => row.name);
  assert(
    JSON.stringify(functionNames) ===
      JSON.stringify(["current_tenant_id", "current_user_account_id", "is_active_member", "user_account_for_subject"]),
    `unexpected functions: ${functionNames.join(",")}`,
  );
  for (const row of functions.rows) {
    assert(row.owner !== "bomi_app" && row.owner !== "bomi_login", `${row.name} is owned by ${row.owner}`);
    const config = Array.isArray(row.config) ? row.config.join(",") : "";
    assert(config.includes("search_path=pg_catalog"), `${row.name} search_path is ${config}`);
    if (row.name !== "current_user_account_id" && row.name !== "current_tenant_id") {
      assert(row.security_definer === true, `${row.name} is not security definer`);
    }
  }
  const functionGrants = await client.query(
    `SELECT routine_name, grantee
     FROM information_schema.routine_privileges
     WHERE routine_schema = 'bomi' AND grantee IN ('PUBLIC', 'bomi_login')`,
  );
  assert(functionGrants.rowCount === 0, `unexpected function grants: ${JSON.stringify(functionGrants.rows)}`);
  log("security definer functions are owned by the migration role and are not executable by PUBLIC");

  const owners = await client.query(
    `SELECT tablename, tableowner FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
  );
  console.log(`table owners: ${JSON.stringify(owners.rows)}`);
  for (const row of owners.rows) {
    assert(row.tableowner !== "bomi_app", `${row.tablename} is owned by bomi_app`);
  }

  const expectedTables = [
    "audit_events",
    "evidence_objects",
    "organisations",
    "tenant_memberships",
    "tenants",
    "user_accounts",
  ];
  const tables = owners.rows.map((row) => row.tablename);
  assert(
    JSON.stringify(tables) === JSON.stringify(expectedTables),
    `schema tables differ from Prisma models: ${tables.join(",")}`,
  );

  const publicGrants = await client.query(
    `SELECT table_name, privilege_type
     FROM information_schema.role_table_grants
     WHERE table_schema = 'public' AND grantee = 'PUBLIC'`,
  );
  assert(publicGrants.rowCount === 0, `PUBLIC has table grants: ${JSON.stringify(publicGrants.rows)}`);
  log("PUBLIC has no table grants");

  const forced = await client.query(
    `SELECT relname, relrowsecurity, relforcerowsecurity
     FROM pg_class
     WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'
     ORDER BY relname`,
  );
  console.log(`row security: ${JSON.stringify(forced.rows)}`);
  for (const row of forced.rows) {
    assert(row.relrowsecurity === true, `${row.relname} does not enable row-level security`);
    assert(row.relforcerowsecurity === true, `${row.relname} does not force row-level security`);
  }

  await client.query(
    `INSERT INTO tenants (id, legal_name, status) VALUES
      ($1, 'Tenant A', 'active'),
      ($2, 'Tenant B', 'active')`,
    [tenantA, tenantB],
  );
  await client.query(
    `INSERT INTO user_accounts (id, status, supabase_user_id) VALUES
      ($1, 'active', $4), ($2, 'active', NULL), ($3, 'active', NULL), ($5, 'disabled', $6)`,
    [userA, userB, userSuspended, subjectA, userDisabled, subjectDisabled],
  );
  await client.query(
    `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES
      ($1, $2, 'active'),
      ($3, $4, 'active'),
      ($1, $5, 'suspended')`,
    [tenantA, userA, tenantB, userB, userSuspended],
  );
  await client.query(
    `INSERT INTO organisations (tenant_id, name, status) VALUES
      ($1, 'Organisation A', 'active'),
      ($2, 'Organisation B', 'active')`,
    [tenantA, tenantB],
  );
  await client.query(
    `INSERT INTO audit_events (tenant_id, actor_user_account_id, action, object_type) VALUES
      ($1, $2, 'foundation.created', 'organisation'),
      ($3, $4, 'foundation.created', 'organisation')`,
    [tenantA, userA, tenantB, userB],
  );
  await client.query(
    `INSERT INTO evidence_objects (tenant_id, storage_provider, bucket, object_key, created_by) VALUES
      ($1, 'cloudflare_r2', 'bomi-evidence-dev', $2, $3),
      ($4, 'cloudflare_r2', 'bomi-evidence-dev', $5, $6)`,
    [tenantA, `${tenantA}/original.pdf`, userA, tenantB, `${tenantB}/original.pdf`, userB],
  );

  await client.query("SET ROLE bomi_app");
  const who = await client.query("SELECT current_user");
  assert(who.rows[0].current_user === "bomi_app", `queries ran as ${who.rows[0].current_user}`);
  log("subsequent statements run as bomi_app");

  await withActor(client, userA, tenantA, async () => {
    const visible = await client.query("SELECT name FROM organisations ORDER BY name");
    assert(
      visible.rows.length === 1 && visible.rows[0].name === "Organisation A",
      `active member saw ${JSON.stringify(visible.rows)}`,
    );
    log("passed: active member reads only their tenant");

    const supplied = await client.query(
      "SELECT count(*)::int AS count FROM organisations WHERE tenant_id = $1",
      [tenantB],
    );
    assert(supplied.rows[0].count === 0, "a supplied tenant id revealed another tenant");
    log("passed: supplying Tenant B's id does not reveal Tenant B");

    const joined = await client.query(
      `SELECT organisations.name
       FROM organisations
       JOIN tenants ON tenants.id = organisations.tenant_id
       ORDER BY organisations.name`,
    );
    assert(
      joined.rows.length === 1 && joined.rows[0].name === "Organisation A",
      `join revealed ${JSON.stringify(joined.rows)}`,
    );
    log("passed: a join does not reveal the other tenant");

    const ownInsert = await client.query(
      "INSERT INTO organisations (tenant_id, name, status) VALUES ($1, 'Organisation A2', 'active') RETURNING name",
      [tenantA],
    );
    assert(ownInsert.rows[0].name === "Organisation A2", "active member could not insert into their own tenant");
    log("passed: active member can insert into their own tenant");

    const probe = await client.query("SELECT bomi.is_active_member($1::uuid) AS allowed", [tenantB]);
    assert(probe.rows[0].allowed === false, "membership function reported Tenant B as allowed");
    log("passed: membership function does not grant Tenant B");

    await expectFailure(
      client,
      "INSERT INTO organisations (tenant_id, name, status) VALUES ($1, 'Smuggled', 'active')",
      [tenantB],
      "insert into Tenant B",
    );
    await expectZeroRows(
      client,
      "UPDATE organisations SET name = 'Hacked' WHERE tenant_id = $1",
      [tenantB],
      "update of Tenant B",
    );
    await expectFailure(
      client,
      "UPDATE organisations SET tenant_id = $1 WHERE name = 'Organisation A'",
      [tenantB],
      "move of an organisation into Tenant B",
    );
    await expectFailure(client, "DELETE FROM organisations WHERE tenant_id = $1", [tenantB], "delete of Tenant B");
    await expectFailure(client, "UPDATE audit_events SET action = 'tampered'", [], "update of an audit event");
    await expectFailure(client, "DELETE FROM audit_events", [], "delete of an audit event");
    await expectFailure(
      client,
      "UPDATE evidence_objects SET object_key = 'replaced'",
      [],
      "update of evidence metadata",
    );
    await expectFailure(client, "DELETE FROM evidence_objects", [], "delete of evidence metadata");
    await expectFailure(
      client,
      `INSERT INTO audit_events (tenant_id, actor_user_account_id, action, object_type)
       VALUES ($1, $2, 'foundation.smuggled', 'organisation')`,
      [tenantB, userA],
      "audit insert into Tenant B",
    );
    await expectFailure(client, "CREATE TABLE bomi_should_not_exist (id integer)", [], "create table as bomi_app");
    await expectFailure(
      client,
      `INSERT INTO evidence_objects (tenant_id, storage_provider, bucket, object_key)
       VALUES ($1, 'cloudflare_r2', 'bomi-evidence-dev', $2)`,
      [tenantB, `${tenantB}/smuggled.pdf`],
      "evidence insert into Tenant B",
    );
  });

  await withActor(client, "", "", async () => {
    const anonymous = await client.query("SELECT count(*)::int AS count FROM organisations");
    assert(anonymous.rows[0].count === 0, "missing actor saw rows");
    log("passed: missing actor sees nothing");
  });

  await withActor(client, "12121212-1212-4121-8121-121212121212", tenantA, async () => {
    const unknownActor = await client.query("SELECT count(*)::int AS count FROM organisations");
    assert(unknownActor.rows[0].count === 0, "unknown actor saw rows");
    log("passed: unknown actor sees nothing");
  });

  await withActor(client, userSuspended, tenantA, async () => {
    const suspended = await client.query("SELECT count(*)::int AS count FROM organisations");
    assert(suspended.rows[0].count === 0, "suspended membership saw rows");
    log("passed: suspended membership sees nothing");
  });

  await client.query("BEGIN");
  await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userA]);
  await client.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantA]);
  const during = await client.query("SELECT count(*)::int AS count FROM organisations");
  assert(during.rows[0].count === 2, "transaction-local actor could not read during the transaction");
  await client.query("COMMIT");
  const leaked = await client.query("SELECT count(*)::int AS count FROM organisations");
  assert(leaked.rows[0].count === 0, "actor context remained after COMMIT");
  log("passed: transaction-local actor context does not survive COMMIT");

  await client.query("SELECT set_config('bomi.user_account_id', $1, false)", [userA]);
  await client.query("SELECT set_config('bomi.tenant_id', $1, false)", [tenantA]);
  const sessionScoped = await client.query("SELECT count(*)::int AS count FROM organisations");
  assert(sessionScoped.rows[0].count >= 1, "session-level actor setting did not apply");
  await client.query("SELECT set_config('bomi.user_account_id', '', false)");
  await client.query("SELECT set_config('bomi.tenant_id', '', false)");
  const cleared = await client.query("SELECT count(*)::int AS count FROM organisations");
  assert(cleared.rows[0].count === 0, "session-level actor setting survived an explicit clear");
  log("passed: a session-level actor setting persists until it is cleared");

  await peer.connect();
  await peer.query("SET ROLE bomi_app");
  await Promise.all([
    withActor(client, userA, tenantA, async () => {
      const rows = await client.query("SELECT name FROM organisations ORDER BY name");
      assert(
        rows.rows.length === 2 && rows.rows.every((row) => row.name.startsWith("Organisation A")),
        "actor A saw another tenant",
      );
    }),
    withActor(peer, userB, tenantB, async () => {
      const rows = await peer.query("SELECT name FROM organisations");
      assert(rows.rows.length === 1 && rows.rows[0].name === "Organisation B", "actor B saw another tenant");
    }),
  ]);
  log("passed: concurrent connections keep separate actors");

  await client.query("BEGIN");
  await client.query("SET LOCAL ROLE bomi_app");
  const mapped = await client.query("SELECT bomi.user_account_for_subject($1::uuid) AS id", [subjectA]);
  assert(mapped.rows[0].id === userA, "subject did not map to the active account");
  const unknown = await client.query("SELECT bomi.user_account_for_subject($1::uuid) AS id", [userA]);
  assert(unknown.rows[0].id === null, "a BOMI account id was accepted as a Supabase subject");
  const disabled = await client.query("SELECT bomi.user_account_for_subject($1::uuid) AS id", [subjectDisabled]);
  assert(disabled.rows[0].id === null, "a disabled account was mapped");
  await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [mapped.rows[0].id]);
  const ownMemberships = await client.query("SELECT tenant_id FROM tenant_memberships");
  assert(
    ownMemberships.rows.length === 1 && ownMemberships.rows[0].tenant_id === tenantA,
    "the verified session saw another tenant",
  );
  await client.query("COMMIT");
  const clearedAfterSession = await client.query("SELECT count(*)::int AS count FROM organisations");
  assert(clearedAfterSession.rows[0].count === 0, "verified session actor survived COMMIT");
  log("passed: a verified subject opens a transaction-local session");

  await client.query("RESET ROLE");
  const preserved = await client.query(
    "SELECT name FROM organisations WHERE tenant_id = $1",
    [tenantB],
  );
  assert(preserved.rows[0].name === "Organisation B", "Tenant B was modified");
  log("passed: Tenant B is unchanged after the restricted session");

  await peer.end();
  await client.end();

  const lifecycle = spawnSync(process.execPath, [path.join(root, "scripts/database/session-lifecycle.mjs")], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, DATABASE_ADMIN_URL: adminUrl, BOMI_ISOLATION_DATABASE: databaseName },
  });
  if ((lifecycle.status ?? 1) !== 0) {
    throw new Error("session lifecycle failed");
  }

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
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exit(1);
});
