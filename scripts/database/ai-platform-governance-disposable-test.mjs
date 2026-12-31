#!/usr/bin/env node
// Disposable SQL verification for the prepared, unapplied AI platform governance
// migration (0075) and RLS policy (039). Uses a local throwaway Docker Postgres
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
const container = "bomi-ai-governance-verify";
const hostPort = 54347;
const databaseName = "bomi_ai_governance_verify";
const adminUrl = `postgresql://postgres:postgres@127.0.0.1:${hostPort}/postgres`;
const databaseUrl = `postgresql://postgres:postgres@127.0.0.1:${hostPort}/${databaseName}`;
const workerPassword = "disposable-worker-password";
const workerUrl = `postgresql://bomi_ai_task_worker_login:${workerPassword}@127.0.0.1:${hostPort}/${databaseName}`;

const PERM = {
  manageProviders: "11111111-1111-4111-8111-111111111199",
  runTask: "11111111-1111-4111-8111-111111111200",
  testProviders: "11111111-1111-4111-8111-111111111201",
  manageBudgets: "11111111-1111-4111-8111-111111111202",
  manageSchedules: "11111111-1111-4111-8111-111111111203",
  submitWorkflow: "11111111-1111-4111-8111-111111111204",
  viewUsage: "11111111-1111-4111-8111-111111111205",
  aiRead: "11111111-1111-4111-8111-111111111155",
  reviewOutput: "11111111-1111-4111-8111-111111111157",
  inventoryRead: "11111111-1111-4111-8111-111111111135",
  workflowRead: "11111111-1111-4111-8111-111111111116",
  workflowSubmit: "11111111-1111-4111-8111-111111111117",
  workflowApprove: "11111111-1111-4111-8111-111111111118",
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

async function asRole(client, role, actor, fn) {
  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL ROLE " + role);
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

const asApp = (client, actor, fn) => asRole(client, "bomi_app", actor, fn);
const asWorker = (client, actor, fn) => asRole(client, "bomi_ai_task_worker", actor, fn);

async function assertSchemaAndPrivileges(client) {
  const newPermissions = await client.query(
    `SELECT id::text AS id, code FROM permissions
     WHERE code = ANY($1::text[]) ORDER BY code`,
    [
      [
        "ai.test_providers",
        "ai.manage_budgets",
        "ai.manage_schedules",
        "ai.submit_workflow",
        "ai.view_usage",
      ],
    ],
  );
  assert(newPermissions.rows.length === 5, "new AI permissions were not inserted uniquely");

  const tables = [
    "ai_provider_connection_tests",
    "ai_default_models",
    "ai_usage_budgets",
    "ai_analysis_schedules",
    "ai_analysis_schedule_runs",
    "ai_finding_workflow_links",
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
    for (const role of ["bomi_ai_task_worker", "bomi_ai_task_worker_login"]) {
      const result = await client.query(`SELECT has_table_privilege($1, $2, 'SELECT') AS allowed`, [
        role,
        `public.${table}`,
      ]);
      assert(result.rows[0].allowed === false, `${role} must have no ${table} privileges`);
    }
    const policies = await client.query(
      `SELECT cmd FROM pg_policies WHERE schemaname = 'public' AND tablename = $1`,
      [table],
    );
    assert(policies.rows.length === 1, `${table}: expected one SELECT policy`);
    assert(policies.rows[0].cmd === "SELECT", `${table}: policy must be SELECT only`);
  }

  const appFunctions = [
    "bomi.set_ai_default_model(uuid)",
    "bomi.record_ai_provider_connection_test(uuid,uuid,text,integer,text)",
    "bomi.create_ai_usage_budget(uuid,text,text,uuid,numeric,integer,text)",
    "bomi.update_ai_usage_budget(uuid,text,numeric,integer,text)",
    "bomi.create_ai_analysis_schedule(uuid,text,text,uuid,text,uuid,jsonb,text,timestamptz)",
    "bomi.update_ai_analysis_schedule_status(uuid,text)",
    "bomi.run_ai_analysis_schedule(uuid,timestamptz)",
    "bomi.create_ai_finding_workflow_task(uuid,integer,text)",
    "bomi.create_ai_task_run(text,integer,uuid,text,jsonb,text,uuid)",
    "bomi.read_ai_usage_summary(text,uuid)",
    "bomi.list_ai_usage_budget_progress(text,uuid)",
  ];
  const workerFunctions = ["bomi.read_ai_connection_test_target(uuid,uuid)"];
  const helperFunctions = ["bomi.assert_ai_usage_budget_available(text,uuid)"];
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
    assert(access.app_allowed === false, `bomi_app must not execute ${signature}`);
    assert(access.worker_allowed === true, `worker cannot execute ${signature}`);
    assert(access.login_allowed === false, `worker login must not inherit ${signature}`);
  }
  for (const signature of helperFunctions) {
    const access = await functionAccess(signature);
    assert(access.present === true, `function missing: ${signature}`);
    assert(access.app_allowed === false, `bomi_app must not execute helper ${signature}`);
    assert(access.worker_allowed === false, `worker must not execute helper ${signature}`);
  }

  // Credential table remains deny-all to bomi_app.
  const credentialAccess = await client.query(
    `SELECT has_table_privilege('bomi_app', 'public.ai_provider_credentials', 'SELECT') AS allowed`,
  );
  assert(credentialAccess.rows[0].allowed === false, "credentials must remain deny-all");

  // Usage summary has no output/citation/secret columns.
  const summaryColumns = (
    await client.query(
      `SELECT a.attname AS column_name
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       JOIN pg_type t ON t.oid = p.prorettype
       LEFT JOIN pg_attribute a ON a.attrelid = t.typrelid AND a.attnum > 0
       WHERE n.nspname = 'bomi' AND p.proname = 'read_ai_usage_summary'
       ORDER BY a.attnum`,
    )
  ).rows.map((row) => row.column_name);
  for (const forbidden of ["output", "record", "ciphertext", "iv", "tag", "prompt"]) {
    assert(!summaryColumns.includes(forbidden), `usage summary must not expose ${forbidden}`);
  }
}

async function seedFixtures(client) {
  const id = () => randomUUID();
  const fx = {
    tenantA: id(),
    tenantB: id(),
    admin: id(),
    reviewer: id(),
    restricted: id(),
    tenantBUser: id(),
    legalEntityA: id(),
    businessA: id(),
    businessA2: id(),
    legalEntityB: id(),
    businessB: id(),
    inventoryItem: id(),
  };
  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL session_replication_role = replica");
    await client.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES
       ($1, 'Disposable Governance Tenant A', 'active'),
       ($2, 'Disposable Governance Tenant B', 'active')`,
      [fx.tenantA, fx.tenantB],
    );
    for (const userId of [fx.admin, fx.reviewer, fx.restricted]) {
      await client.query(`INSERT INTO user_accounts (id, status) VALUES ($1, 'active')`, [userId]);
      await client.query(
        `INSERT INTO tenant_memberships (id, tenant_id, user_account_id, status)
         VALUES ($1, $2, $3, 'active')`,
        [id(), fx.tenantA, userId],
      );
    }
    await client.query(`INSERT INTO user_accounts (id, status) VALUES ($1, 'active')`, [
      fx.tenantBUser,
    ]);
    await client.query(
      `INSERT INTO tenant_memberships (id, tenant_id, user_account_id, status)
       VALUES ($1, $2, $3, 'active')`,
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
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'Business A2', 'active', $4)`,
      [fx.businessA2, fx.tenantA, fx.legalEntityA, fx.admin],
    );
    await client.query(
      `INSERT INTO inventory_items (id, tenant_id, name, sku, scope_type, scope_id, owner_user_account_id)
       VALUES ($1, $2, 'Flour', 'FLOUR-GOV', 'business', $3, $4)`,
      [fx.inventoryItem, fx.tenantA, fx.businessA, fx.admin],
    );

    async function grantAi(actor, permissionId, scopeType, scopeId, tenantId = fx.tenantA) {
      await client.query(
        `INSERT INTO ai_permission_grants
           (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, $3, $4, $5, 'active', $6)`,
        [tenantId, actor, permissionId, scopeType, scopeId, fx.admin],
      );
    }
    for (const permissionId of [
      PERM.manageProviders,
      PERM.runTask,
      PERM.testProviders,
      PERM.manageBudgets,
      PERM.manageSchedules,
      PERM.submitWorkflow,
      PERM.viewUsage,
      PERM.aiRead,
    ]) {
      await grantAi(fx.admin, permissionId, "business", fx.businessA);
    }
    await grantAi(fx.admin, PERM.manageProviders, "business", fx.businessA2);
    await grantAi(fx.admin, PERM.manageSchedules, "business", fx.businessA2);
    await grantAi(fx.admin, PERM.runTask, "business", fx.businessA2);
    await grantAi(fx.admin, PERM.manageBudgets, "business", fx.businessA2);
    await grantAi(fx.reviewer, PERM.reviewOutput, "business", fx.businessA);
    await grantAi(fx.reviewer, PERM.viewUsage, "business", fx.businessA);
    await grantAi(fx.restricted, PERM.aiRead, "business", fx.businessA);

    const auditReadPermissionId = (
      await client.query(`SELECT id FROM permissions WHERE code = 'audit.read' LIMIT 1`)
    ).rows[0]?.id;
    assert(auditReadPermissionId, "audit.read permission must exist in reviewed baseline");
    await client.query(
      `INSERT INTO evidence_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'tenant', NULL, 'active', $2)`,
      [fx.tenantA, fx.admin, auditReadPermissionId],
    );

    await client.query(
      `INSERT INTO inventory_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES
         ($1, $2, $3, 'business', $4, 'active', $2),
         ($1, $2, $3, 'business', $5, 'active', $2)`,
      [fx.tenantA, fx.admin, PERM.inventoryRead, fx.businessA, fx.businessA2],
    );
    for (const permissionId of [PERM.workflowRead, PERM.workflowSubmit, PERM.workflowApprove]) {
      await client.query(
        `INSERT INTO workflow_permission_grants
           (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
        [fx.tenantA, fx.admin, permissionId, fx.businessA],
      );
    }
    await client.query(
      `INSERT INTO workflow_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $5)`,
      [fx.tenantA, fx.reviewer, PERM.workflowRead, fx.businessA, fx.admin],
    );
    await client.query(
      `INSERT INTO workflow_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $5)`,
      [fx.tenantA, fx.reviewer, PERM.workflowApprove, fx.businessA, fx.admin],
    );

    for (const permissionId of [
      PERM.manageProviders,
      PERM.runTask,
      PERM.testProviders,
      PERM.manageBudgets,
      PERM.manageSchedules,
      PERM.viewUsage,
      PERM.aiRead,
    ]) {
      await grantAi(fx.tenantBUser, permissionId, "business", fx.businessB, fx.tenantB);
    }
    await client.query("SET LOCAL session_replication_role = origin");
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
  return fx;
}

const CRED = {
  ciphertext: "Y2lwaGVydGV4dC1vbmU=",
  iv: "dGVzdGl2MTIzNDU2Nzg=",
  tag: "dGVzdHRhZzEyMzQ1Njc4OTAx",
  keyVersion: 1,
  fingerprint: "0123456789abcdef",
};

async function createConnectionAndModel(client, actor, fx, scopeId = fx.businessA) {
  return asApp(client, actor, async () => {
    const connection = await client.query(
      `SELECT bomi.create_ai_provider_connection(
         $1::uuid, $2, $3, 'business_owned', $4, $5::text[], '{}'::jsonb,
         'business', $6::uuid, $7, $8, $9, $10::int, $11
       ) AS id`,
      [
        randomUUID(),
        "Governance synthetic connection",
        "openrouter",
        "https://openrouter.ai/api/v1",
        ["openai/gpt-4o-mini"],
        scopeId,
        CRED.ciphertext,
        CRED.iv,
        CRED.tag,
        CRED.keyVersion,
        CRED.fingerprint,
      ],
    );
    const connectionId = connection.rows[0].id;
    const model = await client.query(
      `SELECT bomi.create_ai_executable_model(
         $1::uuid, 'openai/gpt-4o-mini', 'GPT-4o mini synthetic',
         ARRAY['structured_output','analysis','citations']::text[],
         128000, 6000, 0.15, 0.60
       ) AS id`,
      [connectionId],
    );
    return { connectionId, modelId: model.rows[0].id };
  });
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
      await client.query(
        `CREATE ROLE bomi_ai_task_worker_login
           LOGIN PASSWORD '${workerPassword}'
           NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION`,
      );
      for (const relativePath of [
        "database/migrations/0074_ai_provider_infrastructure.sql",
        "database/policies/038_ai_provider_infrastructure_rls.sql",
        "database/migrations/0075_ai_platform_governance.sql",
        "database/migrations/0076_ai_schedule_catchup_clamp.sql",
        "database/policies/039_ai_platform_governance_rls.sql",
      ]) {
        await client.query(readFileSync(path.join(root, relativePath), "utf8"));
      }

      await assertSchemaAndPrivileges(client);
      const fx = await seedFixtures(client);
      workerClient = new Client({ connectionString: workerUrl });
      await workerClient.connect();
      await runScenarios(client, workerClient, fx);

      console.log("PASS disposable AI platform governance SQL verification");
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

async function runScenarios(client, workerClient, fx) {
  const admin = { tenantId: fx.tenantA, userAccountId: fx.admin };
  const reviewer = { tenantId: fx.tenantA, userAccountId: fx.reviewer };
  const restricted = { tenantId: fx.tenantA, userAccountId: fx.restricted };
  const tenantBUser = { tenantId: fx.tenantB, userAccountId: fx.tenantBUser };

  const { connectionId, modelId } = await createConnectionAndModel(client, admin, fx);
  const nodeA2 = await createConnectionAndModel(client, admin, fx, fx.businessA2);

  // Default model: requires manage_providers at exact node.
  await asApp(client, admin, async () => {
    await client.query(`SELECT bomi.set_ai_default_model($1::uuid)`, [modelId]);
  });
  await asApp(client, restricted, async () => {
    await expectSqlState(
      client,
      "42501",
      `SELECT bomi.set_ai_default_model($1::uuid)`,
      [modelId],
      "restricted cannot set default model",
    );
  });

  // Provider connection test target is worker-only; app role is denied.
  await asApp(client, admin, async () => {
    await expectSqlState(
      client,
      "42501",
      `SELECT bomi.read_ai_connection_test_target($1::uuid, $2::uuid)`,
      [connectionId, modelId],
      "bomi_app cannot read provider test target",
    );
  });
  const target = await asWorker(workerClient, admin, async () => {
    const result = await workerClient.query(
      `SELECT bomi.read_ai_connection_test_target($1::uuid, $2::uuid) AS target`,
      [connectionId, modelId],
    );
    return result.rows[0].target;
  });
  assert(target && target.connection_id === connectionId, "worker provider test target missing");
  assert(target.credential?.ciphertext === CRED.ciphertext, "worker target missing credential");

  await asWorker(workerClient, restricted, async () => {
    await expectSqlState(
      workerClient,
      "42501",
      `SELECT bomi.read_ai_connection_test_target($1::uuid, $2::uuid)`,
      [connectionId, modelId],
      "restricted worker context cannot read test target",
    );
  });

  // Record provider test outcome.
  await asApp(client, admin, async () => {
    await client.query(
      `SELECT bomi.record_ai_provider_connection_test($1::uuid, $2::uuid, 'succeeded', 412, NULL)`,
      [connectionId, modelId],
    );
    const listed = await client.query(
      `SELECT status, latency_ms FROM ai_provider_connection_tests WHERE connection_id = $1::uuid`,
      [connectionId],
    );
    assert(
      listed.rows.length === 1 && listed.rows[0].status === "succeeded",
      "test history missing",
    );
  });
  await asApp(client, restricted, async () => {
    await expectSqlState(
      client,
      "42501",
      `SELECT bomi.record_ai_provider_connection_test($1::uuid, $2::uuid, 'succeeded', 100, NULL)`,
      [connectionId, modelId],
      "restricted cannot record provider test",
    );
  });

  // Budget enforcement: first monitor mode does not block; then block mode blocks A only.
  const budgetId = randomUUID();
  let runId = "";
  await asApp(client, admin, async () => {
    await client.query(
      `SELECT bomi.create_ai_usage_budget($1::uuid, 'Monthly monitor', 'business', $2::uuid, 0, 80, 'monitor')`,
      [budgetId, fx.businessA],
    );
    const created = await client.query(
      `SELECT run_id FROM bomi.create_ai_task_run('inventory', 1, $1::uuid, $2, $3::jsonb, 'business', $4::uuid)`,
      [modelId, `gov-${randomUUID()}`, { periodDays: 30, maxRecords: 5 }, fx.businessA],
    );
    assert(typeof created.rows[0].run_id === "string", "task run not created under monitor budget");
    runId = created.rows[0].run_id;
    await client.query(
      `SELECT bomi.update_ai_usage_budget($1::uuid, 'active', 0, 80, 'block_new_runs')`,
      [budgetId],
    );
  });
  await asApp(client, admin, async () => {
    await expectSqlState(
      client,
      "P0B01",
      `SELECT run_id FROM bomi.create_ai_task_run('inventory', 1, $1::uuid, $2, $3::jsonb, 'business', $4::uuid)`,
      [modelId, `gov-${randomUUID()}`, { periodDays: 30, maxRecords: 5 }, fx.businessA],
      "block budget refuses new task run",
    );
    // Another node without that budget is unaffected.
    const otherNode = await client.query(
      `SELECT run_id FROM bomi.create_ai_task_run('inventory', 1, $1::uuid, $2, $3::jsonb, 'business', $4::uuid)`,
      [nodeA2.modelId, `gov-${randomUUID()}`, { periodDays: 30, maxRecords: 5 }, fx.businessA2],
    );
    assert(typeof otherNode.rows[0].run_id === "string", "other node blocked by unrelated budget");
  });

  // Budget progress aggregates only; permission-filtered and tenant-isolated.
  await asApp(client, admin, async () => {
    const progress = await client.query(
      `SELECT * FROM bomi.list_ai_usage_budget_progress('business', $1::uuid)`,
      [fx.businessA],
    );
    assert(
      progress.rows.length === 1 && progress.rows[0].enforcement_mode === "block_new_runs",
      "budget progress missing",
    );
  });
  await asApp(client, tenantBUser, async () => {
    const budgets = await client.query(`SELECT id FROM ai_usage_budgets`);
    assert(budgets.rows.length === 0, "tenant B can read tenant A budget");
    const tests = await client.query(`SELECT id FROM ai_provider_connection_tests`);
    assert(tests.rows.length === 0, "tenant B can read tenant A provider tests");
    const defaults = await client.query(`SELECT * FROM ai_default_models`);
    assert(defaults.rows.length === 0, "tenant B can read tenant A default model");
    const schedules = await client.query(`SELECT id FROM ai_analysis_schedules`);
    assert(schedules.rows.length === 0, "tenant B can read tenant A schedules");
  });

  // Schedule lifecycle at A2 where no blocking budget exists.
  const scheduleId = randomUUID();
  await asApp(client, admin, async () => {
    await client.query(
      `SELECT bomi.create_ai_analysis_schedule(
         $1::uuid, 'Daily inventory review', 'inventory', $2::uuid,
         'business', $3::uuid, '{"periodDays":7,"maxRecords":5}'::jsonb,
         'daily', '2026-01-01T00:00:00Z'::timestamptz
       )`,
      [scheduleId, nodeA2.modelId, fx.businessA2],
    );
    const queued = await client.query(
      `SELECT bomi.run_ai_analysis_schedule($1::uuid, '2026-01-01T00:00:00Z'::timestamptz) AS run_id`,
      [scheduleId],
    );
    assert(typeof queued.rows[0].run_id === "string", "schedule did not queue a run");
    await expectSqlState(
      client,
      "23505",
      `SELECT bomi.run_ai_analysis_schedule($1::uuid, '2026-01-01T00:00:00Z'::timestamptz)`,
      [scheduleId],
      "same schedule slot cannot be queued twice",
    );
    await client.query(`SELECT bomi.update_ai_analysis_schedule_status($1::uuid, 'paused')`, [
      scheduleId,
    ]);
    await expectSqlState(
      client,
      "23514",
      `SELECT bomi.run_ai_analysis_schedule($1::uuid, '2026-01-02T00:00:00Z'::timestamptz)`,
      [scheduleId],
      "paused schedule cannot queue",
    );
  });

  // Catch-up clamp: slots older than 7 days collapse to now (0076); only one slot per call.
  const catchupScheduleId = randomUUID();
  await asApp(client, admin, async () => {
    await client.query(
      `SELECT bomi.create_ai_analysis_schedule(
         $1::uuid, 'Catch-up clamp test', 'inventory', $2::uuid,
         'business', $3::uuid, '{"periodDays":7,"maxRecords":5}'::jsonb,
         'daily', now()
       )`,
      [catchupScheduleId, nodeA2.modelId, fx.businessA2],
    );
    const runId = (
      await client.query(
        `SELECT bomi.run_ai_analysis_schedule($1::uuid, '2020-06-01T00:00:00Z'::timestamptz) AS run_id`,
        [catchupScheduleId],
      )
    ).rows[0].run_id;
    assert(typeof runId === "string", "stale slot schedule did not queue");
    const slotRow = await client.query(
      `SELECT (scheduled_for > now() - interval '7 days') AS used_recent_slot
       FROM ai_analysis_schedule_runs WHERE task_run_id = $1::uuid`,
      [runId],
    );
    assert(
      slotRow.rows[0]?.used_recent_slot === true,
      "catch-up clamp did not use current slot time",
    );
    const audit = await client.query(
      `SELECT payload->>'catchup_clamped' AS clamped FROM audit_events
       WHERE action = 'ai_analysis_schedule.run_queued'
         AND object_id = $1::uuid
       ORDER BY occurred_at DESC LIMIT 1`,
      [catchupScheduleId],
    );
    assert(audit.rows[0]?.clamped === "true", "catchup_clamped audit flag missing");
  });

  await asApp(client, restricted, async () => {
    await expectSqlState(
      client,
      "42501",
      `SELECT bomi.create_ai_analysis_schedule(
         $1::uuid, 'Unauthorised', 'inventory', $2::uuid,
         'business', $3::uuid, '{}'::jsonb, 'daily', now()
       )`,
      [randomUUID(), modelId, fx.businessA2],
      "restricted cannot create schedule",
    );
  });

  // Accepted run + human review + workflow handoff (run queued under monitor mode).
  const findingText = "Review reorder point for Flour with the warehouse team.";
  const output = {
    summary: "Flour stock was observed in the supplied inventory record.",
    observations: [{ text: "Flour exists as an active inventory item.", citationIds: [] }],
    inferences: [],
    recommendations: [{ text: findingText, citationIds: [], requiresHumanApproval: true }],
    assumptions: ["Synthetic test data only."],
    uncertainty: "No quantity evidence was supplied in this disposable scenario.",
    limitations: ["Only one synthetic inventory item was supplied."],
  };
  await asApp(client, admin, async () => {
    // Direct update is denied by design; complete via worker RPCs would need a claim.
    // Insert a synthetic successful run state through superuser would bypass triggers,
    // so use worker claim/complete lifecycle below instead.
  });

  // Claim and complete the run through the worker role using a synthetic valid
  // citation row from context, then review and submit to workflow.
  let claim = null;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const claimed = await asWorker(workerClient, null, async () => {
      const result = await workerClient.query(
        `SELECT * FROM bomi.claim_ai_task_run('governance-test-worker', 60)`,
      );
      return result.rows[0];
    });
    if (!claimed || claimed.claimed_run_id === runId) {
      claim = claimed;
      break;
    }
  }
  assert(claim && claim.claimed_run_id, "worker did not claim queued run");
  assert(claim.claimed_run_id === runId, "unexpected run claimed");
  const citationId = randomUUID();
  const sourceId = randomUUID();
  const manifest = {
    taskKey: "inventory",
    taskVersion: 1,
    scopeType: "business",
    scopeId: fx.businessA,
    periodDays: 30,
    generatedAt: new Date().toISOString(),
    totalSupplied: 1,
    truncated: false,
    queries: [{ key: "inventory_item", count: 1 }],
  };
  await asWorker(workerClient, admin, async () => {
    const recorded = await workerClient.query(
      `SELECT bomi.record_ai_task_run_context($1::uuid, $2::uuid, $3::jsonb) AS recorded`,
      [runId, claim.claimed_lease_token, JSON.stringify(manifest)],
    );
    assert(recorded.rows[0].recorded === true, "context manifest not recorded");
  });
  const citedOutput = {
    ...output,
    observations: [
      { text: "Flour exists as an active inventory item.", citationIds: [citationId] },
    ],
    recommendations: [
      { text: findingText, citationIds: [citationId], requiresHumanApproval: true },
    ],
  };
  const citations = [
    {
      citationId,
      sourceModule: "inventory",
      sourceKind: "inventory_item",
      sourceTable: "inventory_items",
      sourceId,
      record: { id: sourceId, name: "Flour", sku: "FLOUR-GOV" },
    },
  ];
  await asWorker(workerClient, admin, async () => {
    const completed = await workerClient.query(
      `SELECT bomi.complete_ai_task_run(
         $1::uuid, $2::uuid, $3::jsonb, $4::jsonb, 'req-gov-1',
         120, 80, NULL, 200, 0.000042, NULL
       ) AS status`,
      [runId, claim.claimed_lease_token, JSON.stringify(citedOutput), JSON.stringify(citations)],
    );
    assert(completed.rows[0].status === "succeeded", "worker did not complete run");
  });

  // Reviewer cannot review their own? Reviewer is not requester; accepted review.
  await asApp(client, reviewer, async () => {
    const result = await client.query(
      `SELECT bomi.review_ai_task_run($1::uuid, 'accepted', 'Reviewed against the synthetic item.') AS review_id`,
      [runId],
    );
    assert(typeof result.rows[0].review_id === "string", "review not recorded");
  });
  await asApp(client, restricted, async () => {
    await expectSqlState(
      client,
      "42501",
      `SELECT bomi.create_ai_finding_workflow_task($1::uuid, 0, 'Unauthorised handoff')`,
      [runId],
      "restricted cannot submit AI finding to workflow",
    );
  });
  let workflowResult;
  await asApp(client, admin, async () => {
    const result = await client.query(
      `SELECT bomi.create_ai_finding_workflow_task($1::uuid, 0, 'Review Flour reorder point') AS link`,
      [runId],
    );
    workflowResult = result.rows[0].link;
    assert(workflowResult?.workflow_task_id, "workflow task not created");
    await expectSqlState(
      client,
      "23505",
      `SELECT bomi.create_ai_finding_workflow_task($1::uuid, 0, 'Duplicate handoff')`,
      [runId],
      "finding cannot be sent to workflow twice",
    );
    const task = await client.query(
      `SELECT status, submitted_by, title FROM workflow_tasks WHERE id = $1::uuid`,
      [workflowResult.workflow_task_id],
    );
    assert(task.rows[0].status === "submitted", "handoff task must be submitted");
    assert(task.rows[0].submitted_by === fx.admin, "handoff submitter must be session actor");
    const link = await client.query(
      `SELECT finding_text, finding_index FROM ai_finding_workflow_links WHERE run_id = $1::uuid`,
      [runId],
    );
    assert(link.rows.length === 1 && link.rows[0].finding_index === 0, "workflow link missing");
  });

  // The submitter cannot approve their own workflow task; reviewer can.
  await asApp(client, admin, async () => {
    await expectSqlState(
      client,
      "42501",
      `INSERT INTO workflow_decisions (tenant_id, task_id, decision, scope_type, scope_id)
       VALUES (bomi.current_tenant_id(), $1::uuid, 'approved', 'business', $2::uuid)`,
      [workflowResult.workflow_task_id, fx.businessA],
      "submitter cannot approve own workflow task",
    );
  });
  await asApp(client, reviewer, async () => {
    await client.query(
      `INSERT INTO workflow_decisions (tenant_id, task_id, decision, scope_type, scope_id)
       VALUES (bomi.current_tenant_id(), $1::uuid, 'approved', 'business', $2::uuid)`,
      [workflowResult.workflow_task_id, fx.businessA],
    );
  });
  const status = await asApp(client, admin, async () => {
    const task = await client.query(`SELECT status FROM workflow_tasks WHERE id = $1::uuid`, [
      workflowResult.workflow_task_id,
    ]);
    return task.rows[0].status;
  });
  assert(status === "approved", "ordinary workflow approval did not take effect");

  // Usage summary: tenant/permission filtered aggregates; no operational changes.
  const usage = await asApp(client, admin, async () => {
    const result = await client.query(
      `SELECT * FROM bomi.read_ai_usage_summary('business', $1::uuid)`,
      [fx.businessA],
    );
    return result.rows;
  });
  assert(usage.length >= 1, "usage summary empty");
  assert(Number(usage[0].total_tokens) > 0, "usage summary missing tokens");
  await asApp(client, tenantBUser, async () => {
    await expectSqlState(
      client,
      "42501",
      `SELECT * FROM bomi.read_ai_usage_summary('business', $1::uuid)`,
      [fx.businessA],
      "tenant B cannot read tenant A usage summary",
    );
  });

  // Operational records unchanged by AI review/workflow handoff.
  const itemCount = await asApp(client, admin, async () => {
    const result = await client.query(`SELECT count(*)::int AS count FROM inventory_items`);
    return result.rows[0].count;
  });
  assert(itemCount === 1, "AI workflow handoff changed operational inventory data");
}

main().catch((error) => {
  console.error(error);
  stopContainer();
  process.exit(1);
});
