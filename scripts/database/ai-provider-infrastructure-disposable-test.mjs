#!/usr/bin/env node
// Disposable SQL verification for the prepared, unapplied AI provider infrastructure
// migration (0074) and RLS policy (038). Uses a local throwaway Docker Postgres
// and never connects to a hosted database or any provider.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import {
  applyReviewedSqlBaseline,
  verifyHardenedRoleAttributes,
} from "./reviewed-sql-baseline.mjs";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-ai-infrastructure-verify";
const hostPort = 54346;
const databaseName = "bomi_ai_infrastructure_verify";
const adminUrl = `postgresql://postgres:postgres@127.0.0.1:${hostPort}/postgres`;
const databaseUrl = `postgresql://postgres:postgres@127.0.0.1:${hostPort}/${databaseName}`;
const workerPassword = "disposable-worker-password";
const workerUrl = `postgresql://bomi_ai_task_worker_login:${workerPassword}@127.0.0.1:${hostPort}/${databaseName}`;

const PERM = {
  manage: "11111111-1111-4111-8111-111111111199",
  run: "11111111-1111-4111-8111-111111111200",
  inventoryRead: "11111111-1111-4111-8111-111111111135",
  aiRead: "11111111-1111-4111-8111-111111111155",
  reviewOutput: "11111111-1111-4111-8111-111111111157",
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const docker = (args, opts = {}) =>
  execFileSync("docker", args, { stdio: opts.stdio ?? "pipe", encoding: "utf8" });

function stopContainer() {
  try {
    docker(["rm", "-f", container], { stdio: "ignore" });
  } catch {
    // ignore
  }
}

async function waitForDatabase() {
  for (let i = 0; i < 45; i += 1) {
    try {
      const client = new Client({ connectionString: adminUrl });
      await client.connect();
      await client.query("SELECT 1");
      await client.end();
      return;
    } catch {
      await sleep(1000);
    }
  }
  throw new Error("PostgreSQL did not become ready");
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

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function expectSqlState(client, expectedState, sql, params, label) {
  await client.query("SAVEPOINT verify_expect");
  let failed = false;
  let actual = null;
  try {
    await client.query(sql, params);
  } catch (error) {
    failed = true;
    actual = error;
  }
  await client.query("ROLLBACK TO SAVEPOINT verify_expect");
  await client.query("RELEASE SAVEPOINT verify_expect");
  if (!failed) throw new Error(`${label}: statement was expected to fail but succeeded`);
  assert(
    actual.code === expectedState,
    `${label}: expected SQLSTATE ${expectedState}, got ${actual.code} (${actual.message})`,
  );
}

async function asApp(client, actor, fn) {
  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL ROLE bomi_app");
    await client.query("SELECT set_config('bomi.tenant_id', $1, true)", [actor.tenantId]);
    await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [
      actor.userAccountId,
    ]);
    const result = await fn();
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // ignore
    }
    throw error;
  }
}

async function asWorker(client, actor, fn) {
  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL ROLE bomi_ai_task_worker");
    if (actor) {
      await client.query("SELECT set_config('bomi.tenant_id', $1, true)", [actor.tenantId]);
      await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [
        actor.userAccountId,
      ]);
    }
    const result = await fn();
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // ignore
    }
    throw error;
  }
}

async function assertRoleAndPrivileges(client) {
  const roles = await client.query(
    `SELECT rolname, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolinherit,
            rolbypassrls, rolreplication
     FROM pg_roles
     WHERE rolname = ANY($1::text[])`,
    [["bomi_ai_task_worker_owner", "bomi_ai_task_worker", "bomi_ai_task_worker_login"]],
  );
  assert(roles.rows.length === 3, "AI worker roles are missing");
  const byName = Object.fromEntries(roles.rows.map((row) => [row.rolname, row]));
  const owner = byName.bomi_ai_task_worker_owner;
  assert(owner.rolcanlogin === false, "worker owner must be NOLOGIN");
  assert(
    owner.rolsuper === false && owner.rolcreatedb === false,
    "worker owner must be unprivileged",
  );
  assert(
    owner.rolcreaterole === false && owner.rolinherit === false,
    "worker owner must be NOINHERIT NOCREATEROLE",
  );
  assert(owner.rolbypassrls === true, "worker owner must be BYPASSRLS");
  const worker = byName.bomi_ai_task_worker;
  assert(worker.rolcanlogin === false, "worker group must be NOLOGIN");
  assert(
    worker.rolsuper === false && worker.rolcreatedb === false,
    "worker group must be unprivileged",
  );
  assert(
    worker.rolcreaterole === false && worker.rolinherit === false,
    "worker group must be NOINHERIT NOCREATEROLE",
  );
  assert(worker.rolbypassrls === false, "worker group must be NOBYPASSRLS");
  const login = byName.bomi_ai_task_worker_login;
  assert(login.rolcanlogin === true, "operator-provisioned worker login must be LOGIN");
  assert(
    login.rolsuper === false && login.rolcreatedb === false && login.rolcreaterole === false,
    "worker login must not have elevated attributes",
  );
  assert(
    login.rolinherit === false && login.rolbypassrls === false && login.rolreplication === false,
    "worker login must be NOINHERIT NOBYPASSRLS NOREPLICATION",
  );

  const memberships = await client.query(
    `SELECT granted.rolname AS granted_role, member.rolname AS member_role
     FROM pg_auth_members AS am
     JOIN pg_roles AS granted ON granted.oid = am.roleid
     JOIN pg_roles AS member ON member.oid = am.member
     WHERE member.rolname IN
       ('bomi_app', 'bomi_ai_task_worker_login', 'bomi_ai_task_worker', 'bomi_ai_task_worker_owner')`,
  );
  const memberPairs = memberships.rows.map((row) => `${row.member_role}->${row.granted_role}`);
  assert(
    memberPairs.includes("bomi_ai_task_worker_login->bomi_ai_task_worker"),
    "worker login must be a member of bomi_ai_task_worker",
  );
  for (const forbidden of [
    "bomi_ai_task_worker_login->bomi_ai_task_worker_owner",
    "bomi_ai_task_worker->bomi_ai_task_worker_owner",
    "bomi_app->bomi_ai_task_worker",
    "bomi_app->bomi_ai_task_worker_owner",
  ]) {
    assert(!memberPairs.includes(forbidden), `forbidden role membership: ${forbidden}`);
  }
  const loginMemberships = memberships.rows.filter(
    (row) => row.member_role === "bomi_ai_task_worker_login",
  );
  assert(
    loginMemberships.length === 1 && loginMemberships[0].granted_role === "bomi_ai_task_worker",
    "worker login must be a member of bomi_ai_task_worker only",
  );

  const tables = [
    "ai_provider_connections",
    "ai_provider_credentials",
    "ai_executable_models",
    "ai_task_runs",
    "ai_task_run_attempts",
    "ai_task_run_citations",
    "ai_task_run_reviews",
  ];
  for (const table of tables) {
    const rls = await client.query(
      `SELECT c.relrowsecurity, c.relforcerowsecurity
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relname = $1`,
      [table],
    );
    assert(rls.rows.length === 1, `${table}: table missing`);
    assert(rls.rows[0].relrowsecurity === true, `${table}: RLS not enabled`);
    assert(rls.rows[0].relforcerowsecurity === true, `${table}: RLS not forced`);
  }

  const credentialColumns = (
    await client.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'ai_provider_credentials'`,
    )
  ).rows.map((row) => row.column_name);
  for (const forbidden of ["api_key", "plaintext", "secret"]) {
    assert(
      !credentialColumns.includes(forbidden),
      `credential table must not have ${forbidden} column`,
    );
  }

  for (const table of tables) {
    for (const privilege of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
      const result = await client.query(
        `SELECT has_table_privilege('bomi_app', $1, $2) AS allowed`,
        [`public.${table}`, privilege],
      );
      assert(
        result.rows[0].allowed === false,
        `bomi_app table-level ${privilege} on ${table} must be denied`,
      );
    }
  }

  const safeColumns = {
    ai_provider_connections: [
      "id",
      "tenant_id",
      "name",
      "provider_key",
      "ownership",
      "endpoint_url",
      "model_allowlist",
      "network_settings",
      "status",
      "scope_type",
      "scope_id",
      "owner_user_account_id",
      "created_at",
      "updated_at",
      "revoked_at",
    ],
    ai_provider_credentials: [],
    ai_executable_models: [
      "id",
      "tenant_id",
      "connection_id",
      "model_key",
      "display_name",
      "capabilities",
      "context_window_tokens",
      "max_output_tokens",
      "input_cost_per_million_usd",
      "output_cost_per_million_usd",
      "status",
      "scope_type",
      "scope_id",
      "owner_user_account_id",
      "created_at",
      "updated_at",
    ],
    ai_task_runs: [
      "id",
      "tenant_id",
      "task_key",
      "task_version",
      "model_id",
      "connection_id",
      "idempotency_key",
      "parameters",
      "status",
      "scope_type",
      "scope_id",
      "requested_by_user_account_id",
      "owner_user_account_id",
      "attempt",
      "max_attempts",
      "available_at",
      "cancel_requested_at",
      "cancel_requested_by",
      "started_at",
      "completed_at",
      "error_code",
      "error_retryable",
      "provider_request_id",
      "input_tokens",
      "output_tokens",
      "cached_input_tokens",
      "total_tokens",
      "estimated_cost_usd",
      "provider_reported_cost_usd",
      "output",
      "context_manifest",
      "estimated_cost_status",
      "created_at",
      "updated_at",
    ],
    ai_task_run_attempts: [
      "id",
      "tenant_id",
      "run_id",
      "attempt_number",
      "status",
      "error_code",
      "retryable",
      "provider_request_id",
      "input_tokens",
      "output_tokens",
      "cached_input_tokens",
      "total_tokens",
      "estimated_cost_usd",
      "provider_reported_cost_usd",
      "estimated_cost_status",
      "context_manifest",
      "started_at",
      "finished_at",
    ],
    ai_task_run_citations: [
      "id",
      "tenant_id",
      "run_id",
      "citation_id",
      "source_module",
      "source_kind",
      "source_table",
      "source_id",
      "record",
      "scope_type",
      "scope_id",
      "owner_user_account_id",
      "created_at",
    ],
    ai_task_run_reviews: [
      "id",
      "tenant_id",
      "run_id",
      "decision",
      "conclusion",
      "provenance",
      "scope_type",
      "scope_id",
      "owner_user_account_id",
      "created_at",
    ],
  };
  for (const table of tables) {
    const allColumns = (
      await client.query(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = $1`,
        [table],
      )
    ).rows.map((row) => row.column_name);
    for (const column of allColumns) {
      const result = await client.query(
        `SELECT has_column_privilege('bomi_app', $1, $2, 'SELECT') AS allowed`,
        [`public.${table}`, column],
      );
      const expected = safeColumns[table].includes(column);
      assert(
        result.rows[0].allowed === expected,
        `bomi_app column SELECT on ${table}.${column}: expected ${expected}`,
      );
    }
    for (const privilege of ["INSERT", "UPDATE"]) {
      const result = await client.query(
        `SELECT has_any_column_privilege('bomi_app', $1, $2) AS allowed`,
        [`public.${table}`, privilege],
      );
      assert(
        result.rows[0].allowed === false,
        `bomi_app column-level ${privilege} on ${table} must be denied`,
      );
    }
  }
  for (const hidden of ["lease_owner", "lease_token", "lease_expires_at"]) {
    const result = await client.query(
      `SELECT has_column_privilege('bomi_app', 'public.ai_task_runs', $1, 'SELECT') AS allowed`,
      [hidden],
    );
    assert(result.rows[0].allowed === false, `bomi_app must not read ai_task_runs.${hidden}`);
  }

  const policies = await client.query(
    `SELECT tablename, cmd FROM pg_policies
     WHERE schemaname = 'public' AND tablename = ANY($1::text[])`,
    [tables],
  );
  assert(
    !policies.rows.some((row) => row.tablename === "ai_provider_credentials"),
    "credentials table must not have an RLS policy",
  );
  for (const row of policies.rows) {
    assert(row.cmd === "SELECT", `unexpected ${row.cmd} policy on ${row.tablename}`);
  }
  const policyTables = new Set(policies.rows.map((row) => row.tablename));
  for (const table of tables.filter((name) => name !== "ai_provider_credentials")) {
    assert(policyTables.has(table), `expected SELECT policy on ${table}`);
  }

  const appFunctions = [
    "bomi.create_ai_provider_connection(uuid,text,text,text,text,text[],jsonb,text,uuid,text,text,text,integer,text)",
    "bomi.rotate_ai_provider_credential(uuid,text,text,text,integer,text)",
    "bomi.revoke_ai_provider_connection(uuid)",
    "bomi.create_ai_executable_model(uuid,text,text,text[],integer,integer,numeric,numeric)",
    "bomi.create_ai_task_run(text,integer,uuid,text,jsonb,text,uuid)",
    "bomi.cancel_ai_task_run(uuid)",
    "bomi.review_ai_task_run(uuid,text,text)",
  ];
  const workerFunctions = [
    "bomi.read_ai_execution_target(uuid,text,uuid)",
    "bomi.claim_ai_task_run(text,integer)",
    "bomi.renew_ai_task_run_lease(uuid,uuid,integer)",
    "bomi.record_ai_task_run_failure(uuid,uuid,text,boolean,integer,integer,integer,integer,integer,numeric,numeric)",
    "bomi.complete_ai_task_run(uuid,uuid,jsonb,jsonb,text,integer,integer,integer,integer,numeric,numeric)",
    "bomi.record_ai_task_run_context(uuid,uuid,jsonb)",
    "bomi.ai_task_worker_cancel_requested(uuid,uuid)",
    "bomi.record_ai_task_run_abandoned_attempt(uuid,integer,text,integer,integer,integer,integer,numeric,numeric)",
    "bomi.load_ai_task_context(uuid,uuid,text,integer,text,uuid,jsonb)",
  ];
  const helperFunctions = [
    "bomi.ai_task_validate_usage(integer,integer,integer,integer,numeric,numeric)",
    "bomi.ai_task_validate_context_manifest(jsonb)",
    "bomi.ai_task_validate_output(jsonb,jsonb)",
    "bomi.ai_task_context_queries()",
  ];
  async function functionAccess(signature) {
    const result = await client.query(
      `SELECT to_regprocedure($1) IS NOT NULL AS present,
              has_function_privilege('bomi_app', $1, 'EXECUTE') AS app_allowed,
              has_function_privilege('bomi_ai_task_worker', $1, 'EXECUTE') AS worker_allowed,
              has_function_privilege('bomi_ai_task_worker_login', $1, 'EXECUTE') AS login_allowed
       `,
      [signature],
    );
    return result.rows[0];
  }
  for (const signature of appFunctions) {
    const access = await functionAccess(signature);
    assert(access.present === true, `function missing: ${signature}`);
    assert(access.app_allowed === true, `bomi_app cannot execute ${signature}`);
    assert(access.worker_allowed === false, `worker must not execute app RPC ${signature}`);
    assert(access.login_allowed === false, `worker login must not inherit ${signature}`);
  }
  for (const signature of workerFunctions) {
    const access = await functionAccess(signature);
    assert(access.present === true, `function missing: ${signature}`);
    assert(access.app_allowed === false, `bomi_app must not execute worker RPC ${signature}`);
    assert(access.worker_allowed === true, `worker cannot execute ${signature}`);
    assert(
      access.login_allowed === false,
      `NOINHERIT worker login must not execute ${signature} without SET ROLE`,
    );
  }
  for (const signature of helperFunctions) {
    const access = await functionAccess(signature);
    assert(access.present === true, `function missing: ${signature}`);
    assert(access.app_allowed === false, `bomi_app must not execute helper ${signature}`);
    assert(access.worker_allowed === false, `worker must not execute helper ${signature}`);
  }
  for (const table of tables) {
    for (const role of ["bomi_ai_task_worker", "bomi_ai_task_worker_login"]) {
      const result = await client.query(`SELECT has_table_privilege($1, $2, 'SELECT') AS allowed`, [
        role,
        `public.${table}`,
      ]);
      assert(result.rows[0].allowed === false, `${role} must have no ${table} privileges`);
    }
  }
}

async function seedFixtures(client) {
  const id = () => randomUUID();
  const fx = {
    tenantA: id(),
    tenantB: id(),
    admin: id(),
    runner: id(),
    reviewer: id(),
    reviewerOnly: id(),
    moduleMissing: id(),
    reader: id(),
    revokedUser: id(),
    none: id(),
    tenantBUser: id(),
    legalEntityA: id(),
    businessA: id(),
    brandA: id(),
    branchA: id(),
    locationA: id(),
    legalEntityB: id(),
    businessB: id(),
    inventoryItem1: id(),
    inventoryItem2: id(),
    inventoryItem3: id(),
    inventoryLocation1: id(),
    inventoryLocation2: id(),
  };
  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL session_replication_role = replica");
    const users = [
      fx.admin,
      fx.runner,
      fx.reviewer,
      fx.reviewerOnly,
      fx.moduleMissing,
      fx.reader,
      fx.revokedUser,
      fx.none,
      fx.tenantBUser,
    ];
    await client.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'Disposable AI Tenant A', 'active'), ($2, 'Disposable AI Tenant B', 'active')`,
      [fx.tenantA, fx.tenantB],
    );
    for (const userId of users) {
      await client.query(`INSERT INTO user_accounts (id, status) VALUES ($1, 'active')`, [userId]);
    }
    for (const userId of users.filter((entry) => entry !== fx.tenantBUser)) {
      await client.query(
        `INSERT INTO tenant_memberships (id, tenant_id, user_account_id, status) VALUES ($1, $2, $3, 'active')`,
        [id(), fx.tenantA, userId],
      );
    }
    await client.query(
      `INSERT INTO tenant_memberships (id, tenant_id, user_account_id, status) VALUES ($1, $2, $3, 'active')`,
      [id(), fx.tenantB, fx.tenantBUser],
    );
    await client.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES
       ($1, $3, 'Legal Entity A', 'active', $4),
       ($2, $5, 'Legal Entity B', 'active', $6)`,
      [fx.legalEntityA, fx.legalEntityB, fx.tenantA, fx.admin, fx.tenantB, fx.tenantBUser],
    );
    await client.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES
       ($1, $3, $4, 'Business A', 'active', $5),
       ($2, $6, $7, 'Business B', 'active', $8)`,
      [
        fx.businessA,
        fx.businessB,
        fx.tenantA,
        fx.legalEntityA,
        fx.admin,
        fx.tenantB,
        fx.legalEntityB,
        fx.tenantBUser,
      ],
    );
    await client.query(
      `INSERT INTO brands (id, tenant_id, business_id, name, status, owner_user_account_id) VALUES ($1, $2, $3, 'Brand A', 'active', $4)`,
      [fx.brandA, fx.tenantA, fx.businessA, fx.admin],
    );
    await client.query(
      `INSERT INTO branches (id, tenant_id, business_id, brand_id, name, status, owner_user_account_id) VALUES ($1, $2, $3, $4, 'Branch A', 'active', $5)`,
      [fx.branchA, fx.tenantA, fx.businessA, fx.brandA, fx.admin],
    );
    await client.query(
      `INSERT INTO locations (id, tenant_id, branch_id, name, status, owner_user_account_id) VALUES ($1, $2, $3, 'Location A', 'active', $4)`,
      [fx.locationA, fx.tenantA, fx.branchA, fx.admin],
    );

    async function grantAi(actor, permissionId, scopeType, scopeId) {
      await client.query(
        `INSERT INTO ai_permission_grants
           (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, $3, $4, $5, 'active', $6)`,
        [fx.tenantA, actor, permissionId, scopeType, scopeId, fx.admin],
      );
    }
    async function grantInventory(actor, scopeType, scopeId) {
      await client.query(
        `INSERT INTO inventory_permission_grants
           (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, $3, $4, $5, 'active', $6)`,
        [fx.tenantA, actor, PERM.inventoryRead, scopeType, scopeId, fx.admin],
      );
    }
    await grantAi(fx.admin, PERM.manage, "business", fx.businessA);
    await grantAi(fx.admin, PERM.run, "business", fx.businessA);
    await grantAi(fx.runner, PERM.run, "business", fx.businessA);
    await grantAi(fx.runner, PERM.run, "brand", fx.brandA);
    await grantInventory(fx.runner, "business", fx.businessA);
    await grantAi(fx.reviewer, PERM.reviewOutput, "business", fx.businessA);
    await grantAi(fx.reviewer, PERM.run, "business", fx.businessA);
    await grantInventory(fx.reviewer, "business", fx.businessA);
    await grantAi(fx.reviewerOnly, PERM.reviewOutput, "business", fx.businessA);
    await grantAi(fx.moduleMissing, PERM.run, "business", fx.businessA);
    await grantAi(fx.reader, PERM.aiRead, "business", fx.businessA);
    await grantAi(fx.revokedUser, PERM.run, "business", fx.businessA);
    await grantInventory(fx.revokedUser, "business", fx.businessA);
    await client.query(
      `INSERT INTO ai_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2),
              ($1, $2, $5, 'business', $4, 'active', $2)`,
      [fx.tenantB, fx.tenantBUser, PERM.manage, fx.businessB, PERM.run],
    );
    await client.query(
      `INSERT INTO inventory_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
      [fx.tenantB, fx.tenantBUser, PERM.inventoryRead, fx.businessB],
    );

    for (const [itemId, name, sku] of [
      [fx.inventoryItem1, "Flour", "FLOUR-1"],
      [fx.inventoryItem2, "Sugar", "SUGAR-1"],
      [fx.inventoryItem3, "Yeast", "YEAST-1"],
    ]) {
      await client.query(
        `INSERT INTO inventory_items
           (id, tenant_id, name, sku, scope_type, scope_id, owner_user_account_id)
         VALUES ($1, $2, $3, $4, 'business', $5, $6)`,
        [itemId, fx.tenantA, name, sku, fx.businessA, fx.admin],
      );
    }
    for (const [locationId, name] of [
      [fx.inventoryLocation1, "Dry Store"],
      [fx.inventoryLocation2, "Cold Room"],
    ]) {
      await client.query(
        `INSERT INTO inventory_locations
           (id, tenant_id, name, scope_type, scope_id, owner_user_account_id)
         VALUES ($1, $2, $3, 'business', $4, $5)`,
        [locationId, fx.tenantA, name, fx.businessA, fx.admin],
      );
    }
    const movementId = id();
    await client.query(
      `INSERT INTO inventory_movements
         (id, tenant_id, item_id, movement_kind, quantity, destination_location_id, reason,
          cause_kind, cause_id, cause_transaction, scope_type, scope_id, owner_user_account_id)
       VALUES ($1, $2, $3, 'adjustment', 25, $4, 'Opening stock count',
               'adjustment', $1, 1, 'business', $5, $6)`,
      [movementId, fx.tenantA, fx.inventoryItem1, fx.inventoryLocation1, fx.businessA, fx.admin],
    );
    await client.query(
      `INSERT INTO inventory_counts
         (tenant_id, item_id, location_id, counted_quantity, on_hand_quantity, reason,
          scope_type, scope_id, owner_user_account_id)
       VALUES ($1, $2, $3, 25, 25, 'Cycle count', 'business', $4, $5)`,
      [fx.tenantA, fx.inventoryItem1, fx.inventoryLocation1, fx.businessA, fx.admin],
    );
    await client.query("SET LOCAL session_replication_role = origin");
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
  return fx;
}

const CREATE_CONNECTION_SQL = `SELECT bomi.create_ai_provider_connection(
  $1::uuid, $2, $3, $4, $5, $6::text[], $7::jsonb, $8, $9::uuid,
  $10, $11, $12, $13::int, $14
) AS id`;
const CREATE_MODEL_SQL = `SELECT bomi.create_ai_executable_model(
  $1::uuid, $2, $3, $4::text[], $5::int, $6::int, $7::numeric, $8::numeric
) AS id`;
const CRED = {
  ciphertext: "Y2lwaGVydGV4dC1vbmU=",
  iv: "dGVzdGl2MTIzNDU2Nzg=",
  tag: "dGVzdHRhZzEyMzQ1Njc4OTAx",
  keyVersion: 1,
  fingerprint: "0123456789abcdef",
};

function connectionParams(fx, overrides = {}) {
  return [
    overrides.id ?? randomUUID(),
    overrides.name ?? "Primary provider connection",
    overrides.providerKey ?? "openrouter",
    overrides.ownership ?? "business_owned",
    overrides.endpointUrl ?? "https://openrouter.ai/api/v1",
    overrides.modelAllowlist ?? ["openai/gpt-4o-mini"],
    JSON.stringify(overrides.network ?? {}),
    overrides.scopeType ?? "business",
    overrides.scopeId ?? fx.businessA,
    overrides.ciphertext ?? CRED.ciphertext,
    overrides.iv ?? CRED.iv,
    overrides.tag ?? CRED.tag,
    overrides.keyVersion ?? CRED.keyVersion,
    overrides.fingerprint ?? CRED.fingerprint,
  ];
}

async function expectAppRpcState(client, actor, expectedState, sql, params, label) {
  await asApp(client, actor, async () => {
    await expectSqlState(client, expectedState, sql, params, label);
  });
}

async function runAppProviderScenarios(client, actors, fx, state) {
  const admin = actors.admin;
  const runner = actors.runner;

  // Valid openrouter connection.
  state.connOpenrouter = await asApp(client, admin, async () => {
    const result = await client.query(CREATE_CONNECTION_SQL, [
      ...connectionParams(fx, { id: state.connOpenrouterId, name: "OpenRouter primary" }),
    ]);
    return result.rows[0].id;
  });
  assert(typeof state.connOpenrouter === "string", "create provider connection failed");

  // Valid openai_compatible private-network connection with explicit allowlist.
  state.connCompat = await asApp(client, admin, async () => {
    const result = await client.query(
      CREATE_CONNECTION_SQL,
      connectionParams(fx, {
        name: "Private compatible gateway",
        providerKey: "openai_compatible",
        endpointUrl: "https://llm.internal.example/v1",
        modelAllowlist: ["internal-model-1"],
        network: {
          allowedHosts: ["llm.internal.example"],
          allowPrivateNetwork: true,
          timeoutMs: 15000,
          maxResponseBytes: 262144,
        },
      }),
    );
    return result.rows[0].id;
  });

  // Provider/ownership/endpoint/network adversarial validation.
  const invalidConnectionCases = [
    ["platform_managed ownership", "23514", { ownership: "platform_managed" }],
    [
      "unknown provider",
      "23514",
      { providerKey: "anthropic", endpointUrl: "https://api.anthropic.com/v1" },
    ],
    ["openrouter host mismatch", "23514", { endpointUrl: "https://api.groq.com/openai/v1" }],
    ["plain HTTP endpoint", "23514", { endpointUrl: "http://openrouter.ai/api/v1" }],
    [
      "credentials embedded in URL",
      "23514",
      { endpointUrl: "https://user:pass@openrouter.ai/api/v1" },
    ],
    ["fragment in endpoint URL", "23514", { endpointUrl: "https://openrouter.ai/api/v1#fragment" }],
    ["localhost endpoint", "23514", { endpointUrl: "https://localhost/v1" }],
    ["metadata IP endpoint", "23514", { endpointUrl: "https://169.254.169.254/latest" }],
    [
      "private IP for compatible",
      "23514",
      {
        providerKey: "openai_compatible",
        endpointUrl: "https://10.0.0.5/v1",
        modelAllowlist: ["internal-model-1"],
        network: { allowedHosts: ["10.0.0.5"], allowPrivateNetwork: true },
      },
    ],
    ["openrouter allowlist mismatch", "23514", { network: { allowedHosts: ["other.example"] } }],
    ["openrouter private network allowed", "23514", { network: { allowPrivateNetwork: true } }],
    ["openrouter unknown network key", "23514", { network: { proxyUrl: "https://proxy.example" } }],
    ["openrouter timeout too low", "23514", { network: { timeoutMs: 500 } }],
    ["openrouter timeout too high", "23514", { network: { timeoutMs: 60001 } }],
    ["openrouter response limit too high", "23514", { network: { maxResponseBytes: 3000000 } }],
    [
      "compatible missing allowedHosts",
      "23514",
      {
        providerKey: "openai_compatible",
        endpointUrl: "https://llm.internal.example/v1",
        modelAllowlist: ["internal-model-1"],
        network: { allowPrivateNetwork: true },
      },
    ],
    [
      "compatible allowedHosts not matching",
      "23514",
      {
        providerKey: "openai_compatible",
        endpointUrl: "https://llm.internal.example/v1",
        modelAllowlist: ["internal-model-1"],
        network: { allowedHosts: ["other.internal.example"], allowPrivateNetwork: true },
      },
    ],
    [
      "compatible empty model allowlist",
      "23514",
      {
        providerKey: "openai_compatible",
        endpointUrl: "https://llm.internal.example/v1",
        modelAllowlist: [],
        network: { allowedHosts: ["llm.internal.example"] },
      },
    ],
    ["invalid model allowlist entry", "23514", { modelAllowlist: ["bad model name"] }],
    ["invalid credential fingerprint", "23514", { fingerprint: "NOTHEX" }],
    ["invalid credential key version", "23514", { keyVersion: 0 }],
    ["empty connection name", "23514", { name: "   " }],
  ];
  for (const [label, expectedState, overrides] of invalidConnectionCases) {
    await expectAppRpcState(
      client,
      admin,
      expectedState,
      CREATE_CONNECTION_SQL,
      connectionParams(fx, overrides),
      `create connection: ${label}`,
    );
  }
  await expectAppRpcState(
    client,
    admin,
    "23505",
    CREATE_CONNECTION_SQL,
    connectionParams(fx, { id: state.connOpenrouter }),
    "duplicate connection id",
  );
  await expectAppRpcState(
    client,
    runner,
    "42501",
    CREATE_CONNECTION_SQL,
    connectionParams(fx, { name: "Runner must not create" }),
    "create connection without manage permission",
  );
  await expectAppRpcState(
    client,
    actors.tenantBUser,
    "42501",
    CREATE_CONNECTION_SQL,
    connectionParams(fx, { scopeId: fx.businessA, name: "Cross-tenant create" }),
    "create connection at another tenant node",
  );

  // Executable model creation and validation.
  state.modelA = await asApp(client, admin, async () => {
    const result = await client.query(CREATE_MODEL_SQL, [
      state.connOpenrouter,
      "openai/gpt-4o-mini",
      "GPT-4o mini",
      ["structured_output", "analysis", "citations"],
      128000,
      4096,
      0.15,
      0.6,
    ]);
    return result.rows[0].id;
  });
  const invalidModelCases = [
    [
      "model not on allowlist",
      "23514",
      [state.connOpenrouter, "not/allowed", "Nope", ["structured_output"], 128000, 4096, 0.1, 0.2],
    ],
    [
      "unknown capability",
      "23514",
      [
        state.connOpenrouter,
        "openai/gpt-4o-mini",
        "Nope",
        ["structured_output", "vision"],
        128000,
        4096,
        0.1,
        0.2,
      ],
    ],
    [
      "max output exceeds context",
      "23514",
      [
        state.connOpenrouter,
        "openai/gpt-4o-mini",
        "Nope",
        ["structured_output"],
        1024,
        2048,
        0.1,
        0.2,
      ],
    ],
    [
      "context below limit",
      "23514",
      [
        state.connOpenrouter,
        "openai/gpt-4o-mini",
        "Nope",
        ["structured_output"],
        512,
        256,
        0.1,
        0.2,
      ],
    ],
    [
      "cost above bound",
      "23514",
      [
        state.connOpenrouter,
        "openai/gpt-4o-mini",
        "Nope",
        ["structured_output"],
        128000,
        4096,
        10001,
        0.2,
      ],
    ],
    [
      "negative cost",
      "23514",
      [
        state.connOpenrouter,
        "openai/gpt-4o-mini",
        "Nope",
        ["structured_output"],
        128000,
        4096,
        -1,
        0.2,
      ],
    ],
  ];
  for (const [label, expectedState, params] of invalidModelCases) {
    await expectAppRpcState(
      client,
      admin,
      expectedState,
      CREATE_MODEL_SQL,
      params,
      `create model: ${label}`,
    );
  }
  await expectAppRpcState(
    client,
    runner,
    "42501",
    CREATE_MODEL_SQL,
    [
      state.connOpenrouter,
      "openai/gpt-4o-mini",
      "Nope",
      ["structured_output"],
      128000,
      4096,
      0.1,
      0.2,
    ],
    "create model without manage permission",
  );

  // Credential rotation requires management; latest active credential becomes targeted.
  await expectAppRpcState(
    client,
    runner,
    "42501",
    `SELECT bomi.rotate_ai_provider_credential($1::uuid, $2, $3, $4, $5::int, $6)`,
    [state.connOpenrouter, "bm90LWF1dGhvcmlzZWQ=", CRED.iv, CRED.tag, 2, "fedcba9876543210"],
    "rotate credential without manage permission",
  );
  await expectAppRpcState(
    client,
    admin,
    "23514",
    `SELECT bomi.rotate_ai_provider_credential($1::uuid, $2, $3, $4, $5::int, $6)`,
    [state.connOpenrouter, CRED.ciphertext, CRED.iv, CRED.tag, 0, CRED.fingerprint],
    "rotate with invalid key version",
  );
  state.rotatedCredentialId = await asApp(client, admin, async () => {
    const result = await client.query(
      `SELECT bomi.rotate_ai_provider_credential($1::uuid, $2, $3, $4, $5::int, $6) AS id`,
      [state.connOpenrouter, "cm90YXRlZC1jaXBoZXJ0ZXh0", CRED.iv, CRED.tag, 2, "fedcba9876543210"],
    );
    return result.rows[0].id;
  });

  // Revocation hides the target and blocks further rotation/models.
  state.connRevoked = await asApp(client, admin, async () => {
    const result = await client.query(
      CREATE_CONNECTION_SQL,
      connectionParams(fx, {
        name: "Revocable Groq connection",
        providerKey: "groq",
        endpointUrl: "https://api.groq.com/openai/v1",
        modelAllowlist: ["llama-3.1-8b-instant"],
      }),
    );
    return result.rows[0].id;
  });
  state.modelRevoked = await asApp(client, admin, async () => {
    const result = await client.query(CREATE_MODEL_SQL, [
      state.connRevoked,
      "llama-3.1-8b-instant",
      "Llama 3.1 8B",
      ["structured_output", "analysis", "citations"],
      128000,
      4096,
      0.05,
      0.08,
    ]);
    return result.rows[0].id;
  });
  await expectAppRpcState(
    client,
    runner,
    "42501",
    `SELECT bomi.revoke_ai_provider_connection($1::uuid)`,
    [state.connRevoked],
    "revoke connection without manage permission",
  );
  await asApp(client, admin, async () => {
    await client.query(`SELECT bomi.revoke_ai_provider_connection($1::uuid)`, [state.connRevoked]);
    await client.query(`SELECT bomi.revoke_ai_provider_connection($1::uuid)`, [state.connRevoked]);
  });
  await expectAppRpcState(
    client,
    admin,
    "23514",
    `SELECT bomi.rotate_ai_provider_credential($1::uuid, $2, $3, $4, $5::int, $6)`,
    [state.connRevoked, CRED.ciphertext, CRED.iv, CRED.tag, 1, CRED.fingerprint],
    "rotate credential on revoked connection",
  );
  await expectAppRpcState(
    client,
    admin,
    "23514",
    CREATE_MODEL_SQL,
    [
      state.connRevoked,
      "llama-3.1-8b-instant",
      "Nope",
      ["structured_output"],
      128000,
      4096,
      0.1,
      0.2,
    ],
    "create model on revoked connection",
  );
}

function parseClaimRow(row) {
  if (!row || !row.claimed_run_id) return null;
  return {
    runId: row.claimed_run_id,
    tenantId: row.claimed_tenant_id,
    ownerUserAccountId: row.claimed_owner_user_account_id,
    taskKey: row.claimed_task_key,
    taskVersion: row.claimed_task_version,
    modelId: row.claimed_model_id,
    scopeType: row.claimed_scope_type,
    scopeId: row.claimed_scope_id,
    parameters: row.claimed_parameters,
    attempt: row.claimed_attempt,
    maxAttempts: row.claimed_max_attempts,
    leaseToken: row.claimed_lease_token,
  };
}

const CREATE_RUN_SQL = `SELECT * FROM bomi.create_ai_task_run(
  $1, $2::int, $3::uuid, $4, $5::jsonb, $6, $7::uuid
)`;

function runParams(overrides = {}) {
  return {
    taskKey: overrides.taskKey ?? "inventory",
    taskVersion: overrides.taskVersion ?? 1,
    modelId: overrides.modelId,
    idempotencyKey: overrides.idempotencyKey ?? `idem-${randomUUID()}`,
    parameters: overrides.parameters ?? { periodDays: 30, maxRecords: 2 },
    scopeType: overrides.scopeType ?? "business",
    scopeId: overrides.scopeId,
  };
}

async function createRun(client, actor, options) {
  const values = runParams(options);
  return asApp(client, actor, async () => {
    const result = await client.query(CREATE_RUN_SQL, [
      values.taskKey,
      values.taskVersion,
      values.modelId,
      values.idempotencyKey,
      JSON.stringify(values.parameters),
      values.scopeType,
      values.scopeId,
    ]);
    return result.rows[0];
  });
}

async function expectCreateRunState(client, actor, expectedState, options, label) {
  const values = runParams(options);
  await expectAppRpcState(
    client,
    actor,
    expectedState,
    CREATE_RUN_SQL,
    [
      values.taskKey,
      values.taskVersion,
      values.modelId,
      values.idempotencyKey,
      JSON.stringify(values.parameters),
      values.scopeType,
      values.scopeId,
    ],
    label,
  );
}

async function runQueueScenarios(client, actors, fx, state) {
  const runner = actors.runner;
  const created = await createRun(client, runner, {
    modelId: state.modelA,
    idempotencyKey: "idem-runner-run-0001",
    scopeId: fx.businessA,
  });
  assert(
    created.was_created === true && created.run_status === "queued",
    "runner run was not queued",
  );
  state.runRunnerId = created.run_id;

  const repeat = await createRun(client, runner, {
    modelId: state.modelA,
    idempotencyKey: "idem-runner-run-0001",
    scopeId: fx.businessA,
  });
  assert(repeat.run_id === created.run_id, "idempotent repeat returned a different run");
  assert(
    repeat.was_created === false && repeat.run_status === "queued",
    "idempotent repeat metadata wrong",
  );

  await expectCreateRunState(
    client,
    runner,
    "23505",
    {
      modelId: state.modelA,
      idempotencyKey: "idem-runner-run-0001",
      scopeId: fx.businessA,
      parameters: { periodDays: 30, maxRecords: 3 },
    },
    "idempotency key reused for different parameters",
  );
  await expectCreateRunState(
    client,
    runner,
    "23514",
    {
      modelId: state.modelA,
      idempotencyKey: "idem-bad-params-0001",
      scopeId: fx.businessA,
      parameters: { periodDays: 30, maxRecords: 2, extra: true },
    },
    "unsupported parameters field",
  );
  await expectCreateRunState(
    client,
    runner,
    "23514",
    {
      modelId: state.modelA,
      idempotencyKey: "idem-bad-params-0002",
      scopeId: fx.businessA,
      parameters: { periodDays: 0, maxRecords: 2 },
    },
    "period days below range",
  );
  await expectCreateRunState(
    client,
    runner,
    "23514",
    {
      modelId: state.modelA,
      idempotencyKey: "idem-bad-params-0003",
      scopeId: fx.businessA,
      parameters: { periodDays: 366, maxRecords: 2 },
    },
    "period days above range",
  );
  await expectCreateRunState(
    client,
    runner,
    "23514",
    {
      modelId: state.modelA,
      idempotencyKey: "idem-bad-params-0004",
      scopeId: fx.businessA,
      parameters: { periodDays: 30, maxRecords: 51 },
    },
    "max records above range",
  );
  await expectCreateRunState(
    client,
    runner,
    "23514",
    {
      modelId: state.modelA,
      idempotencyKey: "idem-bad-params-0005",
      scopeId: fx.businessA,
      parameters: { periodDays: 30, maxRecords: 2, focus: "   " },
    },
    "blank focus",
  );
  await expectCreateRunState(
    client,
    runner,
    "23514",
    {
      modelId: state.modelA,
      idempotencyKey: "idem-bad-params-0006",
      scopeId: fx.businessA,
      parameters: { periodDays: 30, maxRecords: 2, focus: "x".repeat(1001) },
    },
    "focus too long",
  );
  await expectCreateRunState(
    client,
    runner,
    "23514",
    {
      modelId: state.modelA,
      idempotencyKey: "idem-bad-task-0001",
      scopeId: fx.businessA,
      taskKey: "unknown_task",
    },
    "unknown task key",
  );
  await expectCreateRunState(
    client,
    runner,
    "23514",
    {
      modelId: state.modelA,
      idempotencyKey: "idem-bad-version-0001",
      scopeId: fx.businessA,
      taskVersion: 2,
    },
    "unsupported task version",
  );
  await expectCreateRunState(
    client,
    runner,
    "23514",
    {
      modelId: state.modelA,
      idempotencyKey: "idem-bad-scope-0001",
      scopeId: fx.brandA,
      scopeType: "brand",
      taskKey: "product_performance",
    },
    "product performance outside business",
  );
  await expectCreateRunState(
    client,
    runner,
    "42501",
    {
      modelId: state.modelA,
      idempotencyKey: "idem-product-perm-0001",
      scopeId: fx.businessA,
      taskKey: "product_performance",
    },
    "product performance without commerce module permissions",
  );
  await expectCreateRunState(
    client,
    actors.moduleMissing,
    "42501",
    { modelId: state.modelA, idempotencyKey: "idem-module-missing-0001", scopeId: fx.businessA },
    "queue-time module permission check",
  );
  await expectCreateRunState(
    client,
    runner,
    "23514",
    {
      modelId: state.modelRevoked,
      idempotencyKey: "idem-revoked-model-0001",
      scopeId: fx.businessA,
    },
    "run on archived/revoked model",
  );
  await expectCreateRunState(
    client,
    runner,
    "23514",
    { modelId: state.modelA, idempotencyKey: "bad key!", scopeId: fx.businessA },
    "invalid idempotency key",
  );

  // Queued cancellation is terminal and never claimed by the worker.
  const cancelled = await createRun(client, runner, {
    modelId: state.modelA,
    idempotencyKey: "idem-cancel-queued-0001",
    scopeId: fx.businessA,
  });
  state.runCancelledQueuedId = cancelled.run_id;
  await expectAppRpcState(
    client,
    actors.reviewer,
    "42501",
    `SELECT bomi.cancel_ai_task_run($1::uuid) AS status`,
    [cancelled.run_id],
    "cancel another actor's queued run without management",
  );
  const cancelStatus = await asApp(client, actors.admin, async () => {
    const result = await client.query(`SELECT bomi.cancel_ai_task_run($1::uuid) AS status`, [
      cancelled.run_id,
    ]);
    return result.rows[0].status;
  });
  assert(cancelStatus === "cancelled", "queued cancellation did not cancel");
  const cancelAgain = await asApp(client, runner, async () => {
    const result = await client.query(`SELECT bomi.cancel_ai_task_run($1::uuid) AS status`, [
      cancelled.run_id,
    ]);
    return result.rows[0].status;
  });
  assert(cancelAgain === "cancelled", "repeated queued cancellation status wrong");
  await expectAppRpcState(
    client,
    runner,
    "42501",
    `SELECT bomi.cancel_ai_task_run($1::uuid) AS status`,
    [randomUUID()],
    "cancel unknown run",
  );
}

async function workerExpectState(workerClient, actor, expectedState, sql, params, label) {
  await workerClient.query("BEGIN");
  try {
    await workerClient.query("SET LOCAL ROLE bomi_ai_task_worker");
    if (actor) {
      await workerClient.query("SELECT set_config('bomi.tenant_id', $1, true)", [actor.tenantId]);
      await workerClient.query("SELECT set_config('bomi.user_account_id', $1, true)", [
        actor.userAccountId,
      ]);
    }
    await expectSqlState(workerClient, expectedState, sql, params, label);
    await workerClient.query("COMMIT");
  } catch (error) {
    try {
      await workerClient.query("ROLLBACK");
    } catch {
      // ignore
    }
    throw error;
  }
}

async function claimNextRun(workerClient, workerId, leaseSeconds = 30) {
  const row = await asWorker(workerClient, null, async () => {
    const result = await workerClient.query(`SELECT * FROM bomi.claim_ai_task_run($1, $2::int)`, [
      workerId,
      leaseSeconds,
    ]);
    return result.rows[0];
  });
  return parseClaimRow(row);
}

function buildManifest(params, context, totalAvailable) {
  const totalSupplied = context.queries.reduce((sum, query) => sum + query.rows.length, 0);
  return {
    taskKey: "inventory",
    taskVersion: 1,
    scopeType: "business",
    scopeId: params.scopeId,
    periodDays: params.parameters.periodDays,
    generatedAt: new Date().toISOString(),
    totalSupplied,
    truncated: totalAvailable > totalSupplied,
    queries: context.queries.map((query) => ({
      key: query.sourceKind,
      count: query.rows.length,
    })),
  };
}

async function runWorkerClaimAndCompletion(client, workerClient, actors, fx, state) {
  const runner = actors.runner;

  // Worker login must not inherit EXECUTE without SET LOCAL ROLE.
  await workerClient.query("BEGIN");
  try {
    await expectSqlState(
      workerClient,
      "42501",
      `SELECT * FROM bomi.claim_ai_task_run('worker-no-role', 30)`,
      [],
      "worker login without SET ROLE",
    );
  } finally {
    await workerClient.query("ROLLBACK");
  }
  await workerExpectState(
    workerClient,
    null,
    "42501",
    `SELECT count(*) FROM public.ai_task_runs`,
    [],
    "worker direct table read",
  );
  await workerExpectState(
    workerClient,
    null,
    "42501",
    `SELECT count(*) FROM public.ai_provider_credentials`,
    [],
    "worker direct credential read",
  );
  await workerExpectState(
    workerClient,
    null,
    "42501",
    `INSERT INTO public.ai_task_run_reviews (tenant_id, run_id, decision, conclusion, scope_type, scope_id, owner_user_account_id)
     VALUES (gen_random_uuid(), gen_random_uuid(), 'accepted', 'x', 'business', gen_random_uuid(), gen_random_uuid())`,
    [],
    "worker direct table insert",
  );
  await workerExpectState(
    workerClient,
    null,
    "42501",
    `SELECT * FROM bomi.create_ai_task_run('inventory', 1, gen_random_uuid(), 'idem-worker-app-rpc-0001', '{}'::jsonb, 'business', gen_random_uuid())`,
    [],
    "worker calling app RPC",
  );
  await expectAppRpcState(
    client,
    actors.admin,
    "42501",
    `SELECT * FROM bomi.claim_ai_task_run('app-claim', 30)`,
    [],
    "app calling worker RPC",
  );
  await workerExpectState(
    workerClient,
    null,
    "42501",
    `SELECT bomi.read_ai_execution_target(gen_random_uuid(), 'business', gen_random_uuid())`,
    [],
    "worker RPC without required role",
  );
  await workerExpectState(
    workerClient,
    null,
    "22023",
    `SELECT * FROM bomi.claim_ai_task_run('', 30)`,
    [],
    "claim with empty worker id",
  );
  await workerExpectState(
    workerClient,
    null,
    "22023",
    `SELECT * FROM bomi.claim_ai_task_run('worker-1', 4)`,
    [],
    "claim lease seconds below range",
  );
  await workerExpectState(
    workerClient,
    null,
    "22023",
    `SELECT * FROM bomi.claim_ai_task_run('   ', 30)`,
    [],
    "claim blank worker id",
  );

  const claim = await claimNextRun(workerClient, "disposable-worker-1", 30);
  assert(claim !== null, "worker did not claim the queued runner task");
  assert(claim.runId === state.runRunnerId, "worker claimed an unexpected run");
  assert(claim.ownerUserAccountId === fx.runner, "claim owner mismatch");
  assert(claim.tenantId === fx.tenantA, "claim tenant mismatch");
  assert(claim.taskKey === "inventory" && claim.taskVersion === 1, "claim task identity wrong");
  assert(
    claim.modelId === state.modelA &&
      claim.scopeType === "business" &&
      claim.scopeId === fx.businessA,
    "claim model/scope mismatch",
  );
  assert(claim.attempt === 1 && claim.maxAttempts === 3, "claim attempt metadata wrong");
  assert(
    claim.parameters.periodDays === 30 && claim.parameters.maxRecords === 2,
    "claim parameters mismatch",
  );
  assert(/^[0-9a-f-]{36}$/i.test(claim.leaseToken), "claim lease token is not a uuid");
  state.claimRunner = claim;

  // Lease columns stay unreadable to the application even inside a valid request.
  await asApp(client, runner, async () => {
    await expectSqlState(
      client,
      "42501",
      `SELECT lease_token FROM public.ai_task_runs WHERE id = $1`,
      [claim.runId],
      "app lease token column read",
    );
    await expectSqlState(
      client,
      "42501",
      `SELECT lease_owner FROM public.ai_task_runs WHERE id = $1`,
      [claim.runId],
      "app lease owner column read",
    );
    const visible = await client.query(
      `SELECT status, attempt FROM public.ai_task_runs WHERE id = $1`,
      [claim.runId],
    );
    assert(
      visible.rows.length === 1 &&
        visible.rows[0].status === "running" &&
        visible.rows[0].attempt === 1,
      "app cannot see running claim metadata",
    );
  });

  const wrongToken = randomUUID();
  const wrongRenew = await asWorker(workerClient, runner, async () => {
    const result = await workerClient.query(
      `SELECT bomi.renew_ai_task_run_lease($1::uuid, $2::uuid, 30) AS renewed`,
      [claim.runId, wrongToken],
    );
    return result.rows[0].renewed;
  });
  assert(wrongRenew === false, "wrong lease token renew must return false");
  await workerExpectState(
    workerClient,
    runner,
    "22023",
    `SELECT bomi.renew_ai_task_run_lease($1::uuid, $2::uuid, 4)`,
    [claim.runId, claim.leaseToken],
    "renew lease seconds below range",
  );
  await workerExpectState(
    workerClient,
    null,
    "42501",
    `SELECT bomi.renew_ai_task_run_lease($1::uuid, $2::uuid, 30)`,
    [claim.runId, claim.leaseToken],
    "renew without worker GUC context",
  );
  const renewed = await asWorker(workerClient, runner, async () => {
    const result = await workerClient.query(
      `SELECT bomi.renew_ai_task_run_lease($1::uuid, $2::uuid, 30) AS renewed`,
      [claim.runId, claim.leaseToken],
    );
    return result.rows[0].renewed;
  });
  assert(renewed === true, "valid lease renewal failed");

  // Context load validates lease, identity, scope, parameters, module permission.
  await workerExpectState(
    workerClient,
    runner,
    "42501",
    `SELECT bomi.load_ai_task_context($1::uuid, $2::uuid, 'inventory', 1, 'business', $3::uuid, $4::jsonb)`,
    [claim.runId, wrongToken, fx.businessA, JSON.stringify(claim.parameters)],
    "context load with wrong lease token",
  );
  await workerExpectState(
    workerClient,
    runner,
    "23514",
    `SELECT bomi.load_ai_task_context($1::uuid, $2::uuid, 'inventory', 1, 'business', $3::uuid, $4::jsonb)`,
    [
      claim.runId,
      claim.leaseToken,
      fx.businessA,
      JSON.stringify({ periodDays: 30, maxRecords: 3 }),
    ],
    "context load with non-matching parameters",
  );
  await workerExpectState(
    workerClient,
    runner,
    "23514",
    `SELECT bomi.load_ai_task_context($1::uuid, $2::uuid, 'finance', 1, 'business', $3::uuid, $4::jsonb)`,
    [claim.runId, claim.leaseToken, fx.businessA, JSON.stringify(claim.parameters)],
    "context load with non-matching task key",
  );
  await workerExpectState(
    workerClient,
    runner,
    "23514",
    `SELECT bomi.load_ai_task_context($1::uuid, $2::uuid, 'product_performance', 1, 'business', $3::uuid, $4::jsonb)`,
    [claim.runId, claim.leaseToken, fx.businessA, JSON.stringify(claim.parameters)],
    "context load product performance mismatch",
  );
  await workerExpectState(
    workerClient,
    runner,
    "23514",
    `SELECT bomi.load_ai_task_context($1::uuid, $2::uuid, 'inventory', 1, 'business', $3::uuid, $4::jsonb)`,
    [
      claim.runId,
      claim.leaseToken,
      fx.businessA,
      JSON.stringify({ periodDays: 30, maxRecords: 2, focus: "extra" }),
    ],
    "context load parameters with extra focus",
  );
  await workerExpectState(
    workerClient,
    actors.admin,
    "42501",
    `SELECT bomi.load_ai_task_context($1::uuid, $2::uuid, 'inventory', 1, 'business', $3::uuid, $4::jsonb)`,
    [claim.runId, claim.leaseToken, fx.businessA, JSON.stringify(claim.parameters)],
    "context load for another actor",
  );
  await workerExpectState(
    workerClient,
    null,
    "42501",
    `SELECT bomi.load_ai_task_context($1::uuid, $2::uuid, 'inventory', 1, 'business', $3::uuid, $4::jsonb)`,
    [claim.runId, claim.leaseToken, fx.businessA, JSON.stringify(claim.parameters)],
    "context load without tenant/actor GUC",
  );

  const context = await asWorker(workerClient, runner, async () => {
    const result = await workerClient.query(
      `SELECT bomi.load_ai_task_context($1::uuid, $2::uuid, 'inventory', 1, 'business', $3::uuid, $4::jsonb) AS context`,
      [claim.runId, claim.leaseToken, fx.businessA, JSON.stringify(claim.parameters)],
    );
    return result.rows[0].context;
  });
  assert(
    context.taskKey === "inventory" && context.taskVersion === 1,
    "context task identity wrong",
  );
  assert(
    context.scopeType === "business" && context.scopeId === fx.businessA,
    "context scope wrong",
  );
  assert(
    context.parameters.periodDays === 30 && context.parameters.maxRecords === 2,
    "context parameters wrong",
  );
  assert(
    Array.isArray(context.queries) && context.queries.length === 4,
    "context query count wrong",
  );
  const expectedQueries = [
    [0, "inventory_item", "inventory_items"],
    [1, "inventory_location", "inventory_locations"],
    [2, "inventory_movement", "inventory_movements"],
    [3, "inventory_count", "inventory_counts"],
  ];
  for (const [index, kind, table] of expectedQueries) {
    const query = context.queries.find((entry) => entry.queryIndex === index);
    assert(query && query.sourceModule === "inventory", `context query ${index} missing`);
    assert(
      query.sourceKind === kind && query.sourceTable === table,
      `context query ${index} metadata wrong`,
    );
    assert(Array.isArray(query.rows), `context query ${index} rows missing`);
  }
  const itemQuery = context.queries.find((entry) => entry.queryIndex === 0);
  assert(itemQuery.rows.length === 2, "context maxRecords limit was not applied");
  for (const row of itemQuery.rows) {
    assert(
      typeof row.id === "string" && row.record && typeof row.record.name === "string",
      "context item row shape wrong",
    );
    for (const forbidden of ["owner_user_account_id", "tenant_id", "scope_id"]) {
      assert(!(forbidden in row.record), `context record leaked ${forbidden}`);
    }
  }
  const allIds = context.queries.flatMap((query) => query.rows.map((row) => row.id));
  assert(
    allIds.includes(fx.inventoryItem1) || allIds.includes(fx.inventoryItem2),
    "context did not include seeded tenant items",
  );
  assert(!allIds.includes(fx.businessB), "context leaked tenant B identifiers");
  state.contextRunner = context;

  // Execution target returns latest active credential and enforces run permission.
  const target = await asWorker(workerClient, runner, async () => {
    const result = await workerClient.query(
      `SELECT bomi.read_ai_execution_target($1::uuid, 'business', $2::uuid) AS target`,
      [state.modelA, fx.businessA],
    );
    return result.rows[0].target;
  });
  assert(target && target.model_id === state.modelA, "execution target model wrong");
  assert(target.connection_id === state.connOpenrouter, "execution target connection wrong");
  assert(
    target.provider_key === "openrouter" && target.ownership === "business_owned",
    "execution target provider metadata wrong",
  );
  assert(target.endpoint_url === "https://openrouter.ai/api/v1", "execution target endpoint wrong");
  assert(
    target.model_key === "openai/gpt-4o-mini" && target.max_output_tokens === 4096,
    "execution target model metadata wrong",
  );
  assert(
    Array.isArray(target.capabilities) &&
      ["structured_output", "analysis", "citations"].every((cap) =>
        target.capabilities.includes(cap),
      ),
    "execution target capabilities wrong",
  );
  assert(
    target.network_settings && typeof target.network_settings === "object",
    "execution target network settings missing",
  );
  assert(
    target.credential &&
      target.credential.ciphertext === "cm90YXRlZC1jaXBoZXJ0ZXh0" &&
      Number(target.credential.key_version) === 2 &&
      target.credential.fingerprint === "fedcba9876543210",
    "execution target did not select the rotated active credential",
  );
  const targetWrongScope = await asWorker(workerClient, runner, async () => {
    const result = await workerClient.query(
      `SELECT bomi.read_ai_execution_target($1::uuid, 'brand', $2::uuid) AS target`,
      [state.modelA, fx.brandA],
    );
    return result.rows[0].target;
  });
  assert(targetWrongScope === null, "execution target leaked at a different scope");
  const targetRevoked = await asWorker(workerClient, runner, async () => {
    const result = await workerClient.query(
      `SELECT bomi.read_ai_execution_target($1::uuid, 'business', $2::uuid) AS target`,
      [state.modelRevoked, fx.businessA],
    );
    return result.rows[0].target;
  });
  assert(targetRevoked === null, "revoked model/connection target must be null");
  await workerExpectState(
    workerClient,
    actors.none,
    "42501",
    `SELECT bomi.read_ai_execution_target($1::uuid, 'business', $2::uuid)`,
    [state.modelA, fx.businessA],
    "execution target without run permission",
  );

  // Cancel observation and manifestation persistence.
  const cancelObserved = await asWorker(workerClient, runner, async () => {
    const result = await workerClient.query(
      `SELECT bomi.ai_task_worker_cancel_requested($1::uuid, $2::uuid) AS cancelled`,
      [claim.runId, claim.leaseToken],
    );
    return result.rows[0].cancelled;
  });
  assert(cancelObserved === false, "fresh run must not report cancellation");
  await workerExpectState(
    workerClient,
    runner,
    "42501",
    `SELECT bomi.ai_task_worker_cancel_requested($1::uuid, $2::uuid)`,
    [claim.runId, wrongToken],
    "cancel observation with wrong lease token",
  );
  await workerExpectState(
    workerClient,
    null,
    "42501",
    `SELECT bomi.ai_task_worker_cancel_requested($1::uuid, $2::uuid)`,
    [claim.runId, claim.leaseToken],
    "cancel observation without context",
  );

  const manifest = buildManifest(claim, context, 7);
  state.manifestRunner = manifest;
  const invalidManifests = [
    ["extra field", { ...manifest, extra: true }],
    ["period mismatch", { ...manifest, periodDays: 31 }],
    ["task mismatch", { ...manifest, taskKey: "finance" }],
    ["scope mismatch", { ...manifest, scopeId: randomUUID() }],
    ["truncated wrong type", { ...manifest, truncated: "true" }],
    ["missing generatedAt", { ...manifest, generatedAt: undefined }],
    ["invalid queries item", { ...manifest, queries: [{ key: "inventory_item", count: "two" }] }],
  ];
  for (const [label, badManifest] of invalidManifests) {
    await workerExpectState(
      workerClient,
      runner,
      "23514",
      `SELECT bomi.record_ai_task_run_context($1::uuid, $2::uuid, $3::jsonb)`,
      [claim.runId, claim.leaseToken, JSON.stringify(badManifest)],
      `context manifest rejected: ${label}`,
    );
  }
  const wrongTokenContextResult = await asWorker(workerClient, runner, async () => {
    const result = await workerClient.query(
      `SELECT bomi.record_ai_task_run_context($1::uuid, $2::uuid, $3::jsonb) AS recorded`,
      [claim.runId, wrongToken, JSON.stringify(manifest)],
    );
    return result.rows[0].recorded;
  });
  assert(wrongTokenContextResult === false, "wrong lease token context record must return false");
  const recorded = await asWorker(workerClient, runner, async () => {
    const result = await workerClient.query(
      `SELECT bomi.record_ai_task_run_context($1::uuid, $2::uuid, $3::jsonb) AS recorded`,
      [claim.runId, claim.leaseToken, JSON.stringify(manifest)],
    );
    return result.rows[0].recorded;
  });
  assert(recorded === true, "context manifest was not recorded");
  const storedManifest = await asApp(client, runner, async () => {
    const result = await client.query(
      `SELECT context_manifest FROM public.ai_task_runs WHERE id = $1`,
      [claim.runId],
    );
    return result.rows[0].context_manifest;
  });
  assert(
    storedManifest && storedManifest.totalSupplied === 6 && storedManifest.truncated === true,
    "stored context manifest wrong",
  );

  const itemRows = itemQuery.rows;
  const citation1 = randomUUID();
  const citation2 = randomUUID();
  const suppliedCitations = itemRows.map((row, index) => ({
    citationId: index === 0 ? citation1 : citation2,
    sourceModule: "inventory",
    sourceKind: "inventory_item",
    sourceTable: "inventory_items",
    sourceId: row.id,
    record: row.record,
  }));
  const validOutput = {
    summary: "Two active stock items were supplied for the dry store.",
    observations: [
      { text: "The first supplied item has an active stock record.", citationIds: [citation1] },
      { text: "The second supplied item has an active stock record.", citationIds: [citation2] },
    ],
    inferences: [
      {
        text: "Both supplied items are active and available for review.",
        citationIds: [citation1],
        confidence: "medium",
      },
    ],
    recommendations: [
      {
        text: "A human should confirm the physical count before replenishment.",
        citationIds: [citation1, citation2],
        requiresHumanApproval: true,
      },
    ],
    assumptions: ["Only the supplied extract was considered."],
    uncertainty: "The extract is limited to two records.",
    limitations: ["Movement history only covers the configured period."],
  };
  state.validOutputRunner = validOutput;
  state.suppliedCitationsRunner = suppliedCitations;
  state.citationIdsRunner = [citation1, citation2];

  const completeSql = `SELECT bomi.complete_ai_task_run(
    $1::uuid, $2::uuid, $3::jsonb, $4::jsonb, $5, $6::int, $7::int, $8::int, $9::int, $10::numeric, $11::numeric
  ) AS resulting_status`;
  const invalidCompletions = [
    [
      "output requiresHumanApproval false",
      "23514",
      {
        ...validOutput,
        recommendations: [{ ...validOutput.recommendations[0], requiresHumanApproval: false }],
      },
      suppliedCitations,
      "req",
      100,
      10,
      null,
      110,
      0.001,
      0.001,
    ],
    [
      "output unknown field",
      "23514",
      { ...validOutput, confidence: "high" },
      suppliedCitations,
      "req",
      100,
      10,
      null,
      110,
      0.001,
      0.001,
    ],
    [
      "output unsupplied citation",
      "23514",
      {
        ...validOutput,
        observations: [{ text: "Unsupported statement.", citationIds: [randomUUID()] }],
      },
      suppliedCitations,
      "req",
      100,
      10,
      null,
      110,
      0.001,
      0.001,
    ],
    [
      "supplied duplicate citation ids",
      "23514",
      validOutput,
      [suppliedCitations[0], suppliedCitations[0]],
      "req",
      100,
      10,
      null,
      110,
      0.001,
      0.001,
    ],
    [
      "supplied invalid source module",
      "23514",
      validOutput,
      [{ ...suppliedCitations[0], sourceModule: "   " }, suppliedCitations[1]],
      "req",
      100,
      10,
      null,
      110,
      0.001,
      0.001,
    ],
    [
      "output missing limitation",
      "23514",
      { ...validOutput, limitations: [] },
      suppliedCitations,
      "req",
      100,
      10,
      null,
      110,
      0.001,
      0.001,
    ],
    [
      "usage cached greater than input",
      "23514",
      validOutput,
      suppliedCitations,
      "req",
      100,
      10,
      200,
      null,
      null,
      null,
    ],
    [
      "usage total mismatch",
      "23514",
      validOutput,
      suppliedCitations,
      "req",
      100,
      10,
      null,
      111,
      null,
      null,
    ],
    [
      "usage negative token",
      "23514",
      validOutput,
      suppliedCitations,
      "req",
      -1,
      10,
      null,
      null,
      null,
      null,
    ],
    [
      "usage estimated cost above bound",
      "23514",
      validOutput,
      suppliedCitations,
      "req",
      100,
      10,
      null,
      110,
      1000001,
      null,
    ],
    [
      "usage total with partial input/output",
      "23514",
      validOutput,
      suppliedCitations,
      "req",
      100,
      null,
      null,
      110,
      null,
      null,
    ],
    [
      "usage cached without input",
      "23514",
      validOutput,
      suppliedCitations,
      "req",
      null,
      10,
      2,
      null,
      null,
      null,
    ],
  ];
  for (const [
    label,
    expectedState,
    output,
    citations,
    requestId,
    input,
    outputTokens,
    cached,
    total,
    est,
    reported,
  ] of invalidCompletions) {
    await workerExpectState(
      workerClient,
      runner,
      expectedState,
      completeSql,
      [
        claim.runId,
        claim.leaseToken,
        JSON.stringify(output),
        JSON.stringify(citations),
        requestId,
        input,
        outputTokens,
        cached,
        total,
        est,
        reported,
      ],
      `complete rejected: ${label}`,
    );
  }
  await workerExpectState(
    workerClient,
    runner,
    "42501",
    completeSql,
    [
      claim.runId,
      wrongToken,
      JSON.stringify(validOutput),
      JSON.stringify(suppliedCitations),
      "req",
      1200,
      300,
      200,
      1500,
      0.00036,
      0.0004,
    ],
    "complete with wrong lease token",
  );

  const completed = await asWorker(workerClient, runner, async () => {
    const result = await workerClient.query(completeSql, [
      claim.runId,
      claim.leaseToken,
      JSON.stringify(validOutput),
      JSON.stringify(suppliedCitations),
      "req-openrouter-1",
      1200,
      300,
      200,
      1500,
      0.00036,
      0.0004,
    ]);
    return result.rows[0].resulting_status;
  });
  assert(completed === "succeeded", `completion returned ${completed}`);
  state.runRunnerCompleted = true;

  const runRow = await asApp(client, runner, async () => {
    const result = await client.query(
      `SELECT status, output, provider_request_id, input_tokens, output_tokens, cached_input_tokens,
              total_tokens, estimated_cost_usd, provider_reported_cost_usd,
              estimated_cost_status, context_manifest, error_code, completed_at
       FROM public.ai_task_runs WHERE id = $1`,
      [claim.runId],
    );
    return result.rows[0];
  });
  assert(runRow.status === "succeeded", "completed run status wrong");
  assert(
    runRow.output && runRow.output.summary === validOutput.summary,
    "completed run output not persisted",
  );
  assert(runRow.provider_request_id === "req-openrouter-1", "provider request id not persisted");
  assert(runRow.input_tokens === 1200 && runRow.output_tokens === 300, "token usage not persisted");
  assert(
    runRow.cached_input_tokens === 200 && runRow.total_tokens === 1500,
    "cached/total usage not persisted",
  );
  assert(Number(runRow.estimated_cost_usd) === 0.00036, "estimated cost not persisted");
  assert(Number(runRow.provider_reported_cost_usd) === 0.0004, "reported cost not persisted");
  assert(runRow.estimated_cost_status === "complete", "estimated cost status not complete");
  assert(
    runRow.context_manifest && runRow.context_manifest.totalSupplied === 6,
    "manifest not persisted on run",
  );
  assert(runRow.error_code === null && runRow.completed_at !== null, "completion metadata wrong");

  const attemptRow = await asApp(client, runner, async () => {
    const result = await client.query(
      `SELECT attempt_number, status, error_code, retryable, provider_request_id, input_tokens,
              output_tokens, cached_input_tokens, total_tokens, estimated_cost_usd,
              provider_reported_cost_usd, estimated_cost_status, context_manifest
       FROM public.ai_task_run_attempts WHERE run_id = $1 ORDER BY attempt_number`,
      [claim.runId],
    );
    return result.rows;
  });
  assert(attemptRow.length === 1, "expected exactly one attempt row");
  assert(
    attemptRow[0].attempt_number === 1 &&
      attemptRow[0].status === "succeeded" &&
      attemptRow[0].retryable === null &&
      attemptRow[0].provider_request_id === "req-openrouter-1" &&
      attemptRow[0].estimated_cost_status === "complete" &&
      attemptRow[0].context_manifest &&
      attemptRow[0].context_manifest.totalSupplied === 6,
    "succeeded attempt accounting wrong",
  );
  const citationRows = await asApp(client, runner, async () => {
    const result = await client.query(
      `SELECT citation_id, source_module, source_kind, source_table, source_id, record
       FROM public.ai_task_run_citations WHERE run_id = $1 ORDER BY citation_id`,
      [claim.runId],
    );
    return result.rows;
  });
  assert(citationRows.length === 2, "expected two supplied citation rows");
  assert(
    citationRows.some((row) => row.citation_id === citation1) &&
      citationRows.some((row) => row.citation_id === citation2),
    "citation ids not persisted",
  );

  // Fencing after completion: stale/consumed token cannot renew, complete, fail or record context.
  const renewAfter = await asWorker(workerClient, runner, async () => {
    const result = await workerClient.query(
      `SELECT bomi.renew_ai_task_run_lease($1::uuid, $2::uuid, 30) AS renewed`,
      [claim.runId, claim.leaseToken],
    );
    return result.rows[0].renewed;
  });
  assert(renewAfter === false, "renewal after completion must return false");
  await workerExpectState(
    workerClient,
    runner,
    "42501",
    completeSql,
    [
      claim.runId,
      claim.leaseToken,
      JSON.stringify(validOutput),
      JSON.stringify(suppliedCitations),
      "req",
      1200,
      300,
      200,
      1500,
      0.00036,
      0.0004,
    ],
    "duplicate completion after success",
  );
  await workerExpectState(
    workerClient,
    runner,
    "42501",
    `SELECT bomi.record_ai_task_run_failure($1::uuid, $2::uuid, 'late_failure', false, 0, null, null, null, null, null, null)`,
    [claim.runId, claim.leaseToken],
    "failure after success",
  );
  await workerExpectState(
    workerClient,
    runner,
    "42501",
    `SELECT bomi.ai_task_worker_cancel_requested($1::uuid, $2::uuid)`,
    [claim.runId, claim.leaseToken],
    "cancel observation after success",
  );
}

async function completeRun(workerClient, actor, claim, options) {
  return asWorker(workerClient, actor, async () => {
    const result = await workerClient.query(
      `SELECT bomi.complete_ai_task_run(
         $1::uuid, $2::uuid, $3::jsonb, $4::jsonb, $5, $6::int, $7::int, $8::int, $9::int,
         $10::numeric, $11::numeric
       ) AS resulting_status`,
      [
        claim.runId,
        claim.leaseToken,
        JSON.stringify(options.output),
        JSON.stringify(options.suppliedCitations),
        options.providerRequestId ?? null,
        options.input ?? null,
        options.outputTokens ?? null,
        options.cached ?? null,
        options.total ?? null,
        options.estimatedCost ?? null,
        options.reportedCost ?? null,
      ],
    );
    return result.rows[0].resulting_status;
  });
}

async function failRun(workerClient, actor, claim, options) {
  return asWorker(workerClient, actor, async () => {
    const result = await workerClient.query(
      `SELECT bomi.record_ai_task_run_failure(
         $1::uuid, $2::uuid, $3, $4::boolean, $5::int,
         $6::int, $7::int, $8::int, $9::int, $10::numeric, $11::numeric
       ) AS resulting_status`,
      [
        claim.runId,
        claim.leaseToken,
        options.code,
        options.retryable ?? false,
        options.retryAfterSeconds ?? 0,
        options.input ?? null,
        options.outputTokens ?? null,
        options.cached ?? null,
        options.total ?? null,
        options.estimatedCost ?? null,
        options.reportedCost ?? null,
      ],
    );
    return result.rows[0].resulting_status;
  });
}

async function recordManifest(workerClient, actor, claim, manifest) {
  return asWorker(workerClient, actor, async () => {
    const result = await workerClient.query(
      `SELECT bomi.record_ai_task_run_context($1::uuid, $2::uuid, $3::jsonb) AS recorded`,
      [claim.runId, claim.leaseToken, JSON.stringify(manifest)],
    );
    return result.rows[0].recorded;
  });
}

async function adjustRunAsOwner(client, runId, setSql, params = []) {
  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL ROLE bomi_ai_task_worker_owner");
    await client.query(`UPDATE public.ai_task_runs SET ${setSql} WHERE id = $1`, [
      runId,
      ...params,
    ]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

function tinySuppliedCitation(fx) {
  return [
    {
      citationId: randomUUID(),
      sourceModule: "inventory",
      sourceKind: "inventory_item",
      sourceTable: "inventory_items",
      sourceId: fx.inventoryItem1,
      record: { id: fx.inventoryItem1, name: "Flour" },
    },
  ];
}

function tinyOutput(citationId) {
  return {
    summary: "A single supplied item was reviewed.",
    observations: [{ text: "The supplied item exists in the extract.", citationIds: [citationId] }],
    inferences: [],
    recommendations: [
      {
        text: "A human should approve any replenishment action.",
        citationIds: [citationId],
        requiresHumanApproval: true,
      },
    ],
    assumptions: [],
    uncertainty: "Only one supplied record was available.",
    limitations: ["No wider inventory history was supplied."],
  };
}

async function runAdditionalWorkerScenarios(client, workerClient, actors, fx, state) {
  const runner = actors.runner;
  const reviewer = actors.reviewer;
  const reviewerOnly = actors.reviewerOnly;

  // Cancelled queued run was skipped by the worker.
  const skipped = await claimNextRun(workerClient, "disposable-worker-1", 30);
  assert(skipped === null, "cancelled queued run was claimed");

  // Own-review run: U_REVIEWER requests and the worker completes it.
  const ownRun = await createRun(client, reviewer, {
    modelId: state.modelA,
    idempotencyKey: "idem-reviewer-own-0001",
    scopeId: fx.businessA,
  });
  assert(ownRun.was_created === true, "reviewer own run was not queued");
  state.runOwnReviewId = ownRun.run_id;
  const ownClaim = await claimNextRun(workerClient, "disposable-worker-2", 30);
  assert(ownClaim && ownClaim.runId === ownRun.run_id, "reviewer own run was not claimed");
  const ownSupplied = tinySuppliedCitation(fx);
  const ownCompleted = await completeRun(workerClient, reviewer, ownClaim, {
    output: tinyOutput(ownSupplied[0].citationId),
    suppliedCitations: ownSupplied,
    providerRequestId: "req-own-review",
    input: 50,
    outputTokens: 20,
    total: 70,
    estimatedCost: 0.00001,
    reportedCost: 0.00001,
  });
  assert(ownCompleted === "succeeded", "own-review run did not succeed");

  // Cancellation requested while the worker holds the lease: complete returns cancelled.
  const cancelRunCreated = await createRun(client, runner, {
    modelId: state.modelA,
    idempotencyKey: "idem-cancel-running-0001",
    scopeId: fx.businessA,
  });
  state.runCancelRunningId = cancelRunCreated.run_id;
  const cancelClaim = await claimNextRun(workerClient, "disposable-worker-2", 30);
  assert(
    cancelClaim && cancelClaim.runId === cancelRunCreated.run_id,
    "cancel-running run was not claimed",
  );
  const cancelRequested = await asApp(client, runner, async () => {
    const result = await client.query(`SELECT bomi.cancel_ai_task_run($1::uuid) AS status`, [
      cancelRunCreated.run_id,
    ]);
    return result.rows[0].status;
  });
  assert(
    cancelRequested === "cancel_requested",
    `running cancellation returned ${cancelRequested}`,
  );
  const cancelObserved = await asWorker(workerClient, runner, async () => {
    const result = await workerClient.query(
      `SELECT bomi.ai_task_worker_cancel_requested($1::uuid, $2::uuid) AS cancelled`,
      [cancelClaim.runId, cancelClaim.leaseToken],
    );
    return result.rows[0].cancelled;
  });
  assert(cancelObserved === true, "worker did not observe running cancellation");
  const cancelSupplied = tinySuppliedCitation(fx);
  const cancelledStatus = await completeRun(workerClient, runner, cancelClaim, {
    output: tinyOutput(cancelSupplied[0].citationId),
    suppliedCitations: cancelSupplied,
    providerRequestId: "req-cancelled",
    input: 80,
    outputTokens: 20,
    total: 100,
    estimatedCost: 0.00002,
    reportedCost: 0.00003,
  });
  assert(
    cancelledStatus === "cancelled",
    `complete while cancel requested returned ${cancelledStatus}`,
  );
  const cancelledRunRow = await asApp(client, runner, async () => {
    const result = await client.query(
      `SELECT status, output, error_code, input_tokens, output_tokens, total_tokens,
              estimated_cost_usd, estimated_cost_status, provider_request_id
       FROM public.ai_task_runs WHERE id = $1`,
      [cancelRunCreated.run_id],
    );
    return result.rows[0];
  });
  assert(
    cancelledRunRow.status === "cancelled" &&
      cancelledRunRow.output === null &&
      cancelledRunRow.error_code === "cancelled" &&
      cancelledRunRow.input_tokens === 80 &&
      cancelledRunRow.output_tokens === 20 &&
      cancelledRunRow.total_tokens === 100 &&
      cancelledRunRow.estimated_cost_status === "complete",
    "cancelled completion accounting wrong",
  );
  const cancelledCitations = await asApp(client, runner, async () => {
    const result = await client.query(
      `SELECT count(*)::int AS count FROM public.ai_task_run_citations WHERE run_id = $1`,
      [cancelRunCreated.run_id],
    );
    return result.rows[0].count;
  });
  assert(cancelledCitations === 0, "cancelled run must not persist citations");
  const cancelledAttempts = await asApp(client, runner, async () => {
    const result = await client.query(
      `SELECT status, error_code, provider_request_id, input_tokens, output_tokens, estimated_cost_status
       FROM public.ai_task_run_attempts WHERE run_id = $1`,
      [cancelRunCreated.run_id],
    );
    return result.rows;
  });
  assert(
    cancelledAttempts.length === 1 &&
      cancelledAttempts[0].status === "cancelled" &&
      cancelledAttempts[0].provider_request_id === "req-cancelled" &&
      cancelledAttempts[0].input_tokens === 80 &&
      cancelledAttempts[0].estimated_cost_status === "complete",
    "cancelled attempt accounting wrong",
  );

  // Retry/backoff/max-attempt lifecycle plus manifest/usage retention.
  const retryRun = await createRun(client, runner, {
    modelId: state.modelA,
    idempotencyKey: "idem-retry-max-0001",
    scopeId: fx.businessA,
  });
  state.runRetryId = retryRun.run_id;
  const retryManifest = {
    taskKey: "inventory",
    taskVersion: 1,
    scopeType: "business",
    scopeId: fx.businessA,
    periodDays: 30,
    generatedAt: new Date().toISOString(),
    totalSupplied: 0,
    truncated: false,
    queries: [{ key: "inventory_item", count: 0 }],
  };
  const retryClaim1 = await claimNextRun(workerClient, "disposable-worker-2", 30);
  assert(retryClaim1 && retryClaim1.runId === retryRun.run_id, "retry run attempt 1 not claimed");
  assert(retryClaim1.attempt === 1, "retry run first attempt number wrong");
  const recordedRetryManifest = await recordManifest(
    workerClient,
    runner,
    retryClaim1,
    retryManifest,
  );
  assert(recordedRetryManifest === true, "retry run manifest not recorded");

  const failureSql = `SELECT bomi.record_ai_task_run_failure(
    $1::uuid, $2::uuid, $3, $4::boolean, $5::int,
    $6::int, $7::int, $8::int, $9::int, $10::numeric, $11::numeric
  ) AS resulting_status`;
  await workerExpectState(
    workerClient,
    actors.admin,
    "42501",
    failureSql,
    [
      retryRun.run_id,
      retryClaim1.leaseToken,
      "provider_timeout",
      true,
      5,
      100,
      null,
      null,
      null,
      null,
      0.000005,
    ],
    "failure with wrong actor",
  );
  await workerExpectState(
    workerClient,
    runner,
    "22023",
    failureSql,
    [
      retryRun.run_id,
      retryClaim1.leaseToken,
      "Bad Code!",
      true,
      5,
      null,
      null,
      null,
      null,
      null,
      null,
    ],
    "failure with invalid code",
  );
  await workerExpectState(
    workerClient,
    runner,
    "22023",
    failureSql,
    [
      retryRun.run_id,
      retryClaim1.leaseToken,
      "provider_timeout",
      true,
      -1,
      null,
      null,
      null,
      null,
      null,
      null,
    ],
    "failure with negative retry delay",
  );
  await workerExpectState(
    workerClient,
    runner,
    "22023",
    failureSql,
    [
      retryRun.run_id,
      retryClaim1.leaseToken,
      "provider_timeout",
      null,
      0,
      null,
      null,
      null,
      null,
      null,
      null,
    ],
    "failure with null retryable",
  );
  await workerExpectState(
    workerClient,
    runner,
    "23514",
    failureSql,
    [
      retryRun.run_id,
      retryClaim1.leaseToken,
      "provider_timeout",
      true,
      0,
      10,
      10,
      20,
      null,
      null,
      null,
    ],
    "failure with cached greater than input",
  );
  await workerExpectState(
    workerClient,
    runner,
    "23514",
    failureSql,
    [
      retryRun.run_id,
      retryClaim1.leaseToken,
      "provider_timeout",
      true,
      0,
      10,
      10,
      null,
      25,
      null,
      null,
    ],
    "failure with inconsistent total tokens",
  );
  const failedOnce = await failRun(workerClient, runner, retryClaim1, {
    code: "provider_timeout",
    retryable: true,
    retryAfterSeconds: 0,
    input: 100,
    reportedCost: 0.000005,
  });
  assert(failedOnce === "queued", `retryable failure returned ${failedOnce}`);
  const retryAttempt1 = await asApp(client, runner, async () => {
    const result = await client.query(
      `SELECT attempt_number, status, error_code, retryable, input_tokens, output_tokens,
              estimated_cost_status, provider_reported_cost_usd, context_manifest
       FROM public.ai_task_run_attempts WHERE run_id = $1 ORDER BY attempt_number`,
      [retryRun.run_id],
    );
    return result.rows;
  });
  assert(
    retryAttempt1.length === 1 &&
      retryAttempt1[0].attempt_number === 1 &&
      retryAttempt1[0].status === "failed" &&
      retryAttempt1[0].error_code === "provider_timeout" &&
      retryAttempt1[0].retryable === true &&
      retryAttempt1[0].input_tokens === 100 &&
      retryAttempt1[0].output_tokens === null &&
      retryAttempt1[0].estimated_cost_status === "incomplete" &&
      Number(retryAttempt1[0].provider_reported_cost_usd) === 0.000005 &&
      retryAttempt1[0].context_manifest &&
      retryAttempt1[0].context_manifest.totalSupplied === 0,
    "retry attempt 1 accounting wrong",
  );
  const retryRunRow1 = await asApp(client, runner, async () => {
    const result = await client.query(
      `SELECT status, attempt, error_code, error_retryable, input_tokens, output_tokens,
              estimated_cost_status, context_manifest, available_at
       FROM public.ai_task_runs WHERE id = $1`,
      [retryRun.run_id],
    );
    return result.rows[0];
  });
  assert(
    retryRunRow1.status === "queued" &&
      retryRunRow1.attempt === 1 &&
      retryRunRow1.error_code === "provider_timeout" &&
      retryRunRow1.error_retryable === true &&
      retryRunRow1.input_tokens === 100 &&
      retryRunRow1.estimated_cost_status === "incomplete" &&
      retryRunRow1.context_manifest,
    "queued retry run state wrong",
  );

  const retryClaim2 = await claimNextRun(workerClient, "disposable-worker-3", 30);
  assert(retryClaim2 && retryClaim2.runId === retryRun.run_id, "retry run attempt 2 not claimed");
  assert(
    retryClaim2.attempt === 2 && retryClaim2.leaseToken !== retryClaim1.leaseToken,
    "retry claim attempt 2 wrong",
  );
  const failedTwice = await failRun(workerClient, runner, retryClaim2, {
    code: "provider_rate_limited",
    retryable: true,
    retryAfterSeconds: 1,
  });
  assert(failedTwice === "queued", `second retryable failure returned ${failedTwice}`);
  // retry_after was 1s; wait for it to be available before claiming attempt 3.
  await sleep(1100);
  const retryClaim3 = await claimNextRun(workerClient, "disposable-worker-3", 30);
  assert(retryClaim3 && retryClaim3.runId === retryRun.run_id, "retry run attempt 3 not claimed");
  assert(
    retryClaim3.attempt === 3 && retryClaim3.leaseToken !== retryClaim2.leaseToken,
    "retry claim attempt 3 wrong",
  );
  const failedFinal = await failRun(workerClient, runner, retryClaim3, {
    code: "provider_rate_limited",
    retryable: true,
    retryAfterSeconds: 10,
  });
  assert(failedFinal === "failed", `exhausted retry returned ${failedFinal}`);
  const retryFinalRow = await asApp(client, runner, async () => {
    const result = await client.query(
      `SELECT status, attempt, error_code, error_retryable, completed_at FROM public.ai_task_runs WHERE id = $1`,
      [retryRun.run_id],
    );
    return result.rows[0];
  });
  assert(
    retryFinalRow.status === "failed" &&
      retryFinalRow.attempt === 3 &&
      retryFinalRow.error_code === "provider_rate_limited" &&
      retryFinalRow.error_retryable === true &&
      retryFinalRow.completed_at !== null,
    "exhausted retry run state wrong",
  );
  const retryAttempts = await asApp(client, runner, async () => {
    const result = await client.query(
      `SELECT attempt_number, status, error_code, context_manifest
       FROM public.ai_task_run_attempts WHERE run_id = $1 ORDER BY attempt_number`,
      [retryRun.run_id],
    );
    return result.rows;
  });
  assert(
    retryAttempts.length === 3 &&
      retryAttempts.map((row) => row.status).join(",") === "failed,failed,failed" &&
      retryAttempts.every(
        (row) => row.context_manifest && row.context_manifest.totalSupplied === 0,
      ),
    "retry attempts or manifest retention wrong",
  );
  assert(
    (await claimNextRun(workerClient, "disposable-worker-3", 30)) === null,
    "failed run was reclaimed",
  );

  // Expired lease: worker operations fail; abandoned attempt accounting is persisted once.
  const abandonRun = await createRun(client, runner, {
    modelId: state.modelA,
    idempotencyKey: "idem-abandoned-0001",
    scopeId: fx.businessA,
  });
  state.runAbandonedId = abandonRun.run_id;
  const abandonClaim = await claimNextRun(workerClient, "disposable-worker-4", 30);
  assert(abandonClaim && abandonClaim.runId === abandonRun.run_id, "abandoned run not claimed");
  const abandonManifest = { ...retryManifest, generatedAt: new Date().toISOString() };
  assert(
    (await recordManifest(workerClient, runner, abandonClaim, abandonManifest)) === true,
    "abandon manifest not recorded",
  );
  await adjustRunAsOwner(
    client,
    abandonRun.run_id,
    "lease_expires_at = now() - interval '1 minute'",
  );

  const expiredRenew = await asWorker(workerClient, runner, async () => {
    const result = await workerClient.query(
      `SELECT bomi.renew_ai_task_run_lease($1::uuid, $2::uuid, 30) AS renewed`,
      [abandonClaim.runId, abandonClaim.leaseToken],
    );
    return result.rows[0].renewed;
  });
  assert(expiredRenew === false, "expired lease renewal must return false");
  await workerExpectState(
    workerClient,
    runner,
    "42501",
    `SELECT bomi.ai_task_worker_cancel_requested($1::uuid, $2::uuid)`,
    [abandonClaim.runId, abandonClaim.leaseToken],
    "cancel observation with expired lease",
  );
  await workerExpectState(
    workerClient,
    runner,
    "42501",
    completeSqlForTests,
    [
      abandonClaim.runId,
      abandonClaim.leaseToken,
      JSON.stringify(tinyOutput(tinySuppliedCitation(fx)[0].citationId)),
      JSON.stringify(tinySuppliedCitation(fx)),
      "req",
      10,
      5,
      null,
      15,
      0.00001,
      null,
    ],
    "complete with expired lease",
  );
  await workerExpectState(
    workerClient,
    runner,
    "42501",
    failureSql,
    [
      abandonClaim.runId,
      abandonClaim.leaseToken,
      "provider_timeout",
      true,
      0,
      null,
      null,
      null,
      null,
      null,
      null,
    ],
    "failure with expired lease",
  );
  const expiredContextResult = await recordManifest(
    workerClient,
    runner,
    abandonClaim,
    abandonManifest,
  );
  assert(expiredContextResult === false, "expired lease manifest record must return false");
  await workerExpectState(
    workerClient,
    runner,
    "42501",
    `SELECT bomi.load_ai_task_context($1::uuid, $2::uuid, 'inventory', 1, 'business', $3::uuid, $4::jsonb)`,
    [
      abandonClaim.runId,
      abandonClaim.leaseToken,
      fx.businessA,
      JSON.stringify(abandonClaim.parameters),
    ],
    "context load with expired lease",
  );

  const abandonedSql = `SELECT bomi.record_ai_task_run_abandoned_attempt(
    $1::uuid, $2::int, $3, $4::int, $5::int, $6::int, $7::int, $8::numeric, $9::numeric
  ) AS recorded`;
  await workerExpectState(
    workerClient,
    runner,
    "22023",
    abandonedSql,
    [abandonClaim.runId, 0, "lease_lost", null, null, null, null, null, null],
    "abandoned attempt zero",
  );
  await workerExpectState(
    workerClient,
    runner,
    "42501",
    abandonedSql,
    [abandonClaim.runId, 999, "lease_lost", null, null, null, null, null, null],
    "abandoned attempt ahead of run attempt",
  );
  await workerExpectState(
    workerClient,
    runner,
    "23514",
    abandonedSql,
    [abandonClaim.runId, 1, "lease_lost", 10, 10, 20, null, null, null],
    "abandoned attempt invalid usage",
  );
  await workerExpectState(
    workerClient,
    runner,
    "22023",
    abandonedSql,
    [abandonClaim.runId, 1, "Bad Code!", null, null, null, null, null, null],
    "abandoned attempt invalid code",
  );
  await workerExpectState(
    workerClient,
    actors.admin,
    "42501",
    abandonedSql,
    [abandonClaim.runId, 1, "lease_lost", 400, 100, 0, 500, 0.0001, null],
    "abandoned attempt wrong actor",
  );
  await workerExpectState(
    workerClient,
    null,
    "42501",
    abandonedSql,
    [abandonClaim.runId, 1, "lease_lost", 400, 100, 0, 500, 0.0001, null],
    "abandoned attempt without context",
  );
  const abandonedRecorded = await asWorker(workerClient, runner, async () => {
    const result = await workerClient.query(abandonedSql, [
      abandonClaim.runId,
      1,
      "lease_lost",
      400,
      100,
      0,
      500,
      0.0001,
      null,
    ]);
    return result.rows[0].recorded;
  });
  assert(abandonedRecorded === true, "abandoned attempt was not recorded");
  const abandonedAgain = await asWorker(workerClient, runner, async () => {
    const result = await workerClient.query(abandonedSql, [
      abandonClaim.runId,
      1,
      "different_code",
      1,
      1,
      null,
      2,
      0.5,
      null,
    ]);
    return result.rows[0].recorded;
  });
  assert(abandonedAgain === true, "repeated abandoned attempt should no-op successfully");
  const abandonedRows = await asApp(client, runner, async () => {
    const result = await client.query(
      `SELECT attempt_number, status, error_code, retryable, input_tokens, output_tokens,
              cached_input_tokens, total_tokens, estimated_cost_usd, estimated_cost_status, context_manifest
       FROM public.ai_task_run_attempts WHERE run_id = $1`,
      [abandonRun.run_id],
    );
    return result.rows;
  });
  assert(
    abandonedRows.length === 1 &&
      abandonedRows[0].attempt_number === 1 &&
      abandonedRows[0].status === "failed" &&
      abandonedRows[0].error_code === "lease_lost" &&
      abandonedRows[0].retryable === false &&
      abandonedRows[0].input_tokens === 400 &&
      abandonedRows[0].output_tokens === 100 &&
      abandonedRows[0].cached_input_tokens === 0 &&
      abandonedRows[0].total_tokens === 500 &&
      Number(abandonedRows[0].estimated_cost_usd) === 0.0001 &&
      abandonedRows[0].estimated_cost_status === "complete" &&
      abandonedRows[0].context_manifest &&
      abandonedRows[0].context_manifest.totalSupplied === 0,
    "abandoned attempt accounting or no-op overwrite wrong",
  );

  // The expired running run is reclaimed as attempt 2 and can complete.
  const abandonClaim2 = await claimNextRun(workerClient, "disposable-worker-4", 30);
  assert(
    abandonClaim2 && abandonClaim2.runId === abandonRun.run_id,
    "expired run was not reclaimed",
  );
  assert(
    abandonClaim2.attempt === 2 && abandonClaim2.leaseToken !== abandonClaim.leaseToken,
    "reclaimed claim attempt/token wrong",
  );
  const abandonSupplied = tinySuppliedCitation(fx);
  const abandonCompleted = await completeRun(workerClient, runner, abandonClaim2, {
    output: tinyOutput(abandonSupplied[0].citationId),
    suppliedCitations: abandonSupplied,
    providerRequestId: "req-reclaimed",
    input: 500,
    outputTokens: 100,
    total: 600,
    estimatedCost: 0.0002,
    reportedCost: 0.00025,
  });
  assert(abandonCompleted === "succeeded", "reclaimed run completion failed");
  const reclaimedAttempts = await asApp(client, runner, async () => {
    const result = await client.query(
      `SELECT attempt_number, status, error_code FROM public.ai_task_run_attempts
       WHERE run_id = $1 ORDER BY attempt_number`,
      [abandonRun.run_id],
    );
    return result.rows;
  });
  assert(
    reclaimedAttempts.length === 2 &&
      reclaimedAttempts[0].status === "failed" &&
      reclaimedAttempts[0].error_code === "lease_lost" &&
      reclaimedAttempts[1].status === "succeeded",
    "reclaimed run attempts wrong",
  );

  // Expired running run with cancel request ends as cancelled, never reclaimed.
  const expiredCancel = await createRun(client, runner, {
    modelId: state.modelA,
    idempotencyKey: "idem-expired-cancel-0001",
    scopeId: fx.businessA,
  });
  state.runExpiredCancelId = expiredCancel.run_id;
  const expiredCancelClaim = await claimNextRun(workerClient, "disposable-worker-5", 30);
  assert(
    expiredCancelClaim && expiredCancelClaim.runId === expiredCancel.run_id,
    "expired-cancel run not claimed",
  );
  const expiredCancelStatus = await asApp(client, runner, async () => {
    const result = await client.query(`SELECT bomi.cancel_ai_task_run($1::uuid) AS status`, [
      expiredCancel.run_id,
    ]);
    return result.rows[0].status;
  });
  assert(expiredCancelStatus === "cancel_requested", "expired-cancel run cancel status wrong");
  await adjustRunAsOwner(
    client,
    expiredCancel.run_id,
    "lease_expires_at = now() - interval '1 minute'",
  );
  assert(
    (await claimNextRun(workerClient, "disposable-worker-5", 30)) === null,
    "cancelled expired run must not be claimed",
  );
  const expiredCancelRow = await asApp(client, runner, async () => {
    const result = await client.query(
      `SELECT status, error_code, completed_at FROM public.ai_task_runs WHERE id = $1`,
      [expiredCancel.run_id],
    );
    return result.rows[0];
  });
  assert(
    expiredCancelRow.status === "cancelled" &&
      expiredCancelRow.error_code === "cancelled" &&
      expiredCancelRow.completed_at !== null,
    "expired cancelled run final state wrong",
  );

  // Expired lease with exhausted attempts ends as failed lease_exhausted.
  const exhausted = await createRun(client, runner, {
    modelId: state.modelA,
    idempotencyKey: "idem-lease-exhausted-0001",
    scopeId: fx.businessA,
  });
  state.runLeaseExhaustedId = exhausted.run_id;
  const exhaustedClaim = await claimNextRun(workerClient, "disposable-worker-5", 30);
  assert(
    exhaustedClaim && exhaustedClaim.runId === exhausted.run_id,
    "lease-exhausted run not claimed",
  );
  await adjustRunAsOwner(
    client,
    exhausted.run_id,
    "attempt = 3, lease_expires_at = now() - interval '1 minute'",
  );
  assert(
    (await claimNextRun(workerClient, "disposable-worker-5", 30)) === null,
    "exhausted expired run was reclaimed",
  );
  const exhaustedRow = await asApp(client, runner, async () => {
    const result = await client.query(
      `SELECT status, error_code, error_retryable FROM public.ai_task_runs WHERE id = $1`,
      [exhausted.run_id],
    );
    return result.rows[0];
  });
  assert(
    exhaustedRow.status === "failed" &&
      exhaustedRow.error_code === "lease_exhausted" &&
      exhaustedRow.error_retryable === true,
    "exhausted expired lease state wrong",
  );

  // Module permission revoked after queue time blocks worker context load.
  const revokedPermRun = await createRun(client, actors.revokedUser, {
    modelId: state.modelA,
    idempotencyKey: "idem-revoked-perm-0001",
    scopeId: fx.businessA,
  });
  state.runRevokedPermId = revokedPermRun.run_id;
  const revokedPermClaim = await claimNextRun(workerClient, "disposable-worker-6", 30);
  assert(
    revokedPermClaim && revokedPermClaim.runId === revokedPermRun.run_id,
    "revoked-perm run not claimed",
  );
  const preRevokeContext = await asWorker(workerClient, actors.revokedUser, async () => {
    const result = await workerClient.query(
      `SELECT bomi.load_ai_task_context($1::uuid, $2::uuid, 'inventory', 1, 'business', $3::uuid, $4::jsonb) AS context`,
      [
        revokedPermClaim.runId,
        revokedPermClaim.leaseToken,
        fx.businessA,
        JSON.stringify(revokedPermClaim.parameters),
      ],
    );
    return result.rows[0].context;
  });
  assert(Array.isArray(preRevokeContext.queries), "pre-revocation context failed");
  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL session_replication_role = replica");
    await client.query(
      `UPDATE inventory_permission_grants SET status = 'revoked'
       WHERE tenant_id = $1 AND actor_user_account_id = $2 AND permission_id = $3 AND status = 'active'`,
      [fx.tenantA, fx.revokedUser, PERM.inventoryRead],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
  await workerExpectState(
    workerClient,
    actors.revokedUser,
    "42501",
    `SELECT bomi.load_ai_task_context($1::uuid, $2::uuid, 'inventory', 1, 'business', $3::uuid, $4::jsonb)`,
    [
      revokedPermClaim.runId,
      revokedPermClaim.leaseToken,
      fx.businessA,
      JSON.stringify(revokedPermClaim.parameters),
    ],
    "context load after module permission revoked",
  );
  const revokedCancel = await asApp(client, actors.revokedUser, async () => {
    const result = await client.query(`SELECT bomi.cancel_ai_task_run($1::uuid) AS status`, [
      revokedPermRun.run_id,
    ]);
    return result.rows[0].status;
  });
  assert(revokedCancel === "cancel_requested", "revoked-perm run cancellation wrong");
  const revokedSupplied = tinySuppliedCitation(fx);
  const revokedCancelled = await completeRun(workerClient, actors.revokedUser, revokedPermClaim, {
    output: tinyOutput(revokedSupplied[0].citationId),
    suppliedCitations: revokedSupplied,
    input: 10,
    outputTokens: 5,
    total: 15,
    estimatedCost: 0.000001,
  });
  assert(revokedCancelled === "cancelled", "revoked-perm run completion should cancel");
}

const completeSqlForTests = `SELECT bomi.complete_ai_task_run(
  $1::uuid, $2::uuid, $3::jsonb, $4::jsonb, $5, $6::int, $7::int, $8::int, $9::int,
  $10::numeric, $11::numeric
) AS resulting_status`;

const SAFE_TABLES = [
  "ai_provider_connections",
  "ai_executable_model",
  "ai_task_runs",
  "ai_task_run_attempts",
  "ai_task_run_citations",
  "ai_task_run_reviews",
].map((name) => (name === "ai_executable_model" ? "ai_executable_models" : name));

async function safeCounts(client, actor) {
  return asApp(client, actor, async () => {
    const counts = {};
    for (const table of SAFE_TABLES) {
      const result = await client.query(`SELECT count(*)::int AS count FROM public.${table}`);
      counts[table] = result.rows[0].count;
    }
    return counts;
  });
}

async function runRlsAndReviewScenarios(client, actors, fx, state) {
  const admin = actors.admin;
  const runner = actors.runner;
  const reviewer = actors.reviewer;
  const reviewerOnly = actors.reviewerOnly;
  const reader = actors.reader;

  const noneCounts = await safeCounts(client, actors.none);
  for (const table of SAFE_TABLES) {
    assert(noneCounts[table] === 0, `no-grant actor can see ${table}`);
  }
  const readerCounts = await safeCounts(client, reader);
  assert(
    readerCounts.ai_provider_connections >= 2,
    "ai.read actor cannot see provider connections",
  );
  assert(readerCounts.ai_executable_models >= 2, "ai.read actor cannot see executable models");
  assert(readerCounts.ai_task_runs >= 5, "ai.read actor cannot see task runs");
  assert(readerCounts.ai_task_run_attempts >= 5, "ai.read actor cannot see task attempts");
  assert(readerCounts.ai_task_run_citations >= 3, "ai.read actor cannot see citations");
  assert(readerCounts.ai_task_run_reviews === 0, "fresh RLS review count should be zero");

  const runnerCounts = await safeCounts(client, runner);
  assert(
    runnerCounts.ai_task_runs >= 5 && runnerCounts.ai_task_run_citations >= 3,
    "run actor visibility wrong",
  );
  const reviewerCounts = await safeCounts(client, reviewerOnly);
  assert(
    reviewerCounts.ai_provider_connections >= 2 &&
      reviewerCounts.ai_executable_models >= 2 &&
      reviewerCounts.ai_task_runs >= 5 &&
      reviewerCounts.ai_task_run_attempts >= 5 &&
      reviewerCounts.ai_task_run_citations >= 3,
    "review-only actor cannot read safe run metadata",
  );

  // Direct application reads of credentials and writes are always denied.
  for (const actor of [admin, runner, reviewerOnly, reader]) {
    await asApp(client, actor, async () => {
      await expectSqlState(
        client,
        "42501",
        `SELECT * FROM public.ai_provider_credentials LIMIT 1`,
        [],
        "bomi_app direct credential read",
      );
      await expectSqlState(
        client,
        "42501",
        `SELECT lease_token FROM public.ai_task_runs LIMIT 1`,
        [],
        "bomi_app lease column read",
      );
    });
  }
  await asApp(client, admin, async () => {
    await expectSqlState(
      client,
      "42501",
      `INSERT INTO public.ai_task_runs (
         tenant_id, task_key, model_id, connection_id, idempotency_key,
         scope_type, scope_id, requested_by_user_account_id, owner_user_account_id
       ) VALUES (
         gen_random_uuid(), 'inventory', gen_random_uuid(), gen_random_uuid(),
         'idempotency-direct', 'business', gen_random_uuid(), gen_random_uuid(), gen_random_uuid()
       )`,
      [],
      "bomi_app direct task run insert",
    );
    await expectSqlState(
      client,
      "42501",
      `UPDATE public.ai_task_runs SET status = 'cancelled'`,
      [],
      "bomi_app direct task run update",
    );
    await expectSqlState(
      client,
      "42501",
      `DELETE FROM public.ai_task_runs`,
      [],
      "bomi_app direct task run delete",
    );
    await expectSqlState(
      client,
      "42501",
      `INSERT INTO public.ai_provider_connections (
         tenant_id, name, provider_key, ownership, endpoint_url, model_allowlist,
         scope_type, scope_id, owner_user_account_id
       ) VALUES (
         gen_random_uuid(), 'Direct', 'openrouter', 'business_owned',
         'https://openrouter.ai/api/v1', ARRAY['m'], 'business', gen_random_uuid(), gen_random_uuid()
       )`,
      [],
      "bomi_app direct provider connection insert",
    );
    await expectSqlState(
      client,
      "42501",
      `SELECT bomi.ai_task_validate_usage(1, 1, null, 2, 0.1, null)`,
      [],
      "bomi_app cannot execute internal helper",
    );
  });
  await expectAppRpcState(
    client,
    reviewerOnly,
    "42501",
    CREATE_CONNECTION_SQL,
    connectionParams(fx, { name: "Reviewer must not create" }),
    "review-only actor cannot manage providers",
  );
  await expectAppRpcState(
    client,
    reviewerOnly,
    "42501",
    CREATE_RUN_SQL,
    [
      "inventory",
      1,
      state.modelA,
      "idem-reviewer-cannot-run-01",
      JSON.stringify({ periodDays: 30, maxRecords: 2 }),
      "business",
      fx.businessA,
    ],
    "review-only actor cannot run tasks",
  );

  // Review validation and human-review provenance.
  const runOwnReviewId = state.runOwnReviewId;
  await expectAppRpcState(
    client,
    reviewerOnly,
    "23514",
    `SELECT bomi.review_ai_task_run($1::uuid, $2, $3)`,
    [runOwnReviewId, "approve", "Not a valid decision"],
    "review invalid decision",
  );
  await expectAppRpcState(
    client,
    reviewerOnly,
    "23514",
    `SELECT bomi.review_ai_task_run($1::uuid, $2, $3)`,
    [runOwnReviewId, "accepted", "   "],
    "review blank conclusion",
  );
  await expectAppRpcState(
    client,
    reviewerOnly,
    "23514",
    `SELECT bomi.review_ai_task_run($1::uuid, $2, $3)`,
    [runOwnReviewId, "accepted", "x".repeat(5001)],
    "review conclusion too long",
  );
  await expectAppRpcState(
    client,
    reviewer,
    "42501",
    `SELECT bomi.review_ai_task_run($1::uuid, $2, $3)`,
    [runOwnReviewId, "accepted", "Self review must be denied"],
    "requester cannot review own output",
  );
  await expectAppRpcState(
    client,
    admin,
    "42501",
    `SELECT bomi.review_ai_task_run($1::uuid, $2, $3)`,
    [state.runRunnerId, "accepted", "No review permission"],
    "provider manager cannot review without review permission",
  );
  await expectAppRpcState(
    client,
    runner,
    "42501",
    `SELECT bomi.review_ai_task_run($1::uuid, $2, $3)`,
    [state.runRunnerId, "accepted", "No review permission"],
    "runner cannot review without review permission",
  );
  await expectAppRpcState(
    client,
    reviewerOnly,
    "23514",
    `SELECT bomi.review_ai_task_run($1::uuid, $2, $3)`,
    [state.runRetryId, "rejected", "Failed runs cannot be reviewed"],
    "review failed run",
  );
  await expectAppRpcState(
    client,
    reviewerOnly,
    "42501",
    `SELECT bomi.review_ai_task_run($1::uuid, $2, $3)`,
    [randomUUID(), "accepted", "Unknown run"],
    "review unknown run",
  );

  const reviewId = await asApp(client, reviewerOnly, async () => {
    const result = await client.query(
      `SELECT bomi.review_ai_task_run($1::uuid, 'accepted_with_changes', '  Human reviewer confirmed the cited records.  ') AS id`,
      [runOwnReviewId],
    );
    return result.rows[0].id;
  });
  assert(typeof reviewId === "string", "valid review did not return an id");
  state.reviewId = reviewId;

  const reviewRows = await asApp(client, reviewerOnly, async () => {
    const result = await client.query(
      `SELECT id, run_id, decision, conclusion, provenance, scope_type, scope_id, owner_user_account_id
       FROM public.ai_task_run_reviews`,
    );
    return result.rows;
  });
  assert(
    reviewRows.length === 1 &&
      reviewRows[0].id === reviewId &&
      reviewRows[0].run_id === runOwnReviewId &&
      reviewRows[0].decision === "accepted_with_changes" &&
      reviewRows[0].conclusion === "Human reviewer confirmed the cited records." &&
      reviewRows[0].provenance === "human_reviewed_ai" &&
      reviewRows[0].owner_user_account_id === fx.reviewerOnly,
    "human review row wrong",
  );
  await expectAppRpcState(
    client,
    reviewerOnly,
    "23505",
    `SELECT bomi.review_ai_task_run($1::uuid, 'accepted', 'Second review')`,
    [runOwnReviewId],
    "duplicate review for one run",
  );
  const noneReviewCount = await safeCounts(client, actors.none);
  assert(noneReviewCount.ai_task_run_reviews === 0, "no-grant actor can see reviews");
  const runnerReviewCount = await safeCounts(client, runner);
  assert(runnerReviewCount.ai_task_run_reviews === 1, "run actor cannot see review metadata");
  const readerReviewCount = await safeCounts(client, reader);
  assert(readerReviewCount.ai_task_run_reviews === 1, "ai.read actor cannot see review metadata");

  // Reviewer sees the succeeded run and citations it reviews, but not the row
  // of another tenant once created (checked in the tenant B scenario).
  const reviewerRuns = await asApp(client, reviewerOnly, async () => {
    const result = await client.query(
      `SELECT id, status FROM public.ai_task_runs WHERE id = ANY($1::uuid[])`,
      [[state.runRunnerId, runOwnReviewId, state.runRetryId]],
    );
    return result.rows;
  });
  assert(
    reviewerRuns.length === 3 &&
      reviewerRuns.find((row) => row.id === runOwnReviewId)?.status === "succeeded" &&
      reviewerRuns.find((row) => row.id === state.runRetryId)?.status === "failed",
    "reviewer run visibility wrong",
  );
}

async function runTenantBScenarios(client, workerClient, actors, fx, state) {
  const tenantBActor = actors.tenantBUser;
  const tenantBConnectionId = await asApp(client, tenantBActor, async () => {
    const result = await client.query(
      CREATE_CONNECTION_SQL,
      connectionParams(fx, {
        name: "Tenant B provider",
        endpointUrl: "https://openrouter.ai/api/v1",
        modelAllowlist: ["tenant-b-model"],
        scopeId: fx.businessB,
      }),
    );
    return result.rows[0].id;
  });
  const tenantBModelId = await asApp(client, tenantBActor, async () => {
    const result = await client.query(CREATE_MODEL_SQL, [
      tenantBConnectionId,
      "tenant-b-model",
      "Tenant B model",
      ["structured_output", "analysis", "citations"],
      128000,
      4096,
      0.1,
      0.2,
    ]);
    return result.rows[0].id;
  });
  const tenantBRun = await createRun(client, tenantBActor, {
    modelId: tenantBModelId,
    idempotencyKey: "idem-tenant-b-run-0001",
    scopeId: fx.businessB,
  });
  assert(tenantBRun.was_created === true, "tenant B run was not queued");
  state.tenantBRunId = tenantBRun.run_id;

  // Tenant-scoped RLS isolation in both directions.
  const tenantBCounts = await safeCounts(client, tenantBActor);
  assert(
    tenantBCounts.ai_provider_connections === 1 &&
      tenantBCounts.ai_executable_models === 1 &&
      tenantBCounts.ai_task_runs === 1 &&
      tenantBCounts.ai_task_run_attempts === 0 &&
      tenantBCounts.ai_task_run_citations === 0 &&
      tenantBCounts.ai_task_run_reviews === 0,
    "tenant B isolation counts wrong",
  );
  for (const [label, actor, otherTenant] of [
    ["tenant A admin sees tenant B", actors.admin, fx.tenantB],
    ["tenant B user sees tenant A", tenantBActor, fx.tenantA],
  ]) {
    for (const table of [
      "ai_provider_connections",
      "ai_executable_models",
      "ai_task_runs",
      "ai_task_run_citations",
      "ai_task_run_reviews",
    ]) {
      const count = await asApp(client, actor, async () => {
        const result = await client.query(
          `SELECT count(*)::int AS count FROM public.${table} WHERE tenant_id = $1`,
          [otherTenant],
        );
        return result.rows[0].count;
      });
      assert(count === 0, `${label}: ${table}`);
    }
  }
  await asApp(client, tenantBActor, async () => {
    await expectSqlState(
      client,
      "42501",
      `SELECT * FROM public.ai_provider_credentials LIMIT 1`,
      [],
      "tenant B app direct credential read",
    );
  });

  // Worker claims tenant B run and processes with tenant B context only.
  const tenantBClaim = await claimNextRun(workerClient, "disposable-worker-b", 30);
  assert(tenantBClaim && tenantBClaim.runId === tenantBRun.run_id, "tenant B run not claimed");
  assert(
    tenantBClaim.tenantId === fx.tenantB &&
      tenantBClaim.ownerUserAccountId === fx.tenantBUser &&
      tenantBClaim.scopeId === fx.businessB &&
      tenantBClaim.modelId === tenantBModelId,
    "tenant B claim metadata wrong",
  );
  const tenantBContext = await asWorker(workerClient, tenantBActor, async () => {
    const result = await workerClient.query(
      `SELECT bomi.load_ai_task_context($1::uuid, $2::uuid, 'inventory', 1, 'business', $3::uuid, $4::jsonb) AS context`,
      [
        tenantBClaim.runId,
        tenantBClaim.leaseToken,
        fx.businessB,
        JSON.stringify(tenantBClaim.parameters),
      ],
    );
    return result.rows[0].context;
  });
  assert(
    tenantBContext.scopeId === fx.businessB &&
      tenantBContext.queries.length === 4 &&
      tenantBContext.queries.every((query) => query.rows.length === 0),
    "tenant B context leaked tenant A rows or was malformed",
  );
  const tenantBTarget = await asWorker(workerClient, tenantBActor, async () => {
    const result = await workerClient.query(
      `SELECT bomi.read_ai_execution_target($1::uuid, 'business', $2::uuid) AS target`,
      [tenantBModelId, fx.businessB],
    );
    return result.rows[0].target;
  });
  assert(
    tenantBTarget &&
      tenantBTarget.model_id === tenantBModelId &&
      tenantBTarget.connection_id === tenantBConnectionId &&
      tenantBTarget.model_key === "tenant-b-model",
    "tenant B execution target wrong",
  );
  // Cross-tenant worker context cannot load or target tenant B.
  await workerExpectState(
    workerClient,
    actors.admin,
    "42501",
    `SELECT bomi.load_ai_task_context($1::uuid, $2::uuid, 'inventory', 1, 'business', $3::uuid, $4::jsonb)`,
    [
      tenantBClaim.runId,
      tenantBClaim.leaseToken,
      fx.businessB,
      JSON.stringify(tenantBClaim.parameters),
    ],
    "tenant A context cannot load tenant B run",
  );
  const crossTenantTarget = await asWorker(workerClient, actors.admin, async () => {
    const result = await workerClient.query(
      `SELECT bomi.read_ai_execution_target($1::uuid, 'business', $2::uuid) AS target`,
      [tenantBModelId, fx.businessA],
    );
    return result.rows[0].target;
  });
  assert(crossTenantTarget === null, "tenant A context must not read tenant B model");
  const tenantBManifest = {
    taskKey: "inventory",
    taskVersion: 1,
    scopeType: "business",
    scopeId: fx.businessB,
    periodDays: tenantBClaim.parameters.periodDays,
    generatedAt: new Date().toISOString(),
    totalSupplied: 0,
    truncated: false,
    queries: [
      { key: "inventory_item", count: 0 },
      { key: "inventory_location", count: 0 },
      { key: "inventory_movement", count: 0 },
      { key: "inventory_count", count: 0 },
    ],
  };
  assert(
    (await recordManifest(workerClient, tenantBActor, tenantBClaim, tenantBManifest)) === true,
    "tenant B manifest not recorded",
  );
  const tenantBOutcome = await failRun(workerClient, tenantBActor, tenantBClaim, {
    code: "provider_network_error",
    retryable: false,
    input: 10,
    outputTokens: 5,
    total: 15,
    estimatedCost: 0.00001,
  });
  assert(tenantBOutcome === "failed", `tenant B failure returned ${tenantBOutcome}`);
  const tenantBRunRow = await asApp(client, tenantBActor, async () => {
    const result = await client.query(
      `SELECT status, error_code, input_tokens, output_tokens, estimated_cost_status, context_manifest
       FROM public.ai_task_runs WHERE id = $1`,
      [tenantBRun.run_id],
    );
    return result.rows[0];
  });
  assert(
    tenantBRunRow.status === "failed" &&
      tenantBRunRow.error_code === "provider_network_error" &&
      tenantBRunRow.input_tokens === 10 &&
      tenantBRunRow.estimated_cost_status === "complete" &&
      tenantBRunRow.context_manifest &&
      tenantBRunRow.context_manifest.scopeId === fx.businessB,
    "tenant B run failure accounting wrong",
  );
  // The tenant B attempt is visible to tenant B and never to tenant A.
  const tenantBAttempts = await safeCounts(client, tenantBActor);
  assert(tenantBAttempts.ai_task_run_attempts === 1, "tenant B attempt not visible to tenant B");
  const tenantAAttemptCountForB = await asApp(client, actors.admin, async () => {
    const result = await client.query(
      `SELECT count(*)::int AS count FROM public.ai_task_run_attempts WHERE run_id = $1`,
      [tenantBRun.run_id],
    );
    return result.rows[0].count;
  });
  assert(tenantAAttemptCountForB === 0, "tenant A can see tenant B attempt");
  const tenantBReviewCountAfter = await safeCounts(client, actors.reviewerOnly);
  assert(tenantBReviewCountAfter.ai_task_run_reviews === 1, "review count changed unexpectedly");
}

async function runDisposableScenarios(client, workerClient, fx) {
  const actors = {
    admin: { tenantId: fx.tenantA, userAccountId: fx.admin },
    runner: { tenantId: fx.tenantA, userAccountId: fx.runner },
    reviewer: { tenantId: fx.tenantA, userAccountId: fx.reviewer },
    reviewerOnly: { tenantId: fx.tenantA, userAccountId: fx.reviewerOnly },
    moduleMissing: { tenantId: fx.tenantA, userAccountId: fx.moduleMissing },
    reader: { tenantId: fx.tenantA, userAccountId: fx.reader },
    revokedUser: { tenantId: fx.tenantA, userAccountId: fx.revokedUser },
    none: { tenantId: fx.tenantA, userAccountId: fx.none },
    tenantBUser: { tenantId: fx.tenantB, userAccountId: fx.tenantBUser },
  };
  const state = {};
  await runAppProviderScenarios(client, actors, fx, state);
  await runQueueScenarios(client, actors, fx, state);
  await runWorkerClaimAndCompletion(client, workerClient, actors, fx, state);
  await runAdditionalWorkerScenarios(client, workerClient, actors, fx, state);
  await runRlsAndReviewScenarios(client, actors, fx, state);
  await runTenantBScenarios(client, workerClient, actors, fx, state);
  return state;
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
    "--tmpfs",
    "/var/lib/postgresql/data:rw,size=256m",
    "-p",
    `127.0.0.1:${hostPort}:5432`,
    "postgres:16-alpine",
  ]);
  let workerClient;
  try {
    await waitForDatabase();
    await recreateDatabase();
    const client = new Client({ connectionString: databaseUrl });
    await client.connect();
    try {
      await applyReviewedSqlBaseline(client);
      for (const relativePath of [
        "database/migrations/0030_storefront_commerce_foundation.sql",
        "database/functions/004_storefront_commerce.sql",
        "database/policies/027_storefront_commerce_rls.sql",
        "database/migrations/0068_inventory_archive_and_sku.sql",
      ]) {
        await client.query(readFileSync(path.join(root, relativePath), "utf8"));
      }
      await verifyHardenedRoleAttributes(client, "bomi_app");
      await verifyHardenedRoleAttributes(client, "bomi_login");

      // Operator-provisioned worker login must exist before the migration so the
      // migration itself validates attributes and normalises its membership.
      await client.query(
        `CREATE ROLE bomi_ai_task_worker_login
           LOGIN PASSWORD '${workerPassword}'
           NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION`,
      );
      for (const relativePath of [
        "database/migrations/0074_ai_provider_infrastructure.sql",
        "database/policies/038_ai_provider_infrastructure_rls.sql",
      ]) {
        await client.query(readFileSync(path.join(root, relativePath), "utf8"));
      }

      const permissions = await client.query(
        `SELECT id::text AS id, code FROM permissions
         WHERE id IN ('11111111-1111-4111-8111-111111111199', '11111111-1111-4111-8111-111111111200')
         ORDER BY id`,
      );
      assert(permissions.rows.length === 2, "new permissions 199/200 were not inserted uniquely");
      assert(
        permissions.rows[0].code === "ai.manage_providers" &&
          permissions.rows[1].code === "ai.run_task",
        "new permission codes do not match",
      );

      await assertRoleAndPrivileges(client);
      const fx = await seedFixtures(client);
      workerClient = new Client({ connectionString: workerUrl });
      await workerClient.connect();
      await runDisposableScenarios(client, workerClient, fx);

      console.log("PASS disposable AI provider infrastructure SQL verification");
    } finally {
      await client.end();
    }
  } finally {
    if (workerClient) {
      try {
        await workerClient.end();
      } catch {
        // ignore
      }
    }
    stopContainer();
  }
}

main().catch((error) => {
  console.error(error);
  stopContainer();
  process.exit(1);
});
