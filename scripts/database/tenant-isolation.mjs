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
  "database/migrations/0005_workflow.sql",
  "database/migrations/0006_grant_administration.sql",
  "database/migrations/0007_finance.sql",
  "database/migrations/0008_procurement_inventory_assets.sql",
  "database/migrations/0009_food_and_beverage.sql",
  "database/migrations/0010_reporting_assurance.sql",
  "database/migrations/0011_ai_intelligence.sql",
  "database/policies/001_rls_tenant_isolation.sql",
  "database/policies/002_organisation_rls.sql",
  "database/policies/003_evidence_audit_rls.sql",
  "database/policies/004_workforce_rls.sql",
  "database/policies/005_workflow_rls.sql",
  "database/policies/006_grant_administration_rls.sql",
  "database/policies/007_finance_rls.sql",
  "database/policies/008_procurement_inventory_assets_rls.sql",
  "database/policies/009_food_and_beverage_rls.sql",
  "database/policies/010_reporting_assurance_rls.sql",
  "database/policies/011_ai_intelligence_rls.sql",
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
    const result = await fn();
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

async function refusalText(client, sql, params) {
  await client.query("SAVEPOINT bomi_expect");
  try {
    await client.query(sql, params);
    await client.query("ROLLBACK TO SAVEPOINT bomi_expect");
    throw new Error("Expected failure: task visibility probe");
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Expected failure")) {
      throw error;
    }
    await client.query("ROLLBACK TO SAVEPOINT bomi_expect");
    return error instanceof Error ? error.message : "";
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

async function asGrantAdministrator(client, sqlOrFn, params) {
  await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userOther]);
  try {
    if (typeof sqlOrFn === "function") {
      return await sqlOrFn();
    }
    return await client.query(sqlOrFn, params);
  } finally {
    await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userA]);
  }
}

async function asMigrationRole(client, fn) {
  const actor = await client.query("SELECT current_setting('bomi.user_account_id', true) AS actor");
  const previousActor = actor.rows[0].actor ?? "";
  await client.query("RESET ROLE");
  try {
    return await fn();
  } finally {
    await client.query("SET ROLE bomi_app");
    await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [previousActor]);
    await client.query("SELECT set_config('bomi.journal_post', '', true)");
    await client.query("SELECT set_config('bomi.goods_receipt', '', true)");
    await client.query("SELECT set_config('bomi.stock_move', '', true)");
    await client.query("SELECT set_config('bomi.fb_record', '', true)");
    await client.query("SELECT set_config('bomi.movement_cause_kind', '', true)");
    await client.query("SELECT set_config('bomi.movement_cause_id', '', true)");
    await client.query("SELECT set_config('bomi.reporting_record', '', true)");
    await client.query("SELECT set_config('bomi.ai_record', '', true)");
  }
}

async function designateAdministrator(client, administrator, scopeType, scopeId) {
  const actor = await client.query("SELECT current_setting('bomi.user_account_id', true) AS actor");
  const previousActor = actor.rows[0].actor ?? "";
  await client.query("SELECT set_config('bomi.user_account_id', '', true)");
  await client.query("RESET ROLE");
  try {
    await client.query(
      "SELECT bomi.bootstrap_grant_administrator($1::uuid, $2::uuid, $3, $4::uuid) AS id",
      [tenantA, administrator, scopeType, scopeId],
    );
  } finally {
    await client.query("SET ROLE bomi_app");
    await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [previousActor]);
  }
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
    "enforce_fb_movement_claim",
    "enforce_movement_cause",
    "enforce_requisition_quantity",
    "append_audit_event",
    "department_parent_is_safe",
    "department_scope",
    "effect_workflow_task_change",
    "fb_menu_scope",
    "fb_order_scope",
    "fb_product_scope",
    "enforce_management_report_sources",
    "enforce_fb_production_stock",
    "enforce_fb_settlement_journal",
    "enforce_fb_waste_stock",
    "enforce_posted_journal_balance",
    "enforce_receipt_posts_stock",
    "enforce_stock_on_hand",
    "finance_account_is_in_scope",
    "finance_invoice_scope",
    "is_active_member",
    "position_scope",
    "reject_unauthorised_annotation",
    "record_count_snapshot",
    "open_assurance_investigation",
    "prepare_management_report",
    "record_assurance_finding",
    "record_fb_production",
    "record_fb_waste",
    "record_goods_receipt",
    "record_operational_exception",
    "record_posted_journal",
    "record_stock_movement",
    "reporting_require_source",
    "ai_require_source",
    "enforce_ai_analysis_sources",
    "register_ai_model",
    "register_ai_prompt",
    "record_ai_evaluation",
    "record_ai_analysis",
    "review_ai_output",
    "request_ai_configuration",
    "propose_ai_configuration",
    "review_ai_proposal",
    "record_ai_activation",
    "review_evidence",
    "review_operational_exception",
    "settle_fb_service",
    "supply_reference_scope",
    "team_scope",
    "user_account_for_subject",
    "workflow_task_state",
  ]);
  const securityInvoker = new Set([
    "assign_movement_cause",
    "bootstrap_grant_administrator",
    "current_actor_holds_catalogue_permission",
    "current_actor_holds_grant_administration",
    "enforce_grant_administration",
    "grant_write_allowed",
    "current_actor_holds_workforce_permission",
    "current_actor_holds_fb_permission",
    "current_actor_holds_finance_permission",
    "current_actor_holds_reporting_permission",
    "current_actor_holds_ai_permission",
    "enforce_ai_write",
    "reject_invalid_ai_permission",
    "current_actor_holds_supply_permission",
    "current_actor_holds_workflow_permission",
    "current_actor_may_cross_module",
    "current_tenant_id",
    "current_user_account_id",
    "enforce_fb_write",
    "enforce_reporting_write",
    "enforce_finance_write",
    "enforce_supply_write",
    "enforce_workforce_write",
    "enforce_workflow_write",
    "module_is_active",
    "organisation_scope_exists",
    "protect_evidence_original",
    "record_organisation_change",
    "reject_conflicting_duty",
    "reject_direct_audit_insert",
    "reject_inactive_owner",
    "reject_invalid_fb_permission",
    "reject_invalid_reporting_permission",
    "reject_invalid_finance_permission",
    "reject_invalid_supply_permission",
    "reject_invalid_workforce_permission",
    "reject_invalid_workflow_permission",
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
    "access_permission_grants",
    "ai_analyses",
    "ai_analysis_sources",
    "ai_configuration_proposals",
    "ai_configuration_requests",
    "ai_evaluations",
    "ai_model_versions",
    "ai_output_reviews",
    "ai_permission_grants",
    "ai_prompt_versions",
    "ai_proposal_activations",
    "ai_proposal_reviews",
    "asset_permission_grants",
    "assets",
    "assignments",
    "assurance_findings",
    "assurance_investigations",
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
    "evidence_reviews",
    "exception_reviews",
    "fb_dispatches",
    "fb_menu_products",
    "fb_menus",
    "fb_permission_grants",
    "fb_production_batches",
    "fb_production_consumptions",
    "fb_products",
    "fb_recipe_lines",
    "fb_returns",
    "fb_service_lines",
    "fb_service_orders",
    "fb_service_settlements",
    "fb_waste_records",
    "finance_budgets",
    "finance_commitments",
    "finance_invoices",
    "finance_journal_lines",
    "finance_journals",
    "finance_ledger_accounts",
    "finance_payments",
    "finance_permission_grants",
    "industry_module_activations",
    "inventory_counts",
    "inventory_items",
    "inventory_locations",
    "inventory_movements",
    "inventory_permission_grants",
    "legal_entities",
    "locations",
    "management_report_sources",
    "management_reports",
    "module_access_grants",
    "operational_exceptions",
    "organisational_memberships",
    "organisations",
    "permission_conflicts",
    "permissions",
    "positions",
    "procurement_invoice_matches",
    "procurement_orders",
    "procurement_permission_grants",
    "procurement_receipts",
    "procurement_requisitions",
    "procurement_suppliers",
    "reporting_permission_grants",
    "role_permissions",
    "roles",
    "teams",
    "tenant_memberships",
    "tenants",
    "user_accounts",
    "workflow_decisions",
    "workflow_delegations",
    "workflow_escalations",
    "workflow_permission_grants",
    "workflow_tasks",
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
    await designateAdministrator(client, userOther, "business", business);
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

    await asGrantAdministrator(client,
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

    const manageGrants = "11111111-1111-4111-8111-111111111121";
    await expectFailure(
      client,
      "SELECT bomi.bootstrap_grant_administrator($1::uuid, $2::uuid, 'business', $3::uuid)",
      [tenantA, userA, business],
      "ordinary member reproduced bootstrap",
    );
    await expectFailure(
      client,
      `INSERT INTO module_access_grants
         (tenant_id, actor_user_account_id, source_module, target_module, action, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, 'hospitality', 'construction', 'read', 'business', $3, 'active', $2)`,
      [tenantA, userA, business],
      "membership inserted a module grant",
    );
    await expectFailure(
      client,
      "UPDATE module_access_grants SET status = 'revoked' WHERE actor_user_account_id = $1",
      [userA],
      "membership revoked a module grant",
    );
    const moduleGrant = await client.query(
      "SELECT count(*)::int AS count FROM module_access_grants WHERE actor_user_account_id = $1 AND status = 'active'",
      [userA],
    );
    assert(moduleGrant.rows[0].count === 1, "membership revoked the module grant");
    await asGrantAdministrator(client, async () => {
      await expectFailure(
        client,
        `INSERT INTO access_permission_grants
           (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
        [tenantA, userOther, manageGrants, business],
        "administrator granted themselves access.manage_grants",
      );
      await expectFailure(
        client,
        `INSERT INTO evidence_permission_grants
           (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, '11111111-1111-4111-8111-111111111110', 'business', $3, 'active', $2)`,
        [tenantA, userOther, business],
        "administrator granted themselves evidence read",
      );
      await expectFailure(
        client,
        `INSERT INTO evidence_permission_grants
           (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, '11111111-1111-4111-8111-111111111110', 'location', $3, 'active', $2)`,
        [tenantA, userA, location],
        "business administrator used a child location",
      );
      await expectFailure(
        client,
        `INSERT INTO evidence_permission_grants
           (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, '11111111-1111-4111-8111-111111111110', 'business', $3, 'active', $2)`,
        [tenantA, userA, otherBusiness],
        "business administrator used another business",
      );
      await expectFailure(
        client,
        `INSERT INTO evidence_permission_grants
           (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, '11111111-1111-4111-8111-111111111110', 'branch', $3, 'active', $2)`,
        [tenantA, userA, branch],
        "business administrator used a sibling branch",
      );
      await expectFailure(
        client,
        `INSERT INTO evidence_permission_grants
           (tenant_id, actor_user_account_id, permission_id, scope_type, status, owner_user_account_id)
         VALUES ($1, $2, '11111111-1111-4111-8111-111111111112', 'tenant', 'active', $2)`,
        [tenantA, userA],
        "business grant inferred tenant root",
      );
      await expectFailure(
        client,
        `INSERT INTO roles (tenant_id, code, name, status, owner_user_account_id)
         VALUES ($1, 'unauthorised', 'Unauthorised', 'active', $2)`,
        [tenantA, userA],
        "business grant created a role",
      );
    });
    const administered = "e7777777-7777-4777-8777-777777777777";
    await asGrantAdministrator(client,
      `INSERT INTO evidence_permission_grants
         (id, tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, '11111111-1111-4111-8111-111111111111', 'business', $4, 'active', $5)`,
      [administered, tenantA, userA, business, userOther],
    );
    await asGrantAdministrator(client,
      "UPDATE evidence_permission_grants SET status = 'revoked' WHERE id = $1",
      [administered],
    );
    const revokedGrant = await client.query(
      "SELECT status FROM evidence_permission_grants WHERE id = $1",
      [administered],
    );
    assert(revokedGrant.rows[0].status === "revoked", "the administrator did not revoke the grant");
    await expectFailure(
      client,
      `INSERT INTO evidence_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, '11111111-1111-4111-8111-111111111111', 'business', $3, 'active', $2)`,
      [tenantA, userA, business],
      "membership replaced a revoked grant",
    );
    await asGrantAdministrator(client,
      `INSERT INTO evidence_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, '11111111-1111-4111-8111-111111111111', 'business', $3, 'active', $4)`,
      [tenantA, userA, business, userOther],
    );
    await asGrantAdministrator(client,
      "UPDATE evidence_permission_grants SET status = 'revoked' WHERE actor_user_account_id = $1 AND permission_id = '11111111-1111-4111-8111-111111111111' AND status = 'active'",
      [userA],
    );
    await designateAdministrator(client, userOther, "tenant", null);
    await designateAdministrator(client, userOther, "business", otherBusiness);
    await designateAdministrator(client, userOther, "location", location);
    const bootstrapAudit = await client.query(
      `SELECT count(*)::int AS count
       FROM access_permission_grants
       WHERE actor_user_account_id = $1 AND scope_type = 'tenant' AND provisioned_by IS NOT NULL AND status = 'active'`,
      [userOther],
    );
    assert(bootstrapAudit.rows[0].count === 1, "bootstrap did not record the provisioning role");

    await asGrantAdministrator(client,
      `INSERT INTO roles (id, tenant_id, code, name, status, owner_user_account_id)
       VALUES ($1, $2, 'manager', 'Manager', 'active', $3)`,
      [roleId, tenantA, userA],
    );
    await asGrantAdministrator(client,
      `INSERT INTO authority_limits
         (tenant_id, role_id, scope_type, scope_id, permission_id, limit_amount, currency_code, status, owner_user_account_id)
       VALUES ($1, $2, 'business', $3, '11111111-1111-4111-8111-111111111105', 1000, 'NGN', 'active', $4)`,
      [tenantA, roleId, business, userA],
    );
    await asGrantAdministrator(client, async () => {
      await expectFailure(
        client,
        `INSERT INTO role_permissions (tenant_id, role_id, permission_id, status, owner_user_account_id)
         VALUES ($1, $2, $3, 'active', $4)`,
        [tenantA, roleId, manageGrants, userA],
        "role stored administrative authority",
      );
      await expectFailure(
        client,
        `INSERT INTO authority_limits
           (tenant_id, role_id, scope_type, scope_id, permission_id, limit_amount, currency_code, status, owner_user_account_id)
         VALUES ($1, $2, 'business', $3, $4, 1, 'NGN', 'active', $5)`,
        [tenantA, roleId, business, manageGrants, userA],
        "authority limit stored administrative authority",
      );
    });
    const ownedByOther = "c7777777-7777-4777-8777-777777777777";
    await client.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id)
       VALUES ($1, $2, 'Entity owned by the other member', 'active', $3)`,
      [ownedByOther, tenantA, userOther],
    );
    await asGrantAdministrator(client,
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
    const revocationAudit = await client.query(
      `SELECT actor_user_account_id, payload
       FROM audit_events
       WHERE object_id = $1 AND object_type = 'evidence_permission_grants' AND action = 'update'`,
      [administered],
    );
    assert(revocationAudit.rows.length === 1, "revocation was not audited");
    assert(revocationAudit.rows[0].actor_user_account_id === userOther, "revocation audit actor was not the administrator");
    assert(revocationAudit.rows[0].payload.status === "revoked", "revocation audit did not record the revoked status");

    const limit = await client.query("SELECT enforcement FROM authority_limits");
    assert(limit.rows.every((row) => row.enforcement === "not_enforced"), "an authority limit claimed enforcement");
    await asGrantAdministrator(client, async () => {
      await expectFailure(
        client,
        "UPDATE authority_limits SET enforcement = 'enforced'",
        [],
        "mark an authority limit as enforced",
      );
    });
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
    await asGrantAdministrator(client, async () => {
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
    });
    await client.query("RESET ROLE");
    await client.query(
      `INSERT INTO evidence_objects
         (tenant_id, storage_provider, bucket, object_key, checksum_sha256, scope_type, scope_id, created_by)
       VALUES ($1, 'cloudflare_r2', 'bomi-evidence-dev', $2, 'other', 'business', $3, $4)`,
      [tenantA, otherOriginalKey, business, userOther],
    );
    await client.query("SET ROLE bomi_app");
    await asGrantAdministrator(client,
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
    await asGrantAdministrator(client,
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
    await asGrantAdministrator(client,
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
    await asGrantAdministrator(client,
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
    await asGrantAdministrator(client,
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
    await asGrantAdministrator(client,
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
    await asGrantAdministrator(client, async () => {
      await expectFailure(
        client,
        "UPDATE evidence_permission_grants SET actor_user_account_id = $1 WHERE permission_id = $2",
        [userOther, readPermission],
        "rewrite of an evidence grant actor",
      );
    });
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
    await asGrantAdministrator(client,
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
    await asGrantAdministrator(client,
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
    await asGrantAdministrator(client,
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
    await asGrantAdministrator(client,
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
    await asGrantAdministrator(client,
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
    await asGrantAdministrator(client,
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
    await asGrantAdministrator(client,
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
    await asGrantAdministrator(client,
      `INSERT INTO workforce_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
      [tenantA, userA, workforceEmployment, otherBusiness],
    );
    await asGrantAdministrator(client,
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
    await asGrantAdministrator(client,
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
    await asGrantAdministrator(client,
      "UPDATE evidence_permission_grants SET status = 'revoked' WHERE permission_id = $1 AND actor_user_account_id = $2 AND status = 'active'",
      [readPermission, userA],
    );
    log("passed: workforce stays distinct from membership, login, and evidence");

    const workflowRead = "11111111-1111-4111-8111-111111111116";
    const workflowSubmit = "11111111-1111-4111-8111-111111111117";
    const workflowDecide = "11111111-1111-4111-8111-111111111118";
    const workflowEscalate = "11111111-1111-4111-8111-111111111119";
    const workflowDelegate = "11111111-1111-4111-8111-111111111120";
    const receiptPermission = "11111111-1111-4111-8111-111111111104";
    const paymentPermission = "11111111-1111-4111-8111-111111111105";
    const taskId = "e1111111-1111-4111-8111-111111111111";
    const dutyRoleId = "e5555555-5555-4555-8555-555555555555";
    await expectFailure(
      client,
      `INSERT INTO workflow_tasks (id, tenant_id, title, status, scope_type, scope_id)
       VALUES ($1, $2, 'Count the delivery', 'approved', 'business', $3)`,
      [taskId, tenantA, business],
      "task without a submit grant",
    );
    await asGrantAdministrator(client,
      `INSERT INTO workflow_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
      [tenantA, userA, workflowSubmit, business],
    );
    await client.query(
      `INSERT INTO workflow_tasks (id, tenant_id, title, status, scope_type, scope_id)
       VALUES ($1, $2, 'Count the delivery', 'approved', 'business', $3)`,
      [taskId, tenantA, business],
    );
    const hiddenTask = await client.query(
      "SELECT count(*)::int AS count FROM workflow_tasks WHERE id = $1",
      [taskId],
    );
    assert(hiddenTask.rows[0].count === 0, "submitting a task granted workflow read");
    const submitted = await client.query(
      `SELECT payload FROM audit_events WHERE object_id = $1 AND object_type = 'workflow_tasks' AND action = 'insert'`,
      [taskId],
    );
    assert(submitted.rows[0].payload.status === "submitted", "a submitted task was stored as decided");
    assert(submitted.rows[0].payload.submitted_by === userA, "the task submitter was not the session");
    await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userOther]);
    const knownTaskRefusal = await refusalText(
      client,
      `INSERT INTO workflow_decisions (tenant_id, task_id, decision, scope_type, scope_id)
       VALUES ($1, $2, 'approved', 'business', $3)`,
      [tenantA, taskId, business],
    );
    const unknownTaskRefusal = await refusalText(
      client,
      `INSERT INTO workflow_decisions (tenant_id, task_id, decision, scope_type, scope_id)
       VALUES ($1, 'e9999999-9999-4999-8999-999999999999', 'approved', 'business', $2)`,
      [tenantA, business],
    );
    assert(knownTaskRefusal === unknownTaskRefusal, "an unrelated member could tell a task exists");
    assert(
      knownTaskRefusal.includes("workflow access is not granted"),
      "an unrelated member reached the task state",
    );
    await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userA]);
    await asGrantAdministrator(client,
      `INSERT INTO workflow_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES
         ($1, $2, $3, 'business', $4, 'active', $2),
         ($1, $2, $5, 'business', $4, 'active', $2),
         ($1, $2, $6, 'business', $4, 'active', $2),
         ($1, $2, $7, 'business', $4, 'active', $2)`,
      [tenantA, userA, workflowRead, business, workflowDecide, workflowEscalate, workflowDelegate],
    );
    const visibleTask = await client.query("SELECT title, status FROM workflow_tasks WHERE id = $1", [taskId]);
    assert(visibleTask.rows[0].title === "Count the delivery", "workflow.read did not reveal the task");
    assert(visibleTask.rows[0].status === "submitted", "the visible task was already decided");
    await expectFailure(
      client,
      "SELECT status, submitted_by FROM bomi.workflow_task_state($1, $2)",
      [tenantA, taskId],
      "direct read of a workflow task",
    );
    await expectFailure(
      client,
      "SELECT bomi.effect_workflow_task_change($1, $2, 'approved', NULL, false)",
      [tenantA, taskId],
      "direct change of a workflow task",
    );
    await expectFailure(
      client,
      `INSERT INTO workflow_decisions (tenant_id, task_id, decision, scope_type, scope_id)
       VALUES ($1, $2, 'approved', 'business', $3)`,
      [tenantA, taskId, business],
      "submitter decided their own task",
    );
    await expectFailure(
      client,
      `INSERT INTO workflow_escalations (tenant_id, task_id, assignee_user_account_id, scope_type, scope_id)
       VALUES ($1, $2, $3, 'business', $4)`,
      [tenantA, taskId, userOther, location],
      "business escalation used at a location",
    );
    await client.query(
      `INSERT INTO workflow_escalations (id, tenant_id, task_id, assignee_user_account_id, scope_type, scope_id)
       VALUES ($1, $2, $3, $4, 'business', $5)`,
      ["e3333333-3333-4333-8333-333333333333", tenantA, taskId, userOther, business],
    );
    const escalated = await client.query(
      "SELECT status, assignee_user_account_id FROM workflow_tasks WHERE id = $1",
      [taskId],
    );
    assert(escalated.rows[0].status === "submitted", "escalation decided the task");
    assert(escalated.rows[0].assignee_user_account_id === userOther, "escalation did not name the next actor");
    await client.query(
      `INSERT INTO workflow_delegations
         (id, tenant_id, delegate_user_account_id, principal_user_account_id, permission_id, scope_type, scope_id, status)
       VALUES ($1, $2, $3, $4, $5, 'business', $6, 'active')`,
      ["e4444444-4444-4444-8444-444444444444", tenantA, userOther, userA, receiptPermission, business],
    );
    const afterDelegation = await client.query("SELECT status FROM workflow_tasks WHERE id = $1", [taskId]);
    assert(afterDelegation.rows[0].status === "submitted", "delegation decided the task");
    const copiedGrant = await client.query(
      `SELECT
         (SELECT count(*)::int FROM workflow_permission_grants WHERE actor_user_account_id = $1 AND permission_id = $2)
         + (SELECT count(*)::int FROM evidence_permission_grants WHERE actor_user_account_id = $1 AND permission_id = $2)
         + (SELECT count(*)::int FROM workforce_permission_grants WHERE actor_user_account_id = $1 AND permission_id = $2)
         AS count`,
      [userOther, receiptPermission],
    );
    assert(copiedGrant.rows[0].count === 0, "delegation copied a duty into a grant");
    await expectFailure(
      client,
      `INSERT INTO workflow_delegations
         (tenant_id, delegate_user_account_id, principal_user_account_id, permission_id, scope_type, scope_id, status)
       VALUES ($1, $2, $3, $4, 'business', $5, 'active')`,
      [tenantA, userOther, userA, paymentPermission, business],
      "delegation of a conflicting duty",
    );
    await asGrantAdministrator(client,
      `INSERT INTO roles (id, tenant_id, code, name, status, owner_user_account_id)
       VALUES ($1, $2, 'counter', 'Counter', 'active', $3)`,
      [dutyRoleId, tenantA, userA],
    );
    await asGrantAdministrator(client,
      `INSERT INTO role_permissions (tenant_id, role_id, permission_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'active', $4)`,
      [tenantA, dutyRoleId, receiptPermission, userA],
    );
    await asGrantAdministrator(client, async () => {
      await expectFailure(
        client,
        `INSERT INTO role_permissions (tenant_id, role_id, permission_id, status, owner_user_account_id)
         VALUES ($1, $2, $3, 'active', $4)`,
        [tenantA, dutyRoleId, paymentPermission, userA],
        "one role held both conflicting duties",
      );
    });
    await asGrantAdministrator(client,
      `INSERT INTO access_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES
         ($1, $2, $3, 'business', $4, 'active', $5),
         ($1, $2, $3, 'business', $6, 'active', $5)`,
      [tenantA, userA, manageGrants, business, userOther, otherBusiness],
    );
    await client.query(
      `INSERT INTO workflow_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $5)`,
      [tenantA, userOther, workflowDecide, otherBusiness, userA],
    );
    await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userOther]);
    await expectFailure(
      client,
      `INSERT INTO workflow_decisions (tenant_id, task_id, decision, scope_type, scope_id)
       VALUES ($1, $2, 'approved', 'business', $3)`,
      [tenantA, taskId, business],
      "decision grant at another business",
    );
    await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userA]);
    await client.query(
      `INSERT INTO workflow_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $5)`,
      [tenantA, userOther, workflowDecide, business, userA],
    );
    await client.query(
      `INSERT INTO workflow_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $5)`,
      [tenantA, userOther, workflowRead, otherBusiness, userA],
    );
    await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userOther]);
    await client.query(
      `INSERT INTO workflow_decisions (id, tenant_id, task_id, decision, scope_type, scope_id)
       VALUES ($1, $2, $3, 'approved', 'business', $4)`,
      ["e2222222-2222-4222-8222-222222222222", tenantA, taskId, business],
    );
    const hiddenFromDecider = await client.query(
      "SELECT count(*)::int AS count FROM workflow_tasks WHERE id = $1",
      [taskId],
    );
    assert(hiddenFromDecider.rows[0].count === 0, "approval without workflow.read revealed the task");
    const closedTaskRefusal = await refusalText(
      client,
      `INSERT INTO workflow_decisions (tenant_id, task_id, decision, scope_type, scope_id)
       VALUES ($1, $2, 'rejected', 'business', $3)`,
      [tenantA, taskId, business],
    );
    const missingTaskRefusal = await refusalText(
      client,
      `INSERT INTO workflow_decisions (tenant_id, task_id, decision, scope_type, scope_id)
       VALUES ($1, 'e9999999-9999-4999-8999-999999999999', 'rejected', 'business', $2)`,
      [tenantA, business],
    );
    assert(closedTaskRefusal === missingTaskRefusal, "approval without workflow.read distinguished a task");
    assert(
      closedTaskRefusal.includes("workflow access is not granted"),
      "approval without workflow.read disclosed task state",
    );
    await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userA]);
    const decided = await client.query("SELECT status FROM workflow_tasks WHERE id = $1", [taskId]);
    assert(decided.rows[0].status === "approved", "a different actor did not decide the task");
    const decisionAudit = await client.query(
      `SELECT actor_user_account_id FROM audit_events
       WHERE object_id = $1 AND object_type = 'workflow_decisions'`,
      ["e2222222-2222-4222-8222-222222222222"],
    );
    assert(decisionAudit.rows[0].actor_user_account_id === userOther, "the decision actor was not the session");
    const limitsStillOpen = await client.query("SELECT enforcement FROM authority_limits");
    assert(limitsStillOpen.rows.every((row) => row.enforcement === "not_enforced"), "workflow enforcement changed an authority limit");
    log("passed: a decision is explicit and escalation does not decide the task");

    const cashAccount = "f1111111-1111-4111-8111-111111111111";
    const expenseAccount = "f2222222-2222-4222-8222-222222222222";
    const invoiceId = "f3333333-3333-4333-8333-333333333333";
    const paymentId = "f4444444-4444-4444-8444-444444444444";
    const budgetId = "f5555555-5555-4555-8555-555555555555";
    const commitmentId = "f6666666-6666-4666-8666-666666666666";
    const financePermissions = [
      "11111111-1111-4111-8111-111111111122",
      "11111111-1111-4111-8111-111111111123",
      "11111111-1111-4111-8111-111111111124",
      "11111111-1111-4111-8111-111111111125",
      "11111111-1111-4111-8111-111111111126",
      "11111111-1111-4111-8111-111111111127",
      "11111111-1111-4111-8111-111111111128",
    ];
    const balancedLines = JSON.stringify([
      { account_id: cashAccount, debit: "100.0000", credit: "0.0000" },
      { account_id: expenseAccount, debit: "0.0000", credit: "100.0000" },
    ]);
    await expectFailure(
      client,
      "SELECT bomi.record_posted_journal('business', $1::uuid, 'NGN', $2::jsonb)",
      [business, balancedLines],
      "posting a journal without finance.post",
    );
    await expectFailure(
      client,
      `INSERT INTO finance_ledger_accounts
         (id, tenant_id, code, name, account_type, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, '1000', 'Cash', 'asset', 'business', $3, 'active', $4)`,
      [cashAccount, tenantA, business, userA],
      "opening a ledger account without finance.manage_accounts",
    );
    await asGrantAdministrator(client, async () => {
      for (const permissionId of financePermissions) {
        await client.query(
          `INSERT INTO finance_permission_grants
             (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
           VALUES ($1, $2, $3, 'business', $4, 'active', $5)`,
          [tenantA, userA, permissionId, business, userOther],
        );
      }
    });
    await expectFailure(
      client,
      `INSERT INTO finance_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, '11111111-1111-4111-8111-111111111124', 'business', $3, 'active', $2)`,
      [tenantA, userA, business],
      "a finance actor granted themselves",
    );
    await client.query(
      `INSERT INTO finance_ledger_accounts
         (id, tenant_id, code, name, account_type, scope_type, scope_id, status)
       VALUES
         ($1, $2, '1000', 'Cash', 'asset', 'business', $3, 'active'),
         ($4, $2, '5000', 'Kitchen expense', 'expense', 'business', $3, 'active')`,
      [cashAccount, tenantA, business, expenseAccount],
    );
    const unbalanced = await refusalText(
      client,
      "SELECT bomi.record_posted_journal('business', $1::uuid, 'NGN', $2::jsonb)",
      [
        business,
        JSON.stringify([
          { account_id: cashAccount, debit: "100.0000", credit: "0.0000" },
          { account_id: expenseAccount, debit: "0.0000", credit: "40.0000" },
        ]),
      ],
    );
    assert(unbalanced.includes("a journal must balance"), "an unbalanced journal was accepted");
    const posted = await client.query(
      "SELECT bomi.record_posted_journal('business', $1::uuid, 'NGN', $2::jsonb) AS journal_id",
      [business, balancedLines],
    );
    const journalId = posted.rows[0].journal_id;
    const sides = await client.query(
      `SELECT COALESCE(sum(debit_amount), 0) AS debits, COALESCE(sum(credit_amount), 0) AS credits
       FROM finance_journal_lines WHERE journal_id = $1`,
      [journalId],
    );
    assert(Number(sides.rows[0].debits) === 100, "the posted debit was not the actual");
    assert(Number(sides.rows[0].credits) === 100, "the posted credit was not the actual");
    const journalsBeforeClaim = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    const paymentsBeforeClaim = await client.query("SELECT count(*)::int AS count FROM finance_payments");
    await client.query(
      `INSERT INTO finance_invoices
         (id, tenant_id, amount, currency_code, description, scope_type, scope_id)
       VALUES ($1, $2, 80, 'NGN', 'Kitchen supplies', 'business', $3)`,
      [invoiceId, tenantA, business],
    );
    const journalsAfterInvoice = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    const paymentsAfterInvoice = await client.query("SELECT count(*)::int AS count FROM finance_payments");
    assert(journalsAfterInvoice.rows[0].count === journalsBeforeClaim.rows[0].count, "an invoice posted an actual");
    assert(paymentsAfterInvoice.rows[0].count === paymentsBeforeClaim.rows[0].count, "an invoice created a payment");
    await client.query(
      `INSERT INTO finance_payments
         (id, tenant_id, amount, currency_code, description, invoice_id, scope_type, scope_id)
       VALUES ($1, $2, 80, 'NGN', 'Paid the supplier', $3, 'business', $4)`,
      [paymentId, tenantA, invoiceId, business],
    );
    const invoiceAfterPayment = await client.query("SELECT amount FROM finance_invoices WHERE id = $1", [invoiceId]);
    const journalsAfterPayment = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    assert(Number(invoiceAfterPayment.rows[0].amount) === 80, "a payment changed the invoice");
    assert(journalsAfterPayment.rows[0].count === journalsBeforeClaim.rows[0].count, "a payment posted an actual");
    await client.query(
      `INSERT INTO finance_budgets
         (id, tenant_id, account_id, amount, currency_code, period_start, period_end, scope_type, scope_id)
       VALUES ($1, $2, $3, 10, 'NGN', DATE '2026-11-01', DATE '2026-11-30', 'business', $4)`,
      [budgetId, tenantA, expenseAccount, business],
    );
    const commitmentsAfterBudget = await client.query("SELECT count(*)::int AS count FROM finance_commitments");
    const journalsAfterBudget = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    assert(commitmentsAfterBudget.rows[0].count === 0, "a budget created a commitment");
    assert(journalsAfterBudget.rows[0].count === journalsBeforeClaim.rows[0].count, "a budget posted an actual");
    await client.query(
      `INSERT INTO finance_commitments
         (id, tenant_id, account_id, amount, currency_code, description, scope_type, scope_id)
       VALUES ($1, $2, $3, 5, 'NGN', 'Reserved supplies', 'business', $4)`,
      [commitmentId, tenantA, expenseAccount, business],
    );
    const budgetAfterCommitment = await client.query("SELECT amount FROM finance_budgets WHERE id = $1", [budgetId]);
    const journalsAfterCommitment = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    assert(Number(budgetAfterCommitment.rows[0].amount) === 10, "a commitment changed the budget");
    assert(journalsAfterCommitment.rows[0].count === journalsBeforeClaim.rows[0].count, "a commitment posted an actual");
    await client.query(
      "SELECT bomi.record_posted_journal('business', $1::uuid, 'NGN', $2::jsonb)",
      [business, balancedLines],
    );
    const budgetAfterActual = await client.query("SELECT amount FROM finance_budgets WHERE id = $1", [budgetId]);
    const actual = await client.query(
      `SELECT COALESCE(sum(line.debit_amount), 0) AS debits
       FROM finance_journal_lines AS line
       JOIN finance_journals AS journal ON journal.id = line.journal_id AND journal.status = 'posted'`,
    );
    assert(Number(budgetAfterActual.rows[0].amount) === 10, "an actual rewrote the budget");
    assert(Number(actual.rows[0].debits) === 200, "posted lines were not the actual");
    await expectFailure(
      client,
      "SELECT bomi.record_posted_journal('business', $1::uuid, 'NGN', $2::jsonb)",
      [otherBusiness, balancedLines],
      "finance.post at another business",
    );
    await expectFailure(
      client,
      "UPDATE finance_journals SET currency_code = 'USD' WHERE id = $1",
      [journalId],
      "changing a posted journal",
    );
    await expectFailure(
      client,
      "SELECT scope_type FROM bomi.finance_invoice_scope($1)",
      [invoiceId],
      "direct read of an invoice scope",
    );
    const journalAudit = await client.query(
      `SELECT actor_user_account_id FROM audit_events
       WHERE object_id = $1 AND object_type = 'finance_journals'`,
      [journalId],
    );
    assert(journalAudit.rows[0].actor_user_account_id === userA, "the journal actor was not the session");
    await expectFailure(
      client,
      `INSERT INTO finance_journals
         (id, tenant_id, status, currency_code, scope_type, scope_id, owner_user_account_id)
       VALUES ('f7777777-7777-4777-8777-777777777777', $1, 'posted', 'NGN', 'business', $2, $3)`,
      [tenantA, business, userA],
      "request role posted a journal directly",
    );
    await client.query("SELECT set_config('bomi.journal_post', 'open', true)");
    await expectFailure(
      client,
      `INSERT INTO finance_journals
         (id, tenant_id, status, currency_code, scope_type, scope_id, owner_user_account_id)
       VALUES ('f7777777-7777-4777-8777-777777777777', $1, 'posted', 'NGN', 'business', $2, $3)`,
      [tenantA, business, userA],
      "request role used the posting flag",
    );
    await client.query("SELECT set_config('bomi.journal_post', '', true)");
    await asMigrationRole(client, async () => {
      await expectFailure(
        client,
        `INSERT INTO finance_journals
           (id, tenant_id, status, currency_code, scope_type, scope_id, owner_user_account_id)
         VALUES ('f7777777-7777-4777-8777-777777777777', $1, 'posted', 'NGN', 'business', $2, $3)`,
        [tenantA, business, userA],
        "migration role posted a journal directly",
      );
      await expectFailure(
        client,
        "UPDATE finance_journals SET currency_code = 'USD' WHERE id = $1",
        [journalId],
        "migration role changed a posted journal",
      );
      await expectFailure(
        client,
        "DELETE FROM finance_journals WHERE id = $1",
        [journalId],
        "migration role deleted a posted journal",
      );
      await expectFailure(
        client,
        "DELETE FROM finance_journal_lines WHERE journal_id = $1",
        [journalId],
        "migration role deleted a posted journal line",
      );
      await expectFailure(
        client,
        `INSERT INTO finance_invoices
           (tenant_id, amount, currency_code, description, scope_type, scope_id, owner_user_account_id)
         VALUES ($1, 10, 'NGN', 'Migration invoice', 'business', $2, $3)`,
        [tenantA, business, userA],
        "migration role recorded an invoice",
      );
      await client.query("SAVEPOINT bomi_expect");
      try {
        await client.query("SELECT set_config('bomi.journal_post', 'open', true)");
        await client.query(
          `INSERT INTO finance_journals
             (id, tenant_id, status, currency_code, scope_type, scope_id, posting_transaction, owner_user_account_id)
           VALUES ('f7777777-7777-4777-8777-777777777777', $1, 'posted', 'NGN', 'business', $2, txid_current(), $3)`,
          [tenantA, business, userA],
        );
        await client.query(
          "SELECT set_config('bomi.journal_post', 'f7777777-7777-4777-8777-777777777777', true)",
        );
        await client.query(
          `INSERT INTO finance_journal_lines
             (tenant_id, journal_id, account_id, debit_amount, credit_amount, scope_type, scope_id, owner_user_account_id)
           VALUES
             ($1, 'f7777777-7777-4777-8777-777777777777', $2, 100, 0, 'business', $3, $4),
             ($1, 'f7777777-7777-4777-8777-777777777777', $5, 0, 40, 'business', $3, $4)`,
          [tenantA, cashAccount, business, userA, expenseAccount],
        );
        await client.query("SET CONSTRAINTS finance_journals_must_balance IMMEDIATE");
        await client.query("ROLLBACK TO SAVEPOINT bomi_expect");
        throw new Error("Expected failure: migration role posted an unbalanced journal");
      } catch (error) {
        if (error instanceof Error && error.message.startsWith("Expected failure")) {
          throw error;
        }
        await client.query("ROLLBACK TO SAVEPOINT bomi_expect");
        const message = error instanceof Error ? error.message : "";
        assert(
          message.includes("a journal must balance"),
          `migration role unbalanced journal was ${message}`,
        );
        log("blocked: migration role posted an unbalanced journal (23514)");
      }
    });
    const limitsAfterFinance = await client.query("SELECT enforcement FROM authority_limits");
    assert(
      limitsAfterFinance.rows.every((row) => row.enforcement === "not_enforced"),
      "finance enforcement changed an authority limit",
    );
    log("passed: an invoice is not a payment and a budget is not an actual");

    const supplierId = "a1111111-1111-4111-8111-111111111111";
    const itemId = "a2222222-2222-4222-8222-222222222222";
    const storeId = "a3333333-3333-4333-8333-333333333333";
    const secondStoreId = "a4444444-4444-4444-8444-444444444444";
    const requisitionId = "a5555555-5555-4555-8555-555555555555";
    const orderId = "a6666666-6666-4666-8666-666666666666";
    const countId = "a7777777-7777-4777-8777-777777777777";
    const matchId = "a8888888-8888-4888-8888-888888888888";
    const assetId = "a9999999-9999-4999-8999-999999999999";
    const supplyPermissions = [
      ["procurement_permission_grants", "11111111-1111-4111-8111-111111111129"],
      ["procurement_permission_grants", "11111111-1111-4111-8111-111111111130"],
      ["procurement_permission_grants", "11111111-1111-4111-8111-111111111131"],
      ["procurement_permission_grants", "11111111-1111-4111-8111-111111111132"],
      ["procurement_permission_grants", "11111111-1111-4111-8111-111111111133"],
      ["procurement_permission_grants", "11111111-1111-4111-8111-111111111134"],
      ["inventory_permission_grants", "11111111-1111-4111-8111-111111111135"],
      ["inventory_permission_grants", "11111111-1111-4111-8111-111111111136"],
      ["inventory_permission_grants", "11111111-1111-4111-8111-111111111137"],
      ["inventory_permission_grants", "11111111-1111-4111-8111-111111111138"],
      ["inventory_permission_grants", "11111111-1111-4111-8111-111111111139"],
      ["asset_permission_grants", "11111111-1111-4111-8111-111111111140"],
      ["asset_permission_grants", "11111111-1111-4111-8111-111111111141"],
    ];
    await expectFailure(
      client,
      `INSERT INTO procurement_suppliers (id, tenant_id, name, scope_type, scope_id, owner_user_account_id)
       VALUES ($1, $2, 'North Mill', 'business', $3, $4)`,
      [supplierId, tenantA, business, userA],
      "recording a supplier without procurement.manage_suppliers",
    );
    await asGrantAdministrator(client, async () => {
      for (const [tableName, permissionId] of supplyPermissions) {
        await client.query(
          `INSERT INTO ${tableName}
             (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
           VALUES ($1, $2, $3, 'business', $4, 'active', $5)`,
          [tenantA, userA, permissionId, business, userOther],
        );
      }
    });
    await expectFailure(
      client,
      `INSERT INTO procurement_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, '11111111-1111-4111-8111-111111111133', 'business', $3, 'active', $2)`,
      [tenantA, userA, business],
      "a procurement actor granted themselves",
    );
    await client.query(
      `INSERT INTO procurement_suppliers (id, tenant_id, name, scope_type, scope_id)
       VALUES ($1, $2, 'North Mill', 'business', $3)`,
      [supplierId, tenantA, business],
    );
    await client.query(
      `INSERT INTO inventory_items (id, tenant_id, name, scope_type, scope_id)
       VALUES ($1, $2, 'Flour', 'business', $3)`,
      [itemId, tenantA, business],
    );
    await client.query(
      `INSERT INTO inventory_locations (id, tenant_id, name, scope_type, scope_id)
       VALUES ($1, $2, 'Dry store', 'business', $3), ($4, $2, 'Issue store', 'business', $3)`,
      [storeId, tenantA, business, secondStoreId],
    );
    await client.query(
      `INSERT INTO procurement_requisitions
         (id, tenant_id, item_id, quantity, description, scope_type, scope_id)
       VALUES ($1, $2, $3, 4, 'Bakery flour', 'business', $4)`,
      [requisitionId, tenantA, itemId, business],
    );
    const ordersBefore = await client.query("SELECT count(*)::int AS count FROM procurement_orders");
    assert(ordersBefore.rows[0].count === 0, "a requisition created an order");
    await expectFailure(
      client,
      `INSERT INTO procurement_orders
         (id, tenant_id, requisition_id, supplier_id, item_id, quantity, scope_type, scope_id)
       VALUES ($1, $2, $3, $4, $5, 4, 'business', $6)`,
      [orderId, tenantA, requisitionId, supplierId, itemId, otherBusiness],
      "an order at another business",
    );
    await client.query(
      `INSERT INTO procurement_orders
         (id, tenant_id, requisition_id, supplier_id, item_id, quantity, scope_type, scope_id)
       VALUES ($1, $2, $3, $4, $5, 4, 'business', $6)`,
      [orderId, tenantA, requisitionId, supplierId, itemId, business],
    );
    const journalsBeforeReceipt = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    const paymentsBeforeReceipt = await client.query("SELECT count(*)::int AS count FROM finance_payments");
    const received = await client.query(
      "SELECT bomi.record_goods_receipt($1::uuid, $2::uuid) AS receipt_id",
      [orderId, storeId],
    );
    const receiptId = received.rows[0].receipt_id;
    const journalsAfterReceipt = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    const paymentsAfterReceipt = await client.query("SELECT count(*)::int AS count FROM finance_payments");
    assert(journalsAfterReceipt.rows[0].count === journalsBeforeReceipt.rows[0].count, "a goods receipt posted a journal");
    assert(paymentsAfterReceipt.rows[0].count === paymentsBeforeReceipt.rows[0].count, "a goods receipt created a payment");
    const onHand = await client.query(
      `SELECT COALESCE(sum(CASE WHEN destination_location_id = $2 THEN quantity ELSE 0 END), 0)
              - COALESCE(sum(CASE WHEN source_location_id = $2 THEN quantity ELSE 0 END), 0) AS on_hand
       FROM inventory_movements WHERE item_id = $1`,
      [itemId, storeId],
    );
    assert(Number(onHand.rows[0].on_hand) === 4, "the receipt did not put the ordered quantity on hand");
    await expectFailure(
      client,
      "SELECT bomi.record_goods_receipt($1::uuid, $2::uuid)",
      [orderId, storeId],
      "a second receipt of the same order",
    );
    const movementsBeforeCount = await client.query("SELECT count(*)::int AS count FROM inventory_movements");
    await client.query(
      `INSERT INTO inventory_counts
         (id, tenant_id, item_id, location_id, counted_quantity, on_hand_quantity, reason, scope_type, scope_id)
       VALUES ($1, $2, $3, $4, 1, 99, 'Shelf count', 'business', $5)`,
      [countId, tenantA, itemId, storeId, business],
    );
    const counted = await client.query(
      "SELECT counted_quantity, on_hand_quantity FROM inventory_counts WHERE id = $1",
      [countId],
    );
    const movementsAfterCount = await client.query("SELECT count(*)::int AS count FROM inventory_movements");
    assert(Number(counted.rows[0].counted_quantity) === 1, "the counted quantity was rewritten");
    assert(Number(counted.rows[0].on_hand_quantity) === 4, "the count changed stock on hand");
    assert(movementsAfterCount.rows[0].count === movementsBeforeCount.rows[0].count, "a count inserted a movement");
    await client.query(
      `SELECT bomi.record_stock_movement('business', $1::uuid, $2::uuid, 'transfer', 1, $3::uuid, $4::uuid, '')`,
      [business, itemId, storeId, secondStoreId],
    );
    await client.query("SAVEPOINT bomi_negative_stock");
    try {
      await client.query(
        `SELECT bomi.record_stock_movement('business', $1::uuid, $2::uuid, 'issue', 9, $3::uuid, NULL, 'waste')`,
        [business, itemId, storeId],
      );
      await client.query("SET CONSTRAINTS inventory_movements_cannot_go_negative IMMEDIATE");
      throw new Error("stock went negative");
    } catch (error) {
      if (error instanceof Error && error.message === "stock went negative") {
        throw error;
      }
      assert(
        error instanceof Error && error.message.includes("stock on hand cannot be negative"),
        error instanceof Error ? error.message : "stock went negative",
      );
      log("blocked: an issue took stock negative (23514)");
    } finally {
      await client.query("ROLLBACK TO SAVEPOINT bomi_negative_stock");
    }
    await client.query(
      `INSERT INTO procurement_invoice_matches
         (id, tenant_id, receipt_id, invoice_id, scope_type, scope_id)
       VALUES ($1, $2, $3, $4, 'business', $5)`,
      [matchId, tenantA, receiptId, invoiceId, business],
    );
    const invoiceAfterMatch = await client.query("SELECT amount FROM finance_invoices WHERE id = $1", [invoiceId]);
    const journalsAfterMatch = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    const paymentsAfterMatch = await client.query("SELECT count(*)::int AS count FROM finance_payments");
    assert(Number(invoiceAfterMatch.rows[0].amount) === 80, "an invoice match changed the invoice");
    assert(journalsAfterMatch.rows[0].count === journalsBeforeReceipt.rows[0].count, "an invoice match posted a journal");
    assert(paymentsAfterMatch.rows[0].count === paymentsBeforeReceipt.rows[0].count, "an invoice match created a payment");
    const movementsBeforeAsset = await client.query("SELECT count(*)::int AS count FROM inventory_movements");
    await client.query(
      `INSERT INTO assets
         (id, tenant_id, name, asset_owner_user_account_id, cost_journal_id, scope_type, scope_id)
       VALUES ($1, $2, 'Deck oven', $3, $4, 'business', $5)`,
      [assetId, tenantA, userA, journalId, business],
    );
    const movementsAfterAsset = await client.query("SELECT count(*)::int AS count FROM inventory_movements");
    const journalsAfterAsset = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    assert(movementsAfterAsset.rows[0].count === movementsBeforeAsset.rows[0].count, "an asset moved stock");
    assert(journalsAfterAsset.rows[0].count === journalsBeforeReceipt.rows[0].count, "an asset posted a journal");
    await expectFailure(
      client,
      "UPDATE procurement_orders SET quantity = 9 WHERE id = $1",
      [orderId],
      "changing a purchase order",
    );
    await expectFailure(
      client,
      "DELETE FROM inventory_movements WHERE item_id = $1",
      [itemId],
      "deleting a stock movement",
    );
    await expectFailure(
      client,
      `INSERT INTO inventory_movements
         (tenant_id, item_id, movement_kind, quantity, destination_location_id, reason, scope_type, scope_id, owner_user_account_id)
       VALUES ($1, $2, 'adjustment', 1, $3, 'quiet', 'business', $4, $5)`,
      [tenantA, itemId, storeId, business, userA],
      "request role moved stock directly",
    );
    await expectFailure(
      client,
      "SELECT scope_type FROM bomi.supply_reference_scope('item', $1)",
      [itemId],
      "direct read of a stock item scope",
    );
    const orderAudit = await client.query(
      `SELECT actor_user_account_id FROM audit_events
       WHERE object_id = $1 AND object_type = 'procurement_orders'`,
      [orderId],
    );
    assert(orderAudit.rows[0].actor_user_account_id === userA, "the order actor was not the session");
    await asMigrationRole(client, async () => {
      await expectFailure(
        client,
        `INSERT INTO procurement_suppliers (tenant_id, name, scope_type, scope_id, owner_user_account_id)
         VALUES ($1, 'Owner mill', 'business', $2, $3)`,
        [tenantA, business, userA],
        "migration role recorded a supplier",
      );
      await expectFailure(
        client,
        `INSERT INTO inventory_movements
           (tenant_id, item_id, movement_kind, quantity, source_location_id, reason, scope_type, scope_id, owner_user_account_id)
         VALUES ($1, $2, 'issue', 1, $3, 'owner issue', 'business', $4, $5)`,
        [tenantA, itemId, storeId, business, userA],
        "migration role moved stock directly",
      );
      await client.query("SAVEPOINT bomi_owner_stock");
      try {
        await client.query("SELECT set_config('bomi.stock_move', 'open', true)");
        await client.query(
          `INSERT INTO inventory_movements
             (tenant_id, item_id, movement_kind, quantity, source_location_id, reason, scope_type, scope_id, owner_user_account_id)
           VALUES ($1, $2, 'issue', 99, $3, 'owner issue', 'business', $4, $5)`,
          [tenantA, itemId, storeId, business, userA],
        );
        await client.query("SET CONSTRAINTS inventory_movements_cannot_go_negative IMMEDIATE");
        throw new Error("migration role took stock negative");
      } catch (error) {
        if (error instanceof Error && error.message === "migration role took stock negative") {
          throw error;
        }
        assert(error instanceof Error && error.message.includes("stock on hand cannot be negative"), error.message);
        log("blocked: migration role took stock negative (23514)");
      } finally {
        await client.query("ROLLBACK TO SAVEPOINT bomi_owner_stock");
        await client.query("SELECT set_config('bomi.stock_move', '', true)");
      }
    });
    const limitsAfterSupply = await client.query("SELECT enforcement FROM authority_limits");
    assert(
      limitsAfterSupply.rows.every((row) => row.enforcement === "not_enforced"),
      "procurement enforcement changed an authority limit",
    );
    log("passed: a receipt is not an invoice and a count is not an adjustment");

    const yeastItem = "c7777777-7777-4777-8777-777777777777";
    const yeastRequisition = "c8888888-8888-4888-8888-888888888888";
    const yeastOrderThree = "c9999999-9999-4999-8999-999999999999";
    const yeastOrderTwo = "d1111111-1111-4111-8111-111111111111";
    await expectFailure(
      client,
      `INSERT INTO procurement_orders
         (tenant_id, requisition_id, supplier_id, item_id, quantity, scope_type, scope_id)
       VALUES ($1, $2, $3, $4, 1, 'business', $5)`,
      [tenantA, requisitionId, supplierId, itemId, business],
      "a second order beyond the requisition quantity",
    );
    await client.query(
      `INSERT INTO inventory_items (id, tenant_id, name, scope_type, scope_id)
       VALUES ($1, $2, 'Yeast', 'business', $3)`,
      [yeastItem, tenantA, business],
    );
    await client.query(
      `INSERT INTO procurement_requisitions
         (id, tenant_id, item_id, quantity, description, scope_type, scope_id)
       VALUES ($1, $2, $3, 5, 'Bakery yeast', 'business', $4)`,
      [yeastRequisition, tenantA, yeastItem, business],
    );
    const overOrder = await refusalText(
      client,
      `INSERT INTO procurement_orders
         (tenant_id, requisition_id, supplier_id, item_id, quantity, scope_type, scope_id)
       VALUES ($1, $2, $3, $4, 6, 'business', $5)`,
      [tenantA, yeastRequisition, supplierId, yeastItem, business],
    );
    assert(overOrder.includes("an order exceeds the requisition quantity"), "an order larger than the requisition was stored");
    await client.query(
      `INSERT INTO procurement_orders
         (id, tenant_id, requisition_id, supplier_id, item_id, quantity, scope_type, scope_id)
       VALUES ($1, $2, $3, $4, $5, 3, 'business', $6)`,
      [yeastOrderThree, tenantA, yeastRequisition, supplierId, yeastItem, business],
    );
    await client.query(
      `INSERT INTO procurement_orders
         (id, tenant_id, requisition_id, supplier_id, item_id, quantity, scope_type, scope_id)
       VALUES ($1, $2, $3, $4, $5, 2, 'business', $6)`,
      [yeastOrderTwo, tenantA, yeastRequisition, supplierId, yeastItem, business],
    );
    const remainder = await refusalText(
      client,
      `INSERT INTO procurement_orders
         (tenant_id, requisition_id, supplier_id, item_id, quantity, scope_type, scope_id)
       VALUES ($1, $2, $3, $4, 1, 'business', $5)`,
      [tenantA, yeastRequisition, supplierId, yeastItem, business],
    );
    assert(remainder.includes("an order exceeds the requisition quantity"), "partial orders exceeded the requisition");
    const wrongItem = await refusalText(
      client,
      `INSERT INTO procurement_orders
         (tenant_id, requisition_id, supplier_id, item_id, quantity, scope_type, scope_id)
       VALUES ($1, $2, $3, $4, 1, 'business', $5)`,
      [tenantA, yeastRequisition, supplierId, itemId, business],
    );
    assert(wrongItem.includes("an order must use the requisition item"), "an order used a different item");
    await expectFailure(
      client,
      `INSERT INTO procurement_orders
         (tenant_id, requisition_id, supplier_id, item_id, quantity, scope_type, scope_id)
       VALUES ($1, NULL, $2, $3, 1, 'business', $4)`,
      [tenantA, supplierId, yeastItem, business],
      "an order without a requisition",
    );
    await expectFailure(
      client,
      "UPDATE procurement_requisitions SET quantity = 9 WHERE id = $1",
      [yeastRequisition],
      "an amendment of a requisition quantity",
    );
    await expectFailure(
      client,
      "DELETE FROM procurement_orders WHERE id = $1",
      [yeastOrderTwo],
      "a cancellation of an order",
    );
    const orderedYeast = await client.query(
      "SELECT COALESCE(sum(quantity), 0) AS quantity FROM procurement_orders WHERE requisition_id = $1",
      [yeastRequisition],
    );
    assert(Number(orderedYeast.rows[0].quantity) === 5, "the requisition did not keep its ordered quantity");
    await client.query("SELECT bomi.record_goods_receipt($1::uuid, $2::uuid)", [yeastOrderTwo, storeId]);
    const yeastOnHand = await client.query(
      `SELECT COALESCE(sum(CASE WHEN destination_location_id = $2 THEN quantity ELSE 0 END), 0)
              - COALESCE(sum(CASE WHEN source_location_id = $2 THEN quantity ELSE 0 END), 0) AS on_hand
       FROM inventory_movements WHERE item_id = $1`,
      [yeastItem, storeId],
    );
    assert(Number(yeastOnHand.rows[0].on_hand) === 2, "a receipt took more than its order quantity");
    log("passed: orders stay within the requisition quantity");

    const breadItem = "b2222222-2222-4222-8222-222222222222";
    const productId = "b1111111-1111-4111-8111-111111111111";
    const recipeLineId = "b3333333-3333-4333-8333-333333333333";
    const menuId = "b4444444-4444-4444-8444-444444444444";
    const serviceId = "b5555555-5555-4555-8555-555555555555";
    const guestServiceId = "b6666666-6666-4666-8666-666666666666";
    const mismatchServiceId = "b7777777-7777-4777-8777-777777777777";
    const fbPermissions = [
      "11111111-1111-4111-8111-111111111142",
      "11111111-1111-4111-8111-111111111143",
      "11111111-1111-4111-8111-111111111106",
      "11111111-1111-4111-8111-111111111144",
      "11111111-1111-4111-8111-111111111145",
      "11111111-1111-4111-8111-111111111146",
      "11111111-1111-4111-8111-111111111147",
    ];
    await expectFailure(
      client,
      `INSERT INTO fb_products (id, tenant_id, name, scope_type, scope_id, owner_user_account_id)
       VALUES ($1, $2, 'Bread', 'business', $3, $4)`,
      [productId, tenantA, business, userA],
      "recording a product without the catalogue grant",
    );
    await asGrantAdministrator(client, async () => {
      for (const permissionId of fbPermissions) {
        await client.query(
          `INSERT INTO fb_permission_grants
             (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
           VALUES ($1, $2, $3, 'business', $4, 'active', $5)`,
          [tenantA, userA, permissionId, business, userOther],
        );
      }
    });
    await expectFailure(
      client,
      `INSERT INTO fb_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, '11111111-1111-4111-8111-111111111144', 'business', $3, 'active', $2)`,
      [tenantA, userA, business],
      "a food actor granted themselves",
    );
    await client.query(
      `INSERT INTO inventory_items (id, tenant_id, name, scope_type, scope_id)
       VALUES ($1, $2, 'Bread', 'business', $3)`,
      [breadItem, tenantA, business],
    );
    await client.query(
      `INSERT INTO fb_products (id, tenant_id, name, inventory_item_id, scope_type, scope_id)
       VALUES ($1, $2, 'Bread', $3, 'business', $4)`,
      [productId, tenantA, breadItem, business],
    );
    const movementsBeforeRecipe = await client.query("SELECT count(*)::int AS count FROM inventory_movements");
    await client.query(
      `INSERT INTO fb_recipe_lines (id, tenant_id, product_id, item_id, quantity, scope_type, scope_id)
       VALUES ($1, $2, $3, $4, 1, 'business', $5)`,
      [recipeLineId, tenantA, productId, itemId, business],
    );
    const movementsAfterRecipe = await client.query("SELECT count(*)::int AS count FROM inventory_movements");
    assert(movementsAfterRecipe.rows[0].count === movementsBeforeRecipe.rows[0].count, "a recipe moved stock");
    await client.query(
      `INSERT INTO fb_menus (id, tenant_id, name, scope_type, scope_id)
       VALUES ($1, $2, 'Counter', 'business', $3)`,
      [menuId, tenantA, business],
    );
    await client.query(
      `INSERT INTO fb_menu_products (tenant_id, menu_id, product_id, scope_type, scope_id)
       VALUES ($1, $2, $3, 'business', $4)`,
      [tenantA, menuId, productId, business],
    );
    const journalsBeforeProduction = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    await client.query("SELECT bomi.record_fb_production($1::uuid, $2::uuid, 2)", [productId, storeId]);
    const journalsAfterProduction = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    assert(journalsAfterProduction.rows[0].count === journalsBeforeProduction.rows[0].count, "production posted a journal");
    const flourOnHand = await client.query(
      `SELECT COALESCE(sum(CASE WHEN destination_location_id = $2 THEN quantity ELSE 0 END), 0)
              - COALESCE(sum(CASE WHEN source_location_id = $2 THEN quantity ELSE 0 END), 0) AS on_hand
       FROM inventory_movements WHERE item_id = $1`,
      [itemId, storeId],
    );
    const breadOnHand = await client.query(
      `SELECT COALESCE(sum(CASE WHEN destination_location_id = $2 THEN quantity ELSE 0 END), 0)
              - COALESCE(sum(CASE WHEN source_location_id = $2 THEN quantity ELSE 0 END), 0) AS on_hand
       FROM inventory_movements WHERE item_id = $1`,
      [breadItem, storeId],
    );
    assert(Number(flourOnHand.rows[0].on_hand) === 2, "production did not consume the recipe quantity");
    assert(Number(breadOnHand.rows[0].on_hand) === 2, "production did not record the yield");
    await expectFailure(
      client,
      `INSERT INTO fb_service_orders
         (id, tenant_id, description, amount, currency_code, counterparty_module, scope_type, scope_id)
       VALUES ($1, $2, 'Hotel breakfast', 100, 'NGN', 'hospitality', 'business', $3)`,
      [guestServiceId, tenantA, business],
      "a hospitality service without a cross-module grant",
    );
    await asGrantAdministrator(client, async () => {
      await client.query(
        `INSERT INTO module_access_grants
           (tenant_id, actor_user_account_id, source_module, target_module, action, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, 'food_and_beverage', 'hospitality', 'write', 'business', $3, 'active', $4)`,
        [tenantA, userA, business, userOther],
      );
    });
    await client.query(
      `INSERT INTO fb_service_orders
         (id, tenant_id, description, amount, currency_code, counterparty_module, scope_type, scope_id)
       VALUES ($1, $2, 'Hotel breakfast', 100, 'NGN', 'hospitality', 'business', $3)`,
      [guestServiceId, tenantA, business],
    );
    await client.query(
      `INSERT INTO fb_service_orders
         (id, tenant_id, description, amount, currency_code, scope_type, scope_id)
       VALUES ($1, $2, 'Counter loaf', 100, 'NGN', 'business', $3)`,
      [serviceId, tenantA, business],
    );
    await client.query(
      `INSERT INTO fb_service_lines (tenant_id, order_id, product_id, quantity, scope_type, scope_id)
       VALUES ($1, $2, $3, 1, 'business', $4)`,
      [tenantA, serviceId, productId, business],
    );
    const movementsBeforeSettlement = await client.query("SELECT count(*)::int AS count FROM inventory_movements");
    const journalsBeforeSettlement = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    await client.query(
      "SELECT bomi.settle_fb_service($1::uuid, 'NGN', $2::jsonb)",
      [serviceId, balancedLines],
    );
    const movementsAfterSettlement = await client.query("SELECT count(*)::int AS count FROM inventory_movements");
    const journalsAfterSettlement = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    const orderAfterSettlement = await client.query("SELECT amount FROM fb_service_orders WHERE id = $1", [serviceId]);
    assert(movementsAfterSettlement.rows[0].count === movementsBeforeSettlement.rows[0].count, "a settlement moved stock");
    assert(journalsAfterSettlement.rows[0].count === journalsBeforeSettlement.rows[0].count + 1, "a settlement did not post a journal");
    assert(Number(orderAfterSettlement.rows[0].amount) === 100, "a settlement changed the service order");
    await expectFailure(
      client,
      "SELECT bomi.settle_fb_service($1::uuid, 'NGN', $2::jsonb)",
      [serviceId, balancedLines],
      "a second settlement of the same service",
    );
    await client.query(
      `INSERT INTO fb_service_orders
         (id, tenant_id, description, amount, currency_code, scope_type, scope_id)
       VALUES ($1, $2, 'Short loaf', 100, 'NGN', 'business', $3)`,
      [mismatchServiceId, tenantA, business],
    );
    const mismatch = await refusalText(
      client,
      "SELECT bomi.settle_fb_service($1::uuid, 'NGN', $2::jsonb)",
      [
        mismatchServiceId,
        JSON.stringify([
          { account_id: cashAccount, debit: "40.0000", credit: "0.0000" },
          { account_id: expenseAccount, debit: "0.0000", credit: "40.0000" },
        ]),
      ],
    );
    assert(mismatch.includes("a service settlement must match the order"), "a short journal settled the order");
    const journalsAfterMismatch = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    assert(journalsAfterMismatch.rows[0].count === journalsAfterSettlement.rows[0].count, "a rejected settlement left a journal");
    await client.query(
      `INSERT INTO fb_dispatches (tenant_id, order_id, description, scope_type, scope_id)
       VALUES ($1, $2, 'Counter handoff', 'business', $3)`,
      [tenantA, serviceId, business],
    );
    const movementsBeforeReturn = await client.query("SELECT count(*)::int AS count FROM inventory_movements");
    await client.query(
      `INSERT INTO fb_returns (tenant_id, order_id, reason, scope_type, scope_id)
       VALUES ($1, $2, 'Uneaten', 'business', $3)`,
      [tenantA, serviceId, business],
    );
    const movementsAfterReturn = await client.query("SELECT count(*)::int AS count FROM inventory_movements");
    const orderAfterReturn = await client.query("SELECT amount FROM fb_service_orders WHERE id = $1", [serviceId]);
    assert(movementsAfterReturn.rows[0].count === movementsBeforeReturn.rows[0].count, "a return restocked");
    assert(Number(orderAfterReturn.rows[0].amount) === 100, "a return changed the service order");
    const journalsBeforeWaste = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    await client.query(
      "SELECT bomi.record_fb_waste('business', $1::uuid, $2::uuid, $3::uuid, 1, 'burnt')",
      [business, itemId, storeId],
    );
    const journalsAfterWaste = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    const flourAfterWaste = await client.query(
      `SELECT COALESCE(sum(CASE WHEN destination_location_id = $2 THEN quantity ELSE 0 END), 0)
              - COALESCE(sum(CASE WHEN source_location_id = $2 THEN quantity ELSE 0 END), 0) AS on_hand
       FROM inventory_movements WHERE item_id = $1`,
      [itemId, storeId],
    );
    assert(journalsAfterWaste.rows[0].count === journalsBeforeWaste.rows[0].count, "waste posted a journal");
    assert(Number(flourAfterWaste.rows[0].on_hand) === 1, "waste did not issue stock");
    await expectFailure(
      client,
      `INSERT INTO fb_production_batches
         (tenant_id, product_id, location_id, yield_quantity, output_movement_id, scope_type, scope_id, posting_transaction, owner_user_account_id)
       VALUES ($1, $2, $3, 1, $4, 'business', $5, 1, $6)`,
      [tenantA, productId, storeId, "00000000-0000-4000-8000-000000000001", business, userA],
      "request role recorded production directly",
    );
    await expectFailure(
      client,
      "SELECT inventory_item_id FROM bomi.fb_product_scope($1)",
      [productId],
      "direct read of a food product",
    );
    await expectFailure(
      client,
      `INSERT INTO fb_products (tenant_id, name, scope_type, scope_id)
       VALUES ($1, 'Other bread', 'business', $2)`,
      [tenantA, otherBusiness],
      "a product at another business",
    );
    await asMigrationRole(client, async () => {
      await expectFailure(
        client,
        `INSERT INTO fb_products (tenant_id, name, scope_type, scope_id, owner_user_account_id)
         VALUES ($1, 'Owner bread', 'business', $2, $3)`,
        [tenantA, business, userA],
        "migration role recorded a product",
      );
    });
    const producedBatch = await client.query("SELECT id FROM fb_production_batches");
    const consumptionMove = await client.query(
      `SELECT id, cause_id FROM inventory_movements WHERE cause_kind = 'fb_production_consumption'`,
    );
    const yieldMove = await client.query(
      `SELECT id, cause_id FROM inventory_movements WHERE cause_kind = 'fb_production_yield'`,
    );
    const wasteRow = await client.query("SELECT id, movement_id FROM fb_waste_records");
    const wasteCause = await client.query(
      "SELECT cause_kind, cause_id FROM inventory_movements WHERE id = $1",
      [wasteRow.rows[0].movement_id],
    );
    const receiptCause = await client.query(
      "SELECT cause_kind, cause_id FROM inventory_movements WHERE receipt_id = $1",
      [receiptId],
    );
    assert(consumptionMove.rows.length === 1, "production did not claim one consumption movement");
    assert(consumptionMove.rows[0].cause_id === producedBatch.rows[0].id, "the consumption movement names another batch");
    assert(yieldMove.rows[0].cause_id === producedBatch.rows[0].id, "the yield movement names another batch");
    assert(wasteCause.rows[0].cause_kind === "fb_waste", "waste did not claim its movement");
    assert(wasteCause.rows[0].cause_id === wasteRow.rows[0].id, "the waste movement names another waste record");
    assert(receiptCause.rows[0].cause_kind === "receipt" && receiptCause.rows[0].cause_id === receiptId, "the receipt movement does not name its receipt");
    const consumptionAudit = await client.query(
      `SELECT payload->>'cause_kind' AS kind, payload->>'cause_id' AS cause
       FROM audit_events WHERE object_type = 'inventory_movements' AND object_id = $1`,
      [consumptionMove.rows[0].id],
    );
    assert(
      consumptionAudit.rows[0].kind === "fb_production_consumption"
        && consumptionAudit.rows[0].cause === producedBatch.rows[0].id,
      "audit history lost the consumption cause",
    );
    const overProduct = "d2222222-2222-4222-8222-222222222222";
    await client.query(
      `INSERT INTO fb_products (id, tenant_id, name, inventory_item_id, scope_type, scope_id)
       VALUES ($1, $2, 'Overproof', $3, 'business', $4)`,
      [overProduct, tenantA, itemId, business],
    );
    await client.query(
      `INSERT INTO fb_recipe_lines (tenant_id, product_id, item_id, quantity, scope_type, scope_id)
       VALUES ($1, $2, $3, 100, 'business', $4)`,
      [tenantA, overProduct, itemId, business],
    );
    const batchesBeforeFailure = await client.query("SELECT count(*)::int AS count FROM fb_production_batches");
    const movementsBeforeFailure = await client.query("SELECT count(*)::int AS count FROM inventory_movements");
    let shortProduction = "";
    await client.query("SAVEPOINT bomi_short_production");
    try {
      await client.query("SELECT bomi.record_fb_production($1::uuid, $2::uuid, 1)", [overProduct, storeId]);
      await client.query("SET CONSTRAINTS inventory_movements_cannot_go_negative IMMEDIATE");
      shortProduction = "committed";
    } catch (error) {
      shortProduction = error instanceof Error ? error.message : "";
    } finally {
      await client.query("ROLLBACK TO SAVEPOINT bomi_short_production");
    }
    assert(shortProduction.includes("stock on hand cannot be negative"), "a production claimed stock it did not have");
    const batchesAfterFailure = await client.query("SELECT count(*)::int AS count FROM fb_production_batches");
    const movementsAfterFailure = await client.query("SELECT count(*)::int AS count FROM inventory_movements");
    assert(batchesAfterFailure.rows[0].count === batchesBeforeFailure.rows[0].count, "a failed production left a batch");
    assert(movementsAfterFailure.rows[0].count === movementsBeforeFailure.rows[0].count, "a failed production left a movement");
    await asMigrationRole(client, async () => {
      await expectFailure(
        client,
        `INSERT INTO fb_production_consumptions
           (tenant_id, batch_id, item_id, quantity, movement_id, scope_type, scope_id, owner_user_account_id)
         VALUES ($1, $2, $3, 1, $4, 'business', $5, $6)`,
        [tenantA, "d6666666-6666-4666-8666-666666666666", itemId, consumptionMove.rows[0].id, business, userA],
        "an existing consumption movement attached to another batch",
      );
      await expectFailure(
        client,
        `INSERT INTO fb_waste_records
           (tenant_id, item_id, location_id, quantity, reason, movement_id, scope_type, scope_id, posting_transaction, owner_user_account_id)
         VALUES ($1, $2, $3, 1, 'reuse', $4, 'business', $5, 1, $6)`,
        [tenantA, itemId, storeId, consumptionMove.rows[0].id, business, userA],
        "a production movement claimed as waste",
      );
      await expectFailure(
        client,
        `INSERT INTO fb_waste_records
           (tenant_id, item_id, location_id, quantity, reason, movement_id, scope_type, scope_id, posting_transaction, owner_user_account_id)
         VALUES ($1, $2, $3, 1, 'reuse', $4, 'business', $5, 1, $6)`,
        [tenantA, itemId, storeId, wasteRow.rows[0].movement_id, business, userA],
        "a waste movement claimed by another waste record",
      );
      await expectFailure(
        client,
        `INSERT INTO fb_production_batches
           (tenant_id, product_id, location_id, yield_quantity, output_movement_id, scope_type, scope_id, posting_transaction, owner_user_account_id)
         VALUES ($1, $2, $3, 1, $4, 'business', $5, 1, $6)`,
        [tenantA, productId, storeId, wasteRow.rows[0].movement_id, business, userA],
        "a waste movement claimed as production yield",
      );
      await expectFailure(
        client,
        `INSERT INTO fb_waste_records
           (tenant_id, item_id, location_id, quantity, reason, movement_id, scope_type, scope_id, posting_transaction, owner_user_account_id)
         VALUES ($1, $2, $3, 1, 'other node', $4, 'business', $5, 1, $6)`,
        [tenantB, itemId, storeId, wasteRow.rows[0].movement_id, business, userA],
        "a movement claimed from another tenant",
      );
      await client.query("SAVEPOINT bomi_owner_cause");
      try {
        await client.query("SELECT set_config('bomi.stock_move', 'open', true)");
        await client.query("SELECT set_config('bomi.movement_cause_kind', 'fb_waste', true)");
        await client.query(
          "SELECT set_config('bomi.movement_cause_id', 'd5555555-5555-4555-8555-555555555555', true)",
        );
        await client.query(
          `INSERT INTO inventory_movements
             (id, tenant_id, item_id, movement_kind, quantity, source_location_id, reason, scope_type, scope_id, owner_user_account_id)
           VALUES ('d4444444-4444-4444-8444-444444444444', $1, $2, 'issue', 1, $3, 'forged', 'business', $4, $5)`,
          [tenantA, itemId, storeId, business, userA],
        );
        await client.query("SET CONSTRAINTS inventory_movements_cause_must_match IMMEDIATE");
        throw new Error("owner forged a waste movement");
      } catch (error) {
        if (error instanceof Error && error.message === "owner forged a waste movement") {
          throw error;
        }
        await client.query("ROLLBACK TO SAVEPOINT bomi_owner_cause");
      }
      await client.query("SAVEPOINT bomi_owner_pair");
      try {
        await client.query("SELECT set_config('bomi.stock_move', 'open', true)");
        await client.query("SELECT set_config('bomi.fb_record', 'open', true)");
        await client.query("SELECT set_config('bomi.movement_cause_kind', 'fb_waste', true)");
        await client.query(
          "SELECT set_config('bomi.movement_cause_id', 'd5555555-5555-4555-8555-555555555555', true)",
        );
        await client.query(
          `INSERT INTO inventory_movements
             (id, tenant_id, item_id, movement_kind, quantity, source_location_id, reason, scope_type, scope_id, owner_user_account_id)
           VALUES ('d4444444-4444-4444-8444-444444444444', $1, $2, 'issue', 1, $3, 'paired', 'business', $4, $5)`,
          [tenantA, itemId, storeId, business, userA],
        );
        await client.query(
          `INSERT INTO fb_waste_records
             (id, tenant_id, item_id, location_id, quantity, reason, movement_id, scope_type, scope_id, posting_transaction, owner_user_account_id)
           VALUES ('d5555555-5555-4555-8555-555555555555', $1, $2, $3, 1, 'paired', 'd4444444-4444-4444-8444-444444444444', 'business', $4, txid_current(), $5)`,
          [tenantA, itemId, storeId, business, userA],
        );
        await client.query(
          "SET CONSTRAINTS inventory_movements_cause_must_match, fb_waste_records_must_stock IMMEDIATE",
        );
        const paired = await client.query(
          "SELECT count(*)::int AS count FROM fb_waste_records WHERE id = 'd5555555-5555-4555-8555-555555555555'",
        );
        assert(paired.rows[0].count === 1, "a same-transaction owner pair did not match its movement");
      } finally {
        await client.query("ROLLBACK TO SAVEPOINT bomi_owner_pair");
      }
    });
    const limitsAfterFood = await client.query("SELECT enforcement FROM authority_limits");
    assert(
      limitsAfterFood.rows.every((row) => row.enforcement === "not_enforced"),
      "food enforcement changed an authority limit",
    );
    log("passed: production consumes stock and a settlement posts the shared journal");

    const reportingRead = "11111111-1111-4111-8111-111111111148";
    const reportingPrepare = "11111111-1111-4111-8111-111111111149";
    const reportingException = "11111111-1111-4111-8111-111111111150";
    const reportingReview = "11111111-1111-4111-8111-111111111151";
    const reportingEvidence = "11111111-1111-4111-8111-111111111152";
    const reportingInvestigation = "11111111-1111-4111-8111-111111111153";
    const reportingFinding = "11111111-1111-4111-8111-111111111154";
    const reportSources = (moduleName, kind, sourceId) =>
      JSON.stringify([{ source_module: moduleName, source_kind: kind, source_id: sourceId }]);
    await expectFailure(
      client,
      `SELECT bomi.prepare_management_report(
         'expense', 'business', $1::uuid, DATE '2026-11-01', DATE '2026-11-30', 'November expense', $2::jsonb
       )`,
      [business, reportSources("finance", "finance_journal", journalId)],
      "a report without reporting.prepare",
    );
    await asGrantAdministrator(client, async () => {
      for (const permissionId of [
        reportingRead, reportingPrepare, reportingException, reportingReview, reportingEvidence, reportingInvestigation, reportingFinding,
      ]) {
        await client.query(
          `INSERT INTO reporting_permission_grants
             (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
           VALUES ($1, $2, $3, 'business', $4, 'active', $5)`,
          [tenantA, userA, permissionId, business, userOther],
        );
      }
      await client.query(
        `INSERT INTO evidence_permission_grants
           (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, '11111111-1111-4111-8111-111111111110', 'business', $3, 'active', $4)`,
        [tenantA, userA, business, userOther],
      );
      await client.query(
        `INSERT INTO reporting_permission_grants
           (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, $3, 'business', $4, 'active', $5)`,
        [tenantA, userA, reportingPrepare, otherBusiness, userOther],
      );
    });
    await expectFailure(
      client,
      `INSERT INTO reporting_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
      [tenantA, userA, reportingRead, business],
      "a reporting actor granted themselves",
    );
    const journalsBeforeReport = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    const movementsBeforeReport = await client.query("SELECT count(*)::int AS count FROM inventory_movements");
    const decisionsBeforeReport = await client.query("SELECT count(*)::int AS count FROM workflow_decisions");
    const checksumBeforeReview = await client.query(
      "SELECT checksum_sha256 FROM evidence_objects WHERE id = $1",
      [evidenceId],
    );
    const expenseReport = await client.query(
      `SELECT bomi.prepare_management_report(
         'expense', 'business', $1::uuid, DATE '2026-11-01', DATE '2026-11-30', 'November expense', $2::jsonb
       ) AS report_id`,
      [business, reportSources("finance", "finance_journal", journalId)],
    );
    const salesReport = await client.query(
      `SELECT bomi.prepare_management_report(
         'sales', 'business', $1::uuid, DATE '2026-11-01', DATE '2026-11-30', 'November sales', $2::jsonb
       ) AS report_id`,
      [business, reportSources("food_and_beverage", "fb_service_order", serviceId)],
    );
    const workforceReport = await client.query(
      `SELECT bomi.prepare_management_report(
         'workforce', 'business', $1::uuid, DATE '2026-11-01', DATE '2026-11-30', 'November workforce', $2::jsonb
       ) AS report_id`,
      [business, reportSources("workforce", "department", departmentId)],
    );
    const monitored = await client.query(
      `SELECT bomi.prepare_management_report(
         'exception_monitoring', 'business', $1::uuid, DATE '2026-11-01', DATE '2026-11-30', 'Open tasks', $2::jsonb
       ) AS report_id`,
      [business, reportSources("workflow", "workflow_task", taskId)],
    );
    const batch = await client.query("SELECT id FROM fb_production_batches LIMIT 1");
    const movement = await client.query("SELECT id FROM inventory_movements WHERE scope_id = $1 LIMIT 1", [business]);
    const auditEvent = await client.query("SELECT id FROM audit_events LIMIT 1");
    const produced = await client.query(
      `SELECT bomi.prepare_management_report(
         'production', 'business', $1::uuid, DATE '2026-11-01', DATE '2026-11-30', 'November production', $2::jsonb
       ) AS report_id`,
      [business, reportSources("food_and_beverage", "fb_production_batch", batch.rows[0].id)],
    );
    const stockReport = await client.query(
      `SELECT bomi.prepare_management_report(
         'inventory', 'business', $1::uuid, DATE '2026-11-01', DATE '2026-11-30', 'November stock', $2::jsonb
       ) AS report_id`,
      [business, reportSources("inventory", "inventory_movement", movement.rows[0].id)],
    );
    const executive = await client.query(
      `SELECT bomi.prepare_management_report(
         'owner_executive', 'business', $1::uuid, DATE '2026-11-01', DATE '2026-11-30', 'November oversight', $2::jsonb
       ) AS report_id`,
      [business, JSON.stringify([
        { source_module: "finance", source_kind: "finance_journal", source_id: journalId },
        { source_module: "audit", source_kind: "audit_event", source_id: auditEvent.rows[0].id },
        { source_module: "asset", source_kind: "asset", source_id: assetId },
      ])],
    );
    const departmental = await client.query(
      `SELECT bomi.prepare_management_report(
         'departmental', 'business', $1::uuid, DATE '2026-11-01', DATE '2026-11-30', 'Kitchen department', $2::jsonb
       ) AS report_id`,
      [business, JSON.stringify([
        { source_module: "workforce", source_kind: "department", source_id: departmentId },
        { source_module: "finance", source_kind: "finance_journal", source_id: journalId },
      ])],
    );
    assert(expenseReport.rows[0].report_id, "an expense report was not stored");
    assert(salesReport.rows[0].report_id, "a sales report was not stored");
    assert(workforceReport.rows[0].report_id, "a workforce report was not stored");
    assert(monitored.rows[0].report_id, "an exception report was not stored");
    assert(produced.rows[0].report_id, "a production report was not stored");
    assert(stockReport.rows[0].report_id, "an inventory report was not stored");
    assert(executive.rows[0].report_id, "an executive report was not stored");
    assert(departmental.rows[0].report_id, "a departmental report was not stored");
    const cited = await client.query(
      `SELECT id, source_id FROM management_report_sources WHERE report_id = $1 AND source_kind = 'finance_journal'`,
      [expenseReport.rows[0].report_id],
    );
    assert(cited.rows[0].source_id === journalId, "the expense report did not cite its journal");
    const reportAudit = await client.query(
      `SELECT payload FROM audit_events WHERE object_id = $1 AND object_type = 'management_report_sources'`,
      [cited.rows[0].id],
    );
    assert(reportAudit.rows[0].payload.source_id === journalId, "audit history did not keep the cited journal");
    const journalsAfterReport = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    const movementsAfterReport = await client.query("SELECT count(*)::int AS count FROM inventory_movements");
    assert(journalsAfterReport.rows[0].count === journalsBeforeReport.rows[0].count, "a report posted a journal");
    assert(movementsAfterReport.rows[0].count === movementsBeforeReport.rows[0].count, "a report moved stock");
    const wrongKind = await refusalText(
      client,
      `SELECT bomi.prepare_management_report(
         'sales', 'business', $1::uuid, DATE '2026-11-01', DATE '2026-11-30', 'Sales of a department', $2::jsonb
       )`,
      [business, reportSources("workforce", "department", departmentId)],
    );
    assert(wrongKind.includes("a report source does not belong to this report"), "a sales report cited a department");
    const missingSource = await refusalText(
      client,
      `SELECT bomi.prepare_management_report(
         'expense', 'business', $1::uuid, DATE '2026-11-01', DATE '2026-11-30', 'Missing journal', $2::jsonb
       )`,
      [business, reportSources("finance", "finance_journal", "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee")],
    );
    assert(missingSource.includes("a report source is not at this node"), "a missing journal was cited");
    const laterIndustry = await refusalText(
      client,
      `SELECT bomi.prepare_management_report(
         'owner_executive', 'business', $1::uuid, DATE '2026-11-01', DATE '2026-11-30', 'Later industry', $2::jsonb
       )`,
      [business, reportSources("hospitality", "room", "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee")],
    );
    assert(laterIndustry.includes("that industry module is not recorded"), "a hospitality source was accepted");
    const otherNodeReport = await refusalText(
      client,
      `SELECT bomi.prepare_management_report(
         'expense', 'business', $1::uuid, DATE '2026-11-01', DATE '2026-11-30', 'Other node', $2::jsonb
       )`,
      [otherBusiness, reportSources("finance", "finance_journal", journalId)],
    );
    assert(otherNodeReport.includes("a report source is not at this node"), "a journal was cited from another node");
    await client.query("SAVEPOINT bomi_department_report");
    try {
      await client.query(
        `SELECT bomi.prepare_management_report(
           'departmental', 'business', $1::uuid, DATE '2026-11-01', DATE '2026-11-30', 'No department', $2::jsonb
         )`,
        [business, reportSources("finance", "finance_journal", journalId)],
      );
      await client.query("SET CONSTRAINTS management_reports_must_cite IMMEDIATE");
      throw new Error("Expected failure: a departmental report without a department");
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("Expected failure")) {
        throw error;
      }
      assert(
        error instanceof Error && error.message.includes("a departmental report cites a department"),
        "a departmental report omitted its department",
      );
      await client.query("ROLLBACK TO SAVEPOINT bomi_department_report");
    }
    const recordedException = await client.query(
      `SELECT bomi.record_operational_exception(
         'workflow', 'workflow_task', $1::uuid, 'business', $2::uuid, 'The count is still open'
       ) AS exception_id`,
      [taskId, business],
    );
    const taskAfterException = await client.query("SELECT status FROM workflow_tasks WHERE id = $1", [taskId]);
    assert(taskAfterException.rows[0].status === "approved", "an exception decided the task");
    const ownReview = await refusalText(
      client,
      "SELECT bomi.review_operational_exception($1::uuid, 'The same actor reviewed it')",
      [recordedException.rows[0].exception_id],
    );
    assert(ownReview.includes("an exception review is a different actor"), "the recording actor reviewed the exception");
    await client.query(
      `INSERT INTO reporting_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $5)`,
      [tenantA, userOther, reportingReview, business, userA],
    );
    await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userOther]);
    const reviewed = await client.query(
      "SELECT bomi.review_operational_exception($1::uuid, 'The count remains open') AS review_id",
      [recordedException.rows[0].exception_id],
    );
    assert(reviewed.rows[0].review_id, "a different actor did not review the exception");
    await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userA]);
    const exceptionAfterReview = await client.query(
      "SELECT description FROM operational_exceptions WHERE id = $1",
      [recordedException.rows[0].exception_id],
    );
    assert(exceptionAfterReview.rows[0].description === "The count is still open", "a review changed the exception");
    const evidenceReview = await client.query(
      "SELECT bomi.review_evidence($1::uuid, 'The original still matches the receipt') AS review_id",
      [evidenceId],
    );
    assert(evidenceReview.rows[0].review_id, "an evidence review was not stored");
    const checksumAfterReview = await client.query(
      "SELECT checksum_sha256 FROM evidence_objects WHERE id = $1",
      [evidenceId],
    );
    assert(
      checksumAfterReview.rows[0].checksum_sha256 === checksumBeforeReview.rows[0].checksum_sha256,
      "an evidence review changed the original",
    );
    const investigation = await client.query(
      `SELECT bomi.open_assurance_investigation(
         'business', $1::uuid, 'Trace the posted journal', 'finance', 'finance_journal', $2::uuid
       ) AS investigation_id`,
      [business, journalId],
    );
    const finding = await client.query(
      `SELECT bomi.record_assurance_finding(
         $1::uuid, 'workforce', 'department', $2::uuid, 'The kitchen is the cited department'
       ) AS finding_id`,
      [investigation.rows[0].investigation_id, departmentId],
    );
    assert(finding.rows[0].finding_id, "an assurance finding was not stored");
    const decisionsAfterInvestigation = await client.query("SELECT count(*)::int AS count FROM workflow_decisions");
    const journalsAfterInvestigation = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    const movementsAfterInvestigation = await client.query("SELECT count(*)::int AS count FROM inventory_movements");
    assert(decisionsAfterInvestigation.rows[0].count === decisionsBeforeReport.rows[0].count, "an investigation decided a task");
    assert(journalsAfterInvestigation.rows[0].count === journalsBeforeReport.rows[0].count, "an investigation posted a journal");
    assert(movementsAfterInvestigation.rows[0].count === movementsBeforeReport.rows[0].count, "an investigation moved stock");
    await expectFailure(
      client,
      `INSERT INTO management_reports
         (tenant_id, report_kind, title, period_start, period_end, scope_type, scope_id, owner_user_account_id)
       VALUES ($1, 'expense', 'Direct', DATE '2026-11-01', DATE '2026-11-30', 'business', $2, $3)`,
      [tenantA, business, userA],
      "direct report insert",
    );
    await expectFailure(
      client,
      "UPDATE management_reports SET title = 'Rewritten' WHERE id = $1",
      [expenseReport.rows[0].report_id],
      "a change to a management report",
    );
    await expectFailure(
      client,
      "SELECT bomi.reporting_require_source('business', $1::uuid, 'finance', 'finance_journal', $2::uuid)",
      [business, journalId],
      "direct source proof",
    );
    await asMigrationRole(client, async () => {
      await expectFailure(
        client,
        `INSERT INTO management_reports
           (tenant_id, report_kind, title, period_start, period_end, scope_type, scope_id, owner_user_account_id)
         VALUES ($1, 'expense', 'Owner report', DATE '2026-11-01', DATE '2026-11-30', 'business', $2, $3)`,
        [tenantA, business, userA],
        "migration role recorded a report without the reporting flag",
      );
      await client.query("SAVEPOINT bomi_reporting_owner");
      try {
        await client.query("SELECT set_config('bomi.reporting_record', 'open', true)");
        await client.query(
          `INSERT INTO management_reports
             (id, tenant_id, report_kind, title, period_start, period_end, scope_type, scope_id, owner_user_account_id)
           VALUES ('e2222222-2222-4222-8222-222222222222', $1, 'expense', 'Flagged report', DATE '2026-11-01', DATE '2026-11-30', 'business', $2, $3)`,
          [tenantA, business, userA],
        );
        await client.query(
          `INSERT INTO management_report_sources
             (tenant_id, report_id, source_module, source_kind, source_id, scope_type, scope_id, owner_user_account_id)
           VALUES ($1, 'e2222222-2222-4222-8222-222222222222', 'finance', 'finance_journal', $2, 'business', $3, $4)`,
          [tenantA, journalId, business, userA],
        );
        await client.query("SET CONSTRAINTS management_reports_must_cite IMMEDIATE");
        const flagged = await client.query(
          "SELECT count(*)::int AS count FROM management_reports WHERE id = 'e2222222-2222-4222-8222-222222222222'",
        );
        assert(flagged.rows[0].count === 1, "a flagged owner report did not cite its journal");
      } finally {
        await client.query("ROLLBACK TO SAVEPOINT bomi_reporting_owner");
      }
    });
    const limitsAfterReporting = await client.query("SELECT enforcement FROM authority_limits");
    assert(
      limitsAfterReporting.rows.every((row) => row.enforcement === "not_enforced"),
      "reporting enforcement changed an authority limit",
    );
    log("passed: a report cites records and does not change them");

    const aiRead = "11111111-1111-4111-8111-111111111155";
    const aiRecord = "11111111-1111-4111-8111-111111111156";
    const aiReview = "11111111-1111-4111-8111-111111111157";
    const aiPropose = "11111111-1111-4111-8111-111111111158";
    const aiReviewProposal = "11111111-1111-4111-8111-111111111159";
    const aiActivate = "11111111-1111-4111-8111-111111111160";
    const aiRegister = "11111111-1111-4111-8111-111111111161";
    const aiSources = (moduleName, kind, sourceId) =>
      JSON.stringify([{ source_module: moduleName, source_kind: kind, source_id: sourceId }]);
    await expectFailure(
      client,
      `SELECT bomi.record_ai_analysis(
         'explanation', 'business', $1::uuid, 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'::uuid,
         'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'::uuid, 'The month is closed', 'The count may move',
         'Expenses look high', $2::jsonb
       )`,
      [business, aiSources("finance", "finance_journal", journalId)],
      "an analysis without ai.record_analysis",
    );
    await asGrantAdministrator(client, async () => {
      for (const permissionId of [aiRead, aiRecord, aiReview, aiPropose, aiReviewProposal, aiActivate, aiRegister]) {
        await client.query(
          `INSERT INTO ai_permission_grants
             (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
           VALUES ($1, $2, $3, 'business', $4, 'active', $5)`,
          [tenantA, userA, permissionId, business, userOther],
        );
      }
    });
    await expectFailure(
      client,
      `INSERT INTO ai_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
      [tenantA, userA, aiRead, business],
      "an ai actor granted themselves",
    );
    const modelColumns = await client.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'ai_model_versions'`,
    );
    const modelColumnNames = modelColumns.rows.map((row) => row.column_name);
    assert(modelColumnNames.includes("provider_label"), "a model version omitted its label");
    assert(modelColumnNames.includes("version_label"), "a model version omitted its version");
    assert(!modelColumnNames.includes("secret"), "a model version stores a secret");
    assert(!modelColumnNames.includes("api_key"), "a model version stores an api key");
    assert(!modelColumnNames.includes("endpoint"), "a model version stores an endpoint");
    const departmentsBeforeAi = await client.query("SELECT count(*)::int AS count FROM departments");
    const rolesBeforeAi = await client.query("SELECT count(*)::int AS count FROM roles");
    const journalsBeforeAi = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    const movementsBeforeAi = await client.query("SELECT count(*)::int AS count FROM inventory_movements");
    const decisionsBeforeAi = await client.query("SELECT count(*)::int AS count FROM workflow_decisions");
    const model = await client.query(
      "SELECT bomi.register_ai_model('business', $1::uuid, 'unselected', 'label-1') AS model_id",
      [business],
    );
    const prompt = await client.query(
      "SELECT bomi.register_ai_prompt($1::uuid, 'Explain the cited records. Do not decide.') AS prompt_id",
      [model.rows[0].model_id],
    );
    const evaluation = await client.query(
      "SELECT bomi.record_ai_evaluation($1::uuid, 'The prompt asks for a citation and a separate assumption.') AS evaluation_id",
      [prompt.rows[0].prompt_id],
    );
    assert(evaluation.rows[0].evaluation_id, "an evaluation was not stored");
    const analysis = await client.query(
      `SELECT bomi.record_ai_analysis(
         'explanation', 'business', $1::uuid, $2::uuid, $3::uuid,
         'The month is closed', 'The count may move', 'The journal is the cited expense', $4::jsonb
       ) AS analysis_id`,
      [business, model.rows[0].model_id, prompt.rows[0].prompt_id, aiSources("finance", "finance_journal", journalId)],
    );
    const analysisRow = await client.query(
      "SELECT assumptions, uncertainty, interpretation FROM ai_analyses WHERE id = $1",
      [analysis.rows[0].analysis_id],
    );
    assert(analysisRow.rows[0].assumptions === "The month is closed", "assumptions were not stored apart");
    assert(analysisRow.rows[0].uncertainty === "The count may move", "uncertainty was not stored apart");
    assert(analysisRow.rows[0].interpretation === "The journal is the cited expense", "interpretation was not stored apart");
    const analysisSource = await client.query(
      "SELECT source_id FROM ai_analysis_sources WHERE analysis_id = $1",
      [analysis.rows[0].analysis_id],
    );
    assert(analysisSource.rows[0].source_id === journalId, "the analysis did not cite the journal");
    const unknownKind = await refusalText(
      client,
      `SELECT bomi.record_ai_analysis(
         'payment', 'business', $1::uuid, $2::uuid, $3::uuid,
         'The month is closed', 'The count may move', 'Pay it', $4::jsonb
       )`,
      [business, model.rows[0].model_id, prompt.rows[0].prompt_id, aiSources("finance", "finance_journal", journalId)],
    );
    assert(unknownKind.includes("an analysis kind is not recognised"), "a payment analysis was accepted");
    const laterIndustryAnalysis = await refusalText(
      client,
      `SELECT bomi.record_ai_analysis(
         'recommendation', 'business', $1::uuid, $2::uuid, $3::uuid,
         'A room may exist later', 'The module is absent', 'Wait for the module', $4::jsonb
       )`,
      [business, model.rows[0].model_id, prompt.rows[0].prompt_id, aiSources("hospitality", "room", "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee")],
    );
    assert(laterIndustryAnalysis.includes("that industry module is not recorded"), "a hospitality analysis source was accepted");
    const configuration = await client.query(
      "SELECT bomi.request_ai_configuration('business', $1::uuid, 'A kitchen with one service counter', $2::uuid) AS request_id",
      [business, evidenceId],
    );
    const proposal = await client.query(
      `SELECT bomi.propose_ai_configuration(
         $1::uuid, 'department', 'The description names one counter', 'A service counter could be a department',
         $2::uuid, $3::uuid
       ) AS proposal_id`,
      [configuration.rows[0].request_id, model.rows[0].model_id, prompt.rows[0].prompt_id],
    );
    const unreviewed = await client.query(
      `SELECT bomi.propose_ai_configuration(
         $1::uuid, 'workflow', 'The description names service', 'A later workflow could take the order',
         $2::uuid, $3::uuid
       ) AS proposal_id`,
      [configuration.rows[0].request_id, model.rows[0].model_id, prompt.rows[0].prompt_id],
    );
    const ownProposalReview = await refusalText(
      client,
      "SELECT bomi.review_ai_proposal($1::uuid, 'The same actor reviewed it')",
      [proposal.rows[0].proposal_id],
    );
    assert(ownProposalReview.includes("a proposal review is a different actor"), "the proposing actor reviewed the proposal");
    const ownAnalysisReview = await refusalText(
      client,
      "SELECT bomi.review_ai_output($1::uuid, 'The same actor concluded it')",
      [analysis.rows[0].analysis_id],
    );
    assert(ownAnalysisReview.includes("an analysis review is a different actor"), "the recording actor reviewed the analysis");
    await client.query(
      `INSERT INTO ai_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES
         ($1, $2, $3, 'business', $4, 'active', $5),
         ($1, $2, $6, 'business', $4, 'active', $5),
         ($1, $2, $7, 'business', $4, 'active', $5),
         ($1, $2, $8, 'business', $4, 'active', $5)`,
      [tenantA, userOther, aiRead, business, userA, aiReview, aiReviewProposal, aiActivate],
    );
    await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userOther]);
    const outputReview = await client.query(
      "SELECT bomi.review_ai_output($1::uuid, 'The citation matches the journal') AS review_id",
      [analysis.rows[0].analysis_id],
    );
    assert(outputReview.rows[0].review_id, "a different actor did not review the analysis");
    const proposalReview = await client.query(
      "SELECT bomi.review_ai_proposal($1::uuid, 'The proposal stays advice') AS review_id",
      [proposal.rows[0].proposal_id],
    );
    assert(proposalReview.rows[0].review_id, "a different actor did not review the proposal");
    const earlyActivation = await refusalText(
      client,
      "SELECT bomi.record_ai_activation($1::uuid)",
      [unreviewed.rows[0].proposal_id],
    );
    assert(earlyActivation.includes("an activation follows a human review"), "an unreviewed proposal was activated");
    const activation = await client.query(
      "SELECT bomi.record_ai_activation($1::uuid) AS activation_id",
      [proposal.rows[0].proposal_id],
    );
    assert(activation.rows[0].activation_id, "a reviewed proposal was not activated");
    await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userA]);
    const interpretationAfterReview = await client.query(
      "SELECT interpretation FROM ai_analyses WHERE id = $1",
      [analysis.rows[0].analysis_id],
    );
    assert(
      interpretationAfterReview.rows[0].interpretation === "The journal is the cited expense",
      "a review changed the analysis",
    );
    const proposalAfterActivation = await client.query(
      "SELECT proposal_text FROM ai_configuration_proposals WHERE id = $1",
      [proposal.rows[0].proposal_id],
    );
    assert(
      proposalAfterActivation.rows[0].proposal_text === "A service counter could be a department",
      "an activation changed the proposal",
    );
    const departmentsAfterAi = await client.query("SELECT count(*)::int AS count FROM departments");
    const rolesAfterAi = await client.query("SELECT count(*)::int AS count FROM roles");
    const journalsAfterAi = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    const movementsAfterAi = await client.query("SELECT count(*)::int AS count FROM inventory_movements");
    const decisionsAfterAi = await client.query("SELECT count(*)::int AS count FROM workflow_decisions");
    assert(departmentsAfterAi.rows[0].count === departmentsBeforeAi.rows[0].count, "a proposal created a department");
    assert(rolesAfterAi.rows[0].count === rolesBeforeAi.rows[0].count, "a proposal created a role");
    assert(journalsAfterAi.rows[0].count === journalsBeforeAi.rows[0].count, "an analysis posted a journal");
    assert(movementsAfterAi.rows[0].count === movementsBeforeAi.rows[0].count, "an analysis moved stock");
    assert(decisionsAfterAi.rows[0].count === decisionsBeforeAi.rows[0].count, "an analysis decided a task");
    const checksumAfterAi = await client.query(
      "SELECT checksum_sha256 FROM evidence_objects WHERE id = $1",
      [evidenceId],
    );
    assert(checksumAfterAi.rows[0].checksum_sha256 === "abc123", "an analysis changed the original");
    await expectFailure(
      client,
      `INSERT INTO ai_analyses
         (tenant_id, analysis_kind, model_version_id, prompt_version_id, assumptions, uncertainty, interpretation, scope_type, scope_id, owner_user_account_id)
       VALUES ($1, 'explanation', $2, $3, 'Assumed', 'Uncertain', 'Direct', 'business', $4, $5)`,
      [tenantA, model.rows[0].model_id, prompt.rows[0].prompt_id, business, userA],
      "direct analysis insert",
    );
    await expectFailure(
      client,
      "UPDATE ai_analyses SET interpretation = 'Rewritten' WHERE id = $1",
      [analysis.rows[0].analysis_id],
      "a change to an analysis",
    );
    await expectFailure(
      client,
      "SELECT bomi.ai_require_source('business', $1::uuid, 'finance', 'finance_journal', $2::uuid)",
      [business, journalId],
      "direct analysis source proof",
    );
    await asMigrationRole(client, async () => {
      await expectFailure(
        client,
        `INSERT INTO ai_analyses
           (tenant_id, analysis_kind, model_version_id, prompt_version_id, assumptions, uncertainty, interpretation, scope_type, scope_id, owner_user_account_id)
         VALUES ($1, 'explanation', $2, $3, 'Assumed', 'Uncertain', 'Owner', 'business', $4, $5)`,
        [tenantA, model.rows[0].model_id, prompt.rows[0].prompt_id, business, userA],
        "migration role recorded an analysis without the ai flag",
      );
      await client.query("SAVEPOINT bomi_ai_owner");
      try {
        await client.query("SELECT set_config('bomi.ai_record', 'open', true)");
        await client.query(
          `INSERT INTO ai_analyses
             (id, tenant_id, analysis_kind, model_version_id, prompt_version_id, assumptions, uncertainty, interpretation, scope_type, scope_id, owner_user_account_id)
           VALUES ('e3333333-3333-4333-8333-333333333333', $1, 'risk', $2, $3, 'Assumed', 'Uncertain', 'Flagged', 'business', $4, $5)`,
          [tenantA, model.rows[0].model_id, prompt.rows[0].prompt_id, business, userA],
        );
        await client.query(
          `INSERT INTO ai_analysis_sources
             (tenant_id, analysis_id, source_module, source_kind, source_id, scope_type, scope_id, owner_user_account_id)
           VALUES ($1, 'e3333333-3333-4333-8333-333333333333', 'finance', 'finance_journal', $2, 'business', $3, $4)`,
          [tenantA, journalId, business, userA],
        );
        await client.query("SET CONSTRAINTS ai_analyses_must_cite IMMEDIATE");
        const flagged = await client.query(
          "SELECT count(*)::int AS count FROM ai_analyses WHERE id = 'e3333333-3333-4333-8333-333333333333'",
        );
        assert(flagged.rows[0].count === 1, "a flagged owner analysis did not cite its journal");
      } finally {
        await client.query("ROLLBACK TO SAVEPOINT bomi_ai_owner");
      }
    });
    await client.query(
      "UPDATE ai_permission_grants SET status = 'revoked' WHERE actor_user_account_id = $1 AND status = 'active'",
      [userOther],
    );
    const limitsAfterAi = await client.query("SELECT enforcement FROM authority_limits");
    assert(
      limitsAfterAi.rows.every((row) => row.enforcement === "not_enforced"),
      "ai recording changed an authority limit",
    );
    log("passed: an analysis cites records and a proposal does not create them");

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

  const raceRequisition = "d7777777-7777-4777-8777-777777777777";
  const raceOrderA = "d8888888-8888-4888-8888-888888888888";
  const raceOrderB = "d9999999-9999-4999-8999-999999999999";
  await withActor(client, userA, tenantA, async () => {
    await client.query(
      `INSERT INTO procurement_requisitions
         (id, tenant_id, item_id, quantity, description, scope_type, scope_id)
       VALUES ($1, $2, 'a2222222-2222-4222-8222-222222222222', 4, 'Race flour', 'business', $3)`,
      [raceRequisition, tenantA, business],
    );
  });
  async function placeRaceOrder(connection, orderId) {
    await connection.query("SET LOCAL ROLE bomi_app");
    try {
      await connection.query(
        `INSERT INTO procurement_orders
           (id, tenant_id, requisition_id, supplier_id, item_id, quantity, scope_type, scope_id)
         VALUES ($1, $2, $3, 'a1111111-1111-4111-8111-111111111111', 'a2222222-2222-4222-8222-222222222222', 3, 'business', $4)`,
        [orderId, tenantA, raceRequisition, business],
      );
      return "recorded";
    } catch (error) {
      const code = typeof error === "object" && error && "code" in error ? error.code : "unknown";
      const message = error instanceof Error ? error.message : "";
      return `${code} ${message}`;
    }
  }
  const [raceA, raceB] = await Promise.all([
    withActor(client, userA, tenantA, async () => placeRaceOrder(client, raceOrderA)),
    withActor(peer, userA, tenantA, async () => placeRaceOrder(peer, raceOrderB)),
  ]);
  const recordedRaces = [raceA, raceB].filter((result) => result === "recorded").length;
  assert(recordedRaces === 1, `concurrent orders recorded ${recordedRaces}: ${raceA} | ${raceB}`);
  const raceSum = await withActor(client, userA, tenantA, async () =>
    client.query(
      "SELECT COALESCE(sum(quantity), 0) AS quantity FROM procurement_orders WHERE requisition_id = $1",
      [raceRequisition],
    ),
  );
  assert(Number(raceSum.rows[0].quantity) === 3, "concurrent orders exceeded the requisition");
  log("passed: concurrent orders cannot exceed the requisition");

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
    const foreignTasks = await client.query("SELECT count(*)::int AS count FROM workflow_tasks");
    assert(foreignTasks.rows[0].count === 0, "Tenant B saw Tenant A's tasks");
    const foreignJournals = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    assert(foreignJournals.rows[0].count === 0, "Tenant B saw Tenant A's journals");
    const foreignOrders = await client.query("SELECT count(*)::int AS count FROM procurement_orders");
    assert(foreignOrders.rows[0].count === 0, "Tenant B saw Tenant A's orders");
    const foreignAssets = await client.query("SELECT count(*)::int AS count FROM assets");
    assert(foreignAssets.rows[0].count === 0, "Tenant B saw Tenant A's assets");
    const foreignMovements = await client.query("SELECT count(*)::int AS count FROM inventory_movements");
    assert(foreignMovements.rows[0].count === 0, "Tenant B saw Tenant A's stock");
    const foreignProducts = await client.query("SELECT count(*)::int AS count FROM fb_products");
    assert(foreignProducts.rows[0].count === 0, "Tenant B saw Tenant A's products");
    const foreignReports = await client.query("SELECT count(*)::int AS count FROM management_reports");
    assert(foreignReports.rows[0].count === 0, "Tenant B saw Tenant A's reports");
    const foreignAnalyses = await client.query("SELECT count(*)::int AS count FROM ai_analyses");
    assert(foreignAnalyses.rows[0].count === 0, "Tenant B saw Tenant A's analyses");
    await expectFailure(
      client,
      "SELECT bomi.bootstrap_grant_administrator($1::uuid, $2::uuid, 'tenant', NULL)",
      [tenantB, userB],
      "Tenant B reproduced bootstrap",
    );
    await expectFailure(
      client,
      `INSERT INTO evidence_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, '11111111-1111-4111-8111-111111111110', 'business', $3, 'active', $2)`,
      [tenantA, userB, business],
      "Tenant B administered Tenant A",
    );
    await expectFailure(
      client,
      "SELECT status, submitted_by FROM bomi.workflow_task_state($1, $2)",
      [tenantA, "e1111111-1111-4111-8111-111111111111"],
      "Tenant B read Tenant A task state",
    );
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
    const hiddenJournals = await client.query("SELECT count(*)::int AS count FROM finance_journals");
    assert(hiddenJournals.rows[0].count === 0, "a member without finance.read saw a journal");
    log("passed: finance.read is required to see a journal");
    const hiddenStock = await client.query("SELECT count(*)::int AS count FROM inventory_items");
    assert(hiddenStock.rows[0].count === 0, "a member without inventory.read saw stock");
    const hiddenAssets = await client.query("SELECT count(*)::int AS count FROM assets");
    assert(hiddenAssets.rows[0].count === 0, "a member without asset.read saw an asset");
    const hiddenProducts = await client.query("SELECT count(*)::int AS count FROM fb_products");
    assert(hiddenProducts.rows[0].count === 0, "a member without food_and_beverage.read saw a product");
    const hiddenReports = await client.query("SELECT count(*)::int AS count FROM management_reports");
    assert(hiddenReports.rows[0].count === 0, "a member without reporting.read saw a report");
    const hiddenAnalyses = await client.query("SELECT count(*)::int AS count FROM ai_analyses");
    assert(hiddenAnalyses.rows[0].count === 0, "a member without ai.read saw an analysis");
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
