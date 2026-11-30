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
const userOther = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const subjectDisabled = "66666666-6666-4666-8666-666666666666";

const sqlFiles = [
  "database/migrations/0001_tenant_foundation.sql",
  "database/functions/001_tenant_access.sql",
  "database/migrations/0002_organisation_hierarchy.sql",
  "database/migrations/0003_evidence_audit_foundation.sql",
  "database/migrations/0004_workforce.sql",
  "database/policies/001_rls_tenant_isolation.sql",
  "database/policies/002_organisation_rls.sql",
  "database/policies/003_evidence_audit_rls.sql",
  "database/policies/004_workforce_rls.sql",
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
  const securityDefiner = new Set([
    "account_is_active_member",
    "append_audit_event",
    "department_parent_is_safe",
    "department_scope",
    "is_active_member",
    "position_scope",
    "reject_unauthorised_annotation",
    "team_scope",
    "user_account_for_subject",
  ]);
  const securityInvoker = new Set([
    "current_actor_holds_catalogue_permission",
    "current_actor_holds_workforce_permission",
    "current_actor_may_cross_module",
    "current_tenant_id",
    "current_user_account_id",
    "enforce_workforce_write",
    "module_is_active",
    "organisation_scope_exists",
    "protect_evidence_original",
    "record_organisation_change",
    "reject_direct_audit_insert",
    "reject_inactive_owner",
    "reject_invalid_workforce_permission",
    "reject_invalid_evidence_permission",
    "reject_ungranted_cross_module_operation",
    "reject_unknown_organisation_scope",
  ]);
  assert(
    JSON.stringify(functionNames) === JSON.stringify([...securityDefiner, ...securityInvoker].sort()),
    `unexpected functions: ${functionNames.join(",")}`,
  );
  for (const row of functions.rows) {
    assert(row.owner !== "bomi_app" && row.owner !== "bomi_login", `${row.name} is owned by ${row.owner}`);
    const config = Array.isArray(row.config) ? row.config.join(",") : "";
    assert(config.includes("search_path=pg_catalog"), `${row.name} search_path is ${config}`);
    if (securityDefiner.has(row.name)) {
      assert(row.security_definer === true, `${row.name} is not security definer`);
    } else {
      assert(row.security_definer === false, `${row.name} bypasses the request role`);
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
    "assignments",
    "audit_events",
    "authority_limits",
    "branches",
    "brands",
    "businesses",
    "cross_module_operations",
    "departments",
    "employments",
    "evidence_annotations",
    "evidence_objects",
    "evidence_permission_grants",
    "industry_module_activations",
    "legal_entities",
    "locations",
    "module_access_grants",
    "organisational_memberships",
    "organisations",
    "permission_conflicts",
    "permissions",
    "positions",
    "role_permissions",
    "roles",
    "teams",
    "tenant_memberships",
    "tenants",
    "user_accounts",
    "workforce_members",
    "workforce_permission_grants",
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
      ($1, 'active', $4), ($2, 'active', NULL), ($3, 'active', NULL), ($5, 'disabled', $6),
      ($7, 'active', NULL)`,
    [userA, userB, userSuspended, subjectA, userDisabled, subjectDisabled, userOther],
  );
  await client.query(
    `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES
      ($1, $2, 'active'),
      ($3, $4, 'active'),
      ($1, $5, 'suspended'),
      ($1, $6, 'active')`,
    [tenantA, userA, tenantB, userB, userSuspended, userOther],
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

  const legalEntity = "c1111111-1111-4111-8111-111111111111";
  const business = "c2222222-2222-4222-8222-222222222222";
  const roleId = "c3333333-3333-4333-8333-333333333333";
  const industryColumns = await client.query(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'businesses' AND column_name ILIKE '%industry%'`,
  );
  assert(industryColumns.rowCount === 0, "a business stores an industry classification");
  log("passed: a business has no industry column");

  await withActor(client, userA, tenantA, async () => {
    await client.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id)
       VALUES ($1, $2, 'Entity A', 'active', $3)`,
      [legalEntity, tenantA, userA],
    );
    await client.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'Business A', 'active', $4)`,
      [business, tenantA, legalEntity, userA],
    );
    const modules = ["food_and_beverage", "hospitality", "construction"];
    for (const moduleCode of modules) {
      await client.query(
        `INSERT INTO industry_module_activations
           (tenant_id, module_code, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, 'business', $3, 'active', $4)`,
        [tenantA, moduleCode, business, userA],
      );
      const active = await client.query(
        "SELECT bomi.module_is_active($1, 'business', $2::uuid) AS active",
        [moduleCode, business],
      );
      assert(active.rows[0].active === true, `${moduleCode} did not activate`);
    }
    const activeSet = await client.query(
      `SELECT module_code FROM industry_module_activations
       WHERE scope_id = $1 AND status = 'active' ORDER BY module_code`,
      [business],
    );
    assert(activeSet.rows.length === 3, `expected three modules, saw ${JSON.stringify(activeSet.rows)}`);
    log("passed: one business runs all three industry modules");

    const beforeGrant = await client.query(
      `SELECT bomi.current_actor_may_cross_module('hospitality', 'food_and_beverage', 'read', 'business', $1::uuid) AS allowed`,
      [business],
    );
    assert(beforeGrant.rows[0].allowed === false, "activation alone allowed a cross-module read");
    log("passed: two active modules do not grant cross-module access");

    await client.query(
      `INSERT INTO module_access_grants
         (tenant_id, actor_user_account_id, source_module, target_module, action, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, 'hospitality', 'food_and_beverage', 'read', 'business', $3, 'active', $2)`,
      [tenantA, userA, business],
    );
    const afterGrant = await client.query(
      `SELECT bomi.current_actor_may_cross_module('hospitality', 'food_and_beverage', 'read', 'business', $1::uuid) AS allowed`,
      [business],
    );
    assert(afterGrant.rows[0].allowed === true, "an explicit read grant was refused");
    const write = await client.query(
      `SELECT bomi.current_actor_may_cross_module('hospitality', 'food_and_beverage', 'write', 'business', $1::uuid) AS allowed`,
      [business],
    );
    assert(write.rows[0].allowed === false, "a read grant allowed a write");
    log("passed: a grant allows only its named action");

    const otherBusiness = "c4444444-4444-4444-8444-444444444444";
    const location = "c5555555-5555-4555-8555-555555555555";
    const branch = "c6666666-6666-4666-8666-666666666666";
    await client.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'Business B', 'active', $4)`,
      [otherBusiness, tenantA, legalEntity, userA],
    );
    await client.query(
      `INSERT INTO branches (id, tenant_id, business_id, name, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'Branch A', 'active', $4)`,
      [branch, tenantA, business, userA],
    );
    await client.query(
      `INSERT INTO locations (id, tenant_id, branch_id, name, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'Location A', 'active', $4)`,
      [location, tenantA, branch, userA],
    );
    await client.query(
      `INSERT INTO cross_module_operations (tenant_id, source_module, target_module, action, scope_type, scope_id)
       VALUES ($1, 'hospitality', 'food_and_beverage', 'read', 'business', $2)`,
      [tenantA, business],
    );
    log("passed: the protected operation is checked by the database");
    await expectFailure(
      client,
      `INSERT INTO cross_module_operations (tenant_id, source_module, target_module, action, scope_type, scope_id)
       VALUES ($1, 'hospitality', 'food_and_beverage', 'read', 'business', $2)`,
      [tenantA, otherBusiness],
      "grant for Business A used on Business B",
    );
    await expectFailure(
      client,
      `INSERT INTO cross_module_operations (tenant_id, source_module, target_module, action, scope_type, scope_id)
       VALUES ($1, 'hospitality', 'food_and_beverage', 'read', 'location', $2)`,
      [tenantA, location],
      "business grant used on its location",
    );
    await expectFailure(
      client,
      `INSERT INTO cross_module_operations (tenant_id, source_module, target_module, action, scope_type, scope_id)
       VALUES ($1, 'hospitality', 'food_and_beverage', 'write', 'business', $2)`,
      [tenantA, business],
      "read grant used for a write operation",
    );
    log("passed: a grant does not widen to another node or action");

    await client.query(
      `INSERT INTO roles (id, tenant_id, code, name, status, owner_user_account_id)
       VALUES ($1, $2, 'manager', 'Manager', 'active', $3)`,
      [roleId, tenantA, userA],
    );
    await client.query(
      `INSERT INTO authority_limits
         (tenant_id, role_id, scope_type, scope_id, permission_id, limit_amount, currency_code, status, owner_user_account_id)
       VALUES ($1, $2, 'business', $3, '11111111-1111-4111-8111-111111111105', 1000, 'NGN', 'active', $4)`,
      [tenantA, roleId, business, userA],
    );
    const ownedByOther = "c7777777-7777-4777-8777-777777777777";
    await client.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id)
       VALUES ($1, $2, 'Entity owned by the other member', 'active', $3)`,
      [ownedByOther, tenantA, userOther],
    );
    await client.query(
      `INSERT INTO evidence_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, status, owner_user_account_id)
       VALUES ($1, $2, '11111111-1111-4111-8111-111111111112', 'tenant', 'active', $2)`,
      [tenantA, userA],
    );
    const history = await client.query(
      `SELECT actor_user_account_id, payload
       FROM audit_events WHERE object_id = $1 AND action = 'insert'`,
      [ownedByOther],
    );
    assert(history.rows.length === 1, "the legal entity change was not audited");
    assert(history.rows[0].actor_user_account_id === userA, "audit actor was not the session actor");
    assert(
      history.rows[0].payload.owner_user_account_id === userOther,
      "audit payload did not preserve the recorded owner",
    );
    assert(history.rows[0].payload.name === "Entity owned by the other member", "audit payload omitted the change");
    await expectFailure(
      client,
      "UPDATE audit_events SET actor_user_account_id = $1 WHERE object_id = $2",
      [userOther, ownedByOther],
      "rewrite of an audit actor",
    );
    log("passed: audit actor comes from the session and the row is append-only");

    const limit = await client.query("SELECT enforcement FROM authority_limits");
    assert(limit.rows.every((row) => row.enforcement === "not_enforced"), "an authority limit claimed enforcement");
    await expectFailure(
      client,
      "UPDATE authority_limits SET enforcement = 'enforced'",
      [],
      "mark an authority limit as enforced",
    );
    const approvalFunction = await client.query(
      `SELECT proname FROM pg_proc
       JOIN pg_namespace ON pg_namespace.oid = pg_proc.pronamespace
       WHERE nspname = 'bomi' AND proname ILIKE '%approv%'`,
    );
    assert(approvalFunction.rowCount === 0, "a database function enforces approval");
    log("passed: authority limits are stored and not enforced");

    const capturePermission = "11111111-1111-4111-8111-111111111109";
    const readPermission = "11111111-1111-4111-8111-111111111110";
    const annotatePermission = "11111111-1111-4111-8111-111111111111";
    const evidenceKey = `${tenantA}/originals/receipt.pdf`;
    const otherOriginalKey = `${tenantA}/originals/other-member.pdf`;
    await expectFailure(
      client,
      `INSERT INTO evidence_objects
         (tenant_id, storage_provider, bucket, object_key, checksum_sha256, scope_type, scope_id)
       VALUES ($1, 'cloudflare_r2', 'bomi-evidence-dev', $2, 'abc123', 'business', $3)`,
      [tenantA, evidenceKey, business],
      "evidence capture without a grant",
    );
    await expectFailure(
      client,
      `INSERT INTO evidence_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, '11111111-1111-4111-8111-111111111105', 'business', $3, 'active', $2)`,
      [tenantA, userA, business],
      "grant of a payment permission through evidence access",
    );
    await expectFailure(
      client,
      `INSERT INTO evidence_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, '11111111-1111-4111-8111-111111111112', 'business', $3, 'active', $2)`,
      [tenantA, userA, business],
      "audit read granted on a business",
    );
    await client.query("RESET ROLE");
    await client.query(
      `INSERT INTO evidence_objects
         (tenant_id, storage_provider, bucket, object_key, checksum_sha256, scope_type, scope_id, created_by)
       VALUES ($1, 'cloudflare_r2', 'bomi-evidence-dev', $2, 'other', 'business', $3, $4)`,
      [tenantA, otherOriginalKey, business, userOther],
    );
    await client.query("SET ROLE bomi_app");
    await client.query(
      `INSERT INTO evidence_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
      [tenantA, userA, capturePermission, business],
    );
    const hiddenOriginal = await client.query(
      "SELECT count(*)::int AS count FROM evidence_objects WHERE object_key = $1",
      [otherOriginalKey],
    );
    assert(hiddenOriginal.rows[0].count === 0, "a capture grant revealed another member's original");
    await expectFailure(
      client,
      `INSERT INTO evidence_objects
         (tenant_id, storage_provider, bucket, object_key, checksum_sha256, scope_type, scope_id)
       VALUES ($1, 'cloudflare_r2', 'bomi-evidence-dev', $2, 'abc123', 'business', $3)`,
      [tenantA, evidenceKey, otherBusiness],
      "business capture grant used on another business",
    );
    await expectFailure(
      client,
      `INSERT INTO evidence_objects
         (tenant_id, storage_provider, bucket, object_key, checksum_sha256, scope_type, scope_id)
       VALUES ($1, 'cloudflare_r2', 'bomi-evidence-dev', $2, 'abc123', 'location', $3)`,
      [tenantA, `${tenantA}/originals/location.pdf`, location],
      "business capture grant used on its location",
    );
    const captured = await client.query(
      `INSERT INTO evidence_objects
         (tenant_id, storage_provider, bucket, object_key, checksum_sha256, byte_size, content_type, scope_type, scope_id, created_by)
       VALUES ($1, 'cloudflare_r2', 'bomi-evidence-dev', $2, 'abc123', 1200, 'application/pdf', 'business', $3, $4)`,
      [tenantA, evidenceKey, business, userOther],
    );
    assert(captured.rowCount === 1, "the original was not registered");
    const ownHidden = await client.query(
      "SELECT count(*)::int AS count FROM evidence_objects WHERE object_key = $1",
      [evidenceKey],
    );
    assert(ownHidden.rows[0].count === 0, "the registering actor read the original without evidence.read");
    const registered = await client.query(
      `SELECT payload FROM audit_events
       WHERE object_type = 'evidence_objects' AND payload->>'object_key' = $1`,
      [evidenceKey],
    );
    assert(registered.rows.length === 1, "the original registration was not audited");
    assert(registered.rows[0].payload.created_by === userA, "evidence creator was taken from the request");
    assert(registered.rows[0].payload.checksum_sha256 === "abc123", "the registered checksum was not stored");
    const evidenceId = registered.rows[0].payload.id;
    await client.query(
      `INSERT INTO evidence_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
      [tenantA, userA, readPermission, business],
    );
    const readable = await client.query(
      "SELECT checksum_sha256 FROM evidence_objects WHERE object_key = $1 ORDER BY object_key",
      [evidenceKey],
    );
    assert(readable.rows[0].checksum_sha256 === "abc123", "evidence.read did not reveal the registered original");
    const otherReadable = await client.query(
      "SELECT checksum_sha256 FROM evidence_objects WHERE object_key = $1",
      [otherOriginalKey],
    );
    assert(otherReadable.rows[0].checksum_sha256 === "other", "evidence.read did not reveal the other original at that node");
    await client.query("RESET ROLE");
    await client.query(
      `INSERT INTO evidence_objects
         (tenant_id, storage_provider, bucket, object_key, checksum_sha256, scope_type, scope_id, created_by)
       VALUES ($1, 'cloudflare_r2', 'bomi-evidence-dev', $2, 'elsewhere', 'business', $3, $4)`,
      [tenantA, `${tenantA}/originals/business-b.pdf`, otherBusiness, userA],
    );
    await client.query("SET ROLE bomi_app");
    const otherNode = await client.query(
      "SELECT count(*)::int AS count FROM evidence_objects WHERE object_key = $1",
      [`${tenantA}/originals/business-b.pdf`],
    );
    assert(otherNode.rows[0].count === 0, "a business read grant revealed another business");
    await client.query(
      "UPDATE evidence_permission_grants SET status = 'revoked' WHERE permission_id = $1 AND actor_user_account_id = $2 AND scope_id = $3",
      [readPermission, userA, business],
    );
    const afterRevoke = await client.query(
      "SELECT count(*)::int AS count FROM evidence_objects WHERE object_key = $1",
      [evidenceKey],
    );
    assert(afterRevoke.rows[0].count === 0, "revoking evidence.read left the original visible");
    await expectFailure(
      client,
      `INSERT INTO evidence_annotations (tenant_id, evidence_object_id, note) VALUES ($1, $2, 'A later note')`,
      [tenantA, evidenceId],
      "annotation without an annotation grant",
    );
    await client.query(
      `INSERT INTO evidence_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
      [tenantA, userA, annotatePermission, business],
    );
    const hiddenNote = await client.query(
      `INSERT INTO evidence_annotations (tenant_id, evidence_object_id, note)
       VALUES ($1, $2, 'Counted cartons do not match the receipt')`,
      [tenantA, evidenceId],
    );
    assert(hiddenNote.rowCount === 1, "the annotation was not stored");
    const hiddenNotes = await client.query(
      "SELECT count(*)::int AS count FROM evidence_annotations WHERE evidence_object_id = $1",
      [evidenceId],
    );
    assert(hiddenNotes.rows[0].count === 0, "an annotation bypassed evidence.read");
    const stillHidden = await client.query(
      "SELECT count(*)::int AS count FROM evidence_objects WHERE id = $1",
      [evidenceId],
    );
    assert(stillHidden.rows[0].count === 0, "an annotation made the original readable");
    await client.query(
      `INSERT INTO evidence_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
      [tenantA, userA, readPermission, business],
    );
    const unchanged = await client.query(
      "SELECT checksum_sha256 FROM evidence_objects WHERE id = $1",
      [evidenceId],
    );
    assert(unchanged.rows[0].checksum_sha256 === "abc123", "an annotation changed the original");
    const visibleNote = await client.query(
      "SELECT note FROM evidence_annotations WHERE evidence_object_id = $1",
      [evidenceId],
    );
    assert(visibleNote.rows[0].note === "Counted cartons do not match the receipt", "evidence.read did not reveal the annotation");
    const annotationAudit = await client.query(
      `SELECT actor_user_account_id, payload
       FROM audit_events WHERE object_type = 'evidence_annotations' AND payload->>'evidence_object_id' = $1`,
      [evidenceId],
    );
    assert(annotationAudit.rows.length === 1, "the annotation was not audited");
    const noteId = annotationAudit.rows[0].payload.id;
    assert(annotationAudit.rows[0].actor_user_account_id === userA, "annotation audit actor was not the session");
    assert(
      annotationAudit.rows[0].payload.note === "Counted cartons do not match the receipt",
      "annotation audit omitted the note",
    );
    await expectFailure(
      client,
      "UPDATE evidence_objects SET checksum_sha256 = 'rewritten' WHERE id = $1",
      [evidenceId],
      "rewrite of an original checksum",
    );
    await expectFailure(
      client,
      "UPDATE evidence_annotations SET note = 'rewritten' WHERE id = $1",
      [noteId],
      "rewrite of an annotation",
    );
    await expectFailure(
      client,
      "DELETE FROM evidence_annotations WHERE id = $1",
      [noteId],
      "delete of an annotation",
    );
    await client.query(
      "UPDATE evidence_permission_grants SET status = 'revoked' WHERE permission_id = $1 AND actor_user_account_id = $2",
      [capturePermission, userA],
    );
    await expectFailure(
      client,
      `INSERT INTO evidence_objects
         (tenant_id, storage_provider, bucket, object_key, checksum_sha256, scope_type, scope_id)
       VALUES ($1, 'cloudflare_r2', 'bomi-evidence-dev', $2, 'abc123', 'business', $3)`,
      [tenantA, `${tenantA}/originals/second.pdf`, business],
      "capture after the grant was revoked",
    );
    await expectFailure(
      client,
      "UPDATE evidence_permission_grants SET actor_user_account_id = $1 WHERE permission_id = $2",
      [userOther, readPermission],
      "rewrite of an evidence grant actor",
    );
    await expectFailure(
      client,
      "SELECT bomi.append_audit_event($1::uuid, 'forged', 'evidence_objects', $2::uuid, '{}'::jsonb)",
      [tenantA, evidenceId],
      "direct audit append",
    );
    await expectFailure(
      client,
      `INSERT INTO audit_events (tenant_id, actor_user_account_id, action, object_type)
       VALUES ($1, $2, 'forged', 'evidence_objects')`,
      [tenantA, userOther],
      "direct audit insert",
    );
    log("passed: evidence access follows the catalogue and originals stay unchanged");

    const workforceRead = "11111111-1111-4111-8111-111111111113";
    const workforceStructure = "11111111-1111-4111-8111-111111111114";
    const workforceEmployment = "11111111-1111-4111-8111-111111111115";
    const departmentId = "d1111111-1111-4111-8111-111111111111";
    const childDepartmentId = "d2222222-2222-4222-8222-222222222222";
    const otherDepartmentId = "d3333333-3333-4333-8333-333333333331";
    const teamId = "d3333333-3333-4333-8333-333333333333";
    const positionId = "d4444444-4444-4444-8444-444444444444";
    const memberId = "d5555555-5555-4555-8555-555555555555";
    const employmentId = "d6666666-6666-4666-8666-666666666666";
    await client.query("RESET ROLE");
    const employmentsBefore = await client.query("SELECT count(*)::int AS count FROM employments");
    const accountsBefore = await client.query("SELECT count(*)::int AS count FROM user_accounts");
    await client.query("SET ROLE bomi_app");
    await client.query(
      `INSERT INTO organisational_memberships
         (tenant_id, user_account_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, 'business', $3, 'active', $2)`,
      [tenantA, userA, business],
    );
    await client.query("RESET ROLE");
    const employmentsAfterMembership = await client.query("SELECT count(*)::int AS count FROM employments");
    assert(
      employmentsAfterMembership.rows[0].count === employmentsBefore.rows[0].count,
      "an organisational membership created an employment",
    );
    await client.query("SET ROLE bomi_app");
    await expectFailure(
      client,
      `INSERT INTO departments (id, tenant_id, name, status, scope_type, scope_id)
       VALUES ($1, $2, 'Kitchen', 'active', 'business', $3)`,
      [departmentId, tenantA, business],
      "department without a structure grant",
    );
    await client.query(
      `INSERT INTO workforce_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
      [tenantA, userA, workforceStructure, business],
    );
    await client.query(
      `INSERT INTO departments (id, tenant_id, name, status, scope_type, scope_id)
       VALUES ($1, $2, 'Kitchen', 'active', 'business', $3)`,
      [departmentId, tenantA, business],
    );
    await client.query(
      `INSERT INTO departments (id, tenant_id, parent_department_id, name, status, scope_type, scope_id)
       VALUES ($1, $2, $3, 'Pastry', 'active', 'business', $4)`,
      [childDepartmentId, tenantA, departmentId, business],
    );
    const hiddenUpdate = await client.query(
      "UPDATE departments SET parent_department_id = $1 WHERE id = $2",
      [childDepartmentId, departmentId],
    );
    assert(hiddenUpdate.rowCount === 0, "a structure grant changed a department the actor cannot read");
    const manageOnlyRename = await client.query(
      "UPDATE departments SET name = 'Renamed without read' WHERE id = $1",
      [departmentId],
    );
    assert(manageOnlyRename.rowCount === 0, "workforce.manage_structure alone updated a department");
    await client.query(
      `INSERT INTO teams (id, tenant_id, department_id, name, status, scope_type, scope_id)
       VALUES ($1, $2, $3, 'Service', 'active', 'business', $4)`,
      [teamId, tenantA, departmentId, business],
    );
    await client.query(
      `INSERT INTO positions (id, tenant_id, department_id, name, responsibility, status, scope_type, scope_id)
       VALUES ($1, $2, $3, 'Head chef', 'Runs the kitchen service', 'active', 'business', $4)`,
      [positionId, tenantA, departmentId, business],
    );
    const hiddenDepartments = await client.query("SELECT count(*)::int AS count FROM departments");
    assert(hiddenDepartments.rows[0].count === 0, "structure management granted workforce read");
    await client.query(
      `INSERT INTO workforce_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
      [tenantA, userA, workforceRead, business],
    );
    const visibleDepartments = await client.query(
      "SELECT name FROM departments WHERE id = $1",
      [departmentId],
    );
    assert(visibleDepartments.rows[0].name === "Kitchen", "workforce.read did not reveal the department");
    await expectFailure(
      client,
      "UPDATE departments SET parent_department_id = $1 WHERE id = $2",
      [childDepartmentId, departmentId],
      "department parent cycle",
    );
    const renamed = await client.query(
      "UPDATE departments SET name = 'Kitchen service' WHERE id = $1",
      [departmentId],
    );
    assert(renamed.rowCount === 1, "read and structure grants did not update the department");
    const renamedRow = await client.query("SELECT name FROM departments WHERE id = $1", [departmentId]);
    assert(renamedRow.rows[0].name === "Kitchen service", "the department update was not stored");
    await client.query(
      `UPDATE workforce_permission_grants
       SET status = 'revoked'
       WHERE permission_id = $1 AND actor_user_account_id = $2 AND scope_id = $3 AND status = 'active'`,
      [workforceStructure, userA, business],
    );
    const readOnlyView = await client.query("SELECT name FROM departments WHERE id = $1", [departmentId]);
    assert(readOnlyView.rows[0].name === "Kitchen service", "revoking structure management hid the department");
    const readOnlyUpdate = await client.query(
      "UPDATE departments SET name = 'Closed kitchen' WHERE id = $1",
      [departmentId],
    );
    assert(readOnlyUpdate.rowCount === 0, "workforce.read alone updated a department");
    await expectFailure(
      client,
      `INSERT INTO assignments (tenant_id, employment_id, scope_type, scope_id, team_id, status)
       VALUES ($1, $2, 'location', $3, $4, 'active')`,
      [tenantA, employmentId, location, teamId],
      "business team assigned at a location",
    );
    await client.query(
      `INSERT INTO workforce_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
      [tenantA, userA, workforceEmployment, business],
    );
    await client.query(
      `INSERT INTO workforce_members (id, tenant_id, legal_name, status, scope_type, scope_id)
       VALUES ($1, $2, 'Ada Okonkwo', 'active', 'business', $3)`,
      [memberId, tenantA, business],
    );
    await client.query(
      "UPDATE evidence_permission_grants SET status = 'revoked' WHERE permission_id = $1 AND actor_user_account_id = $2 AND status = 'active'",
      [readPermission, userA],
    );
    await client.query(
      `INSERT INTO employments
         (id, tenant_id, workforce_member_id, status, scope_type, scope_id, evidence_object_id)
       VALUES ($1, $2, $3, 'active', 'business', $4, $5)`,
      [employmentId, tenantA, memberId, business, evidenceId],
    );
    const evidenceHidden = await client.query(
      "SELECT count(*)::int AS count FROM evidence_objects WHERE id = $1",
      [evidenceId],
    );
    assert(evidenceHidden.rows[0].count === 0, "an employment revealed the original evidence");
    await client.query(
      `INSERT INTO assignments (id, tenant_id, employment_id, scope_type, scope_id, team_id, position_id, status)
       VALUES ($1, $2, $3, 'business', $4, $5, $6, 'active')`,
      ["d7777777-7777-4777-8777-777777777777", tenantA, employmentId, business, teamId, positionId],
    );
    await client.query(
      `INSERT INTO workforce_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
      [tenantA, userA, workforceStructure, otherBusiness],
    );
    await client.query(
      `INSERT INTO departments (id, tenant_id, name, status, scope_type, scope_id)
       VALUES ($1, $2, 'Site office', 'active', 'business', $3)`,
      [otherDepartmentId, tenantA, otherBusiness],
    );
    await expectFailure(
      client,
      `INSERT INTO assignments (tenant_id, employment_id, scope_type, scope_id, department_id, status)
       VALUES ($1, $2, 'business', $3, $4, 'active')`,
      [tenantA, employmentId, otherBusiness, otherDepartmentId],
      "employment grant for one business used on another",
    );
    await client.query(
      `INSERT INTO workforce_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
      [tenantA, userA, workforceEmployment, otherBusiness],
    );
    await client.query(
      `INSERT INTO workforce_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
      [tenantA, userA, workforceRead, otherBusiness],
    );
    const otherNodeUpdate = await client.query(
      "UPDATE departments SET name = 'Moved kitchen' WHERE id = $1",
      [departmentId],
    );
    assert(otherNodeUpdate.rowCount === 0, "a grant at another business updated this department");
    await client.query(
      `INSERT INTO assignments (id, tenant_id, employment_id, scope_type, scope_id, department_id, status)
       VALUES ($1, $2, $3, 'business', $4, $5, 'active')`,
      ["d8888888-8888-4888-8888-888888888888", tenantA, employmentId, otherBusiness, otherDepartmentId],
    );
    const samePerson = await client.query(
      "SELECT count(*)::int AS count FROM assignments WHERE employment_id = $1",
      [employmentId],
    );
    assert(samePerson.rows[0].count === 2, "one person was not assigned at two nodes");
    await expectFailure(
      client,
      `INSERT INTO cross_module_operations (tenant_id, source_module, target_module, action, scope_type, scope_id)
       VALUES ($1, 'hospitality', 'food_and_beverage', 'read', 'business', $2)`,
      [tenantA, otherBusiness],
      "workforce assignment used as a cross-module grant",
    );
    const employmentAudit = await client.query(
      `SELECT actor_user_account_id, payload
       FROM audit_events WHERE object_id = $1 AND object_type = 'employments'`,
      [employmentId],
    );
    assert(employmentAudit.rows[0].actor_user_account_id === userA, "employment audit actor was not the session");
    assert(
      employmentAudit.rows[0].payload.workforce_member_id === memberId,
      "employment audit did not name the employed person",
    );
    assert(employmentAudit.rows[0].payload.workforce_member_id !== userA, "employment was stored as the login");
    await client.query(
      `INSERT INTO evidence_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
      [tenantA, userA, readPermission, business],
    );
    const readableOriginal = await client.query(
      "SELECT count(*)::int AS count FROM evidence_objects WHERE id = $1",
      [evidenceId],
    );
    assert(readableOriginal.rows[0].count === 1, "evidence.read did not restore the original");
    await client.query("RESET ROLE");
    const accountsAfter = await client.query("SELECT count(*)::int AS count FROM user_accounts");
    assert(accountsAfter.rows[0].count === accountsBefore.rows[0].count, "an employment created a login");
    await client.query(
      "UPDATE tenant_memberships SET status = 'suspended' WHERE tenant_id = $1 AND user_account_id = $2",
      [tenantA, userA],
    );
    await client.query("SET ROLE bomi_app");
    const suspendedWorkforce = await client.query("SELECT count(*)::int AS count FROM departments");
    assert(suspendedWorkforce.rows[0].count === 0, "a suspended member still saw workforce rows");
    const suspendedEvidence = await client.query(
      "SELECT count(*)::int AS count FROM evidence_objects WHERE id = $1",
      [evidenceId],
    );
    assert(suspendedEvidence.rows[0].count === 0, "a suspended member still saw original evidence");
    await client.query("RESET ROLE");
    await client.query(
      "UPDATE tenant_memberships SET status = 'active' WHERE tenant_id = $1 AND user_account_id = $2",
      [tenantA, userA],
    );
    await client.query("SET ROLE bomi_app");
    const restoredEvidence = await client.query(
      "SELECT count(*)::int AS count FROM evidence_objects WHERE id = $1",
      [evidenceId],
    );
    assert(restoredEvidence.rows[0].count === 1, "restoring membership did not restore the original");
    await client.query(
      "UPDATE evidence_permission_grants SET status = 'revoked' WHERE permission_id = $1 AND actor_user_account_id = $2 AND status = 'active'",
      [readPermission, userA],
    );
    log("passed: workforce stays distinct from membership, login, and evidence");

    await expectFailure(
      client,
      `INSERT INTO legal_entities (tenant_id, name, status, owner_user_account_id)
       VALUES ($1, 'Smuggled entity', 'active', $2)`,
      [tenantB, userA],
      "legal entity insert into Tenant B",
    );
    await expectFailure(
      client,
      `INSERT INTO permissions (id, code, name, duty_scope, description)
       VALUES ('11111111-1111-4111-8111-111111111199', 'shared.invented', 'Invented', 'shared', 'Not allowed')`,
      [],
      "insert into the permission catalogue",
    );
    await expectFailure(
      client,
      "UPDATE permissions SET description = 'rewritten' WHERE code = 'shared.record_receipt'",
      [],
      "update of the permission catalogue",
    );
    await expectFailure(
      client,
      "DELETE FROM permission_conflicts WHERE permission_id = '11111111-1111-4111-8111-111111111104'",
      [],
      "delete of a separation-of-duties rule",
    );
    await expectFailure(
      client,
      `INSERT INTO permission_conflicts (permission_id, conflicts_with_permission_id)
       VALUES ('11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111102')`,
      [],
      "insert of a separation-of-duties rule",
    );
    await expectFailure(client, "DELETE FROM businesses WHERE id = $1", [business], "delete of a business");
  });

  await withActor(client, userB, tenantB, async () => {
    const hidden = await client.query("SELECT count(*)::int AS count FROM businesses");
    assert(hidden.rows[0].count === 0, "Tenant B saw Tenant A's business");
    const otherActor = await client.query(
      `SELECT bomi.current_actor_may_cross_module('hospitality', 'food_and_beverage', 'read', 'business', $1::uuid) AS allowed`,
      [business],
    );
    assert(otherActor.rows[0].allowed === false, "Tenant B used Tenant A's grant");
    const foreignEvidence = await client.query("SELECT count(*)::int AS count FROM evidence_objects");
    assert(foreignEvidence.rows[0].count === 0, "Tenant B saw Tenant A's evidence");
    const foreignWorkforce = await client.query(
      "SELECT count(*)::int AS count FROM departments WHERE tenant_id = $1",
      [tenantA],
    );
    assert(foreignWorkforce.rows[0].count === 0, "Tenant B saw Tenant A's departments");
    log("passed: organisation rows and grants stay inside the selected tenant");
  });

  await withActor(client, userOther, tenantA, async () => {
    await expectFailure(
      client,
      `INSERT INTO evidence_objects
         (tenant_id, storage_provider, bucket, object_key, checksum_sha256, scope_type, scope_id)
       VALUES ($1, 'cloudflare_r2', 'bomi-evidence-dev', $2, 'abc123', 'business', $3)`,
      [tenantA, `${tenantA}/originals/member.pdf`, business],
      "evidence capture by a member without the grant",
    );
    const hidden = await client.query(
      "SELECT count(*)::int AS count FROM evidence_objects WHERE object_key = $1",
      [`${tenantA}/originals/receipt.pdf`],
    );
    assert(hidden.rows[0].count === 0, "a member without evidence.read saw another member's original");
    log("passed: an evidence grant does not extend to another member");
  });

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
