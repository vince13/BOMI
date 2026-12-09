#!/usr/bin/env node
/**
 * Disposable PostgreSQL verification for P10-C4 (0017 migration + 017 RLS).
 * Phase 1: migration apply + trigger/schema smoke (owner connection).
 * Phase 2: permission denial under bomi_app without manage_boq.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import pg from "pg";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-c4-disposable-pg";
const port = Number(process.env.BOMI_C4_TEST_PG_PORT ?? 54333);
const dbName = "bomi_c4_test";

function docker(args, opts = {}) {
  return execFileSync("docker", args, { stdio: opts.stdio ?? "pipe", encoding: "utf8" });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitDb(url) {
  for (let i = 0; i < 45; i++) {
    try {
      const c = new Client({ connectionString: url });
      await c.connect();
      await c.query("SELECT 1");
      await c.end();
      return;
    } catch {
      await sleep(1000);
    }
  }
  throw new Error("database not ready");
}

function applyFile(client, rel) {
  const sql = readFileSync(path.join(root, rel), "utf8");
  return client.query(sql);
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function withApp(client, tenantId, userId, fn) {
  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL ROLE bomi_app");
    await client.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantId]);
    await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userId]);
    const result = await fn();
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  }
}

try {
  docker(["rm", "-f", container], { stdio: "ignore" });
} catch {
  /* noop */
}

docker([
  "run",
  "-d",
  "--name",
  container,
  "-e",
  "POSTGRES_PASSWORD=postgres",
  "-p",
  `${port}:5432`,
  "postgres:16.6-alpine",
]);
const adminUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/${dbName}`;
const baseUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres`;

await waitDb(baseUrl);
{
  const admin = new Client({ connectionString: baseUrl });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${dbName}`);
  await admin.end();
}
await waitDb(adminUrl);

process.env.DATABASE_ADMIN_URL = adminUrl;
const { applyReviewedSqlBaseline } = await import("./reviewed-sql-baseline.mjs");

const client = new Client({ connectionString: adminUrl });
await client.connect();
try {
  await applyReviewedSqlBaseline(client);
  await applyFile(client, "database/migrations/0017_construction_c4.sql");
  await applyFile(client, "database/policies/017_construction_c4_rls.sql");

  const permRows = await client.query(
    `SELECT code FROM permissions WHERE code IN ('construction.manage_boq', 'construction.manage_budget') ORDER BY code`,
  );
  assert(permRows.rows.length === 2, "C4 permissions missing from catalogue");
  assert(
    (await client.query(`SELECT to_regclass('public.construction_boq_versions') AS r`)).rows[0].r,
    "construction_boq_versions missing",
  );

  const tenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const legalEntity = "c1111111-1111-4111-8111-111111111111";
  const business = "c2222222-2222-4222-8222-222222222222";
  const user = "11111111-1111-4111-8111-111111111111";
  const userNoGrant = "33333333-3333-4333-8333-333333333333";
  const manageProjects = "11111111-1111-4111-8111-111111111170";
  const manageBoq = "11111111-1111-4111-8111-111111111177";
  const manageBudget = "11111111-1111-4111-8111-111111111178";

  await client.query(`INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'Tenant A', 'active')`, [tenant]);
  for (const id of [user, userNoGrant]) {
    await client.query(`INSERT INTO user_accounts (id, status) VALUES ($1, 'active')`, [id]);
    await client.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1, $2, 'active')`,
      [tenant, id],
    );
  }
  await withApp(client, tenant, user, async () => {
    await client.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES ($1, $2, 'LE', 'active', $3)`,
      [legalEntity, tenant, user],
    );
    await client.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'C4 Co', 'active', $4)`,
      [business, tenant, legalEntity, user],
    );
    await client.query(
      `INSERT INTO industry_module_activations (tenant_id, module_code, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, 'construction', 'business', $2, 'active', $3)`,
      [tenant, business, user],
    );
  });

  const projectId = "d1000000-0000-4000-8000-000000000001";
  const boqV1 = "d2000000-0000-4000-8000-000000000001";

  await client.query("ALTER TABLE construction_projects DISABLE ROW LEVEL SECURITY");
  await client.query("ALTER TABLE construction_boq_versions DISABLE ROW LEVEL SECURITY");
  await client.query("ALTER TABLE construction_boq_lines DISABLE ROW LEVEL SECURITY");
  await client.query("ALTER TABLE construction_project_budgets DISABLE ROW LEVEL SECURITY");
  await client.query("ALTER TABLE construction_project_budget_lines DISABLE ROW LEVEL SECURITY");
  for (const table of [
    "construction_projects",
    "construction_boq_versions",
    "construction_boq_lines",
    "construction_project_budgets",
    "construction_project_budget_lines",
  ]) {
    await client.query(`ALTER TABLE ${table} DISABLE TRIGGER USER`);
  }

  await client.query("RESET ROLE");
  await client.query(
    `INSERT INTO construction_projects
       (id, tenant_id, project_code, name, client_label, project_type, scope_type, scope_id, owner_user_account_id)
     VALUES ($1, $2, 'P-C4', 'C4 project', 'Client', 'build', 'business', $3, $4)`,
    [projectId, tenant, business, user],
  );
  await client.query(
    `INSERT INTO construction_boq_versions
       (id, tenant_id, project_id, version_number, title, scope_type, scope_id, owner_user_account_id)
     VALUES ($1, $2, $3, 1, 'BOQ v1', 'business', $4, $5)`,
    [boqV1, tenant, projectId, business, user],
  );
  await client.query(
    `INSERT INTO construction_boq_lines
       (tenant_id, boq_version_id, line_number, description, unit, quantity, unit_rate, scope_type, scope_id, owner_user_account_id)
     VALUES ($1, $2, 1, 'Concrete', 'm3', 10, 120, 'business', $3, $4)`,
    [tenant, boqV1, business, user],
  );
  await client.query(
    `INSERT INTO construction_boq_versions
       (tenant_id, project_id, version_number, title, supersedes_id, scope_type, scope_id, owner_user_account_id)
     VALUES ($1, $2, 2, 'BOQ v2', $3, 'business', $4, $5)`,
    [tenant, projectId, boqV1, business, user],
  );
  const budgetRes = await client.query(
    `INSERT INTO construction_project_budgets
       (tenant_id, project_id, version_number, currency_code, scope_type, scope_id, owner_user_account_id)
     VALUES ($1, $2, 1, 'USD', 'business', $3, $4) RETURNING id`,
    [tenant, projectId, business, user],
  );

  for (const table of [
    "construction_projects",
    "construction_boq_versions",
    "construction_boq_lines",
    "construction_project_budgets",
    "construction_project_budget_lines",
  ]) {
    await client.query(`ALTER TABLE ${table} ENABLE TRIGGER USER`);
  }
  await client.query("ALTER TABLE construction_projects ENABLE ROW LEVEL SECURITY");
  await client.query("ALTER TABLE construction_boq_versions ENABLE ROW LEVEL SECURITY");
  await client.query("ALTER TABLE construction_boq_lines ENABLE ROW LEVEL SECURITY");
  await client.query("ALTER TABLE construction_project_budgets ENABLE ROW LEVEL SECURITY");
  await client.query("ALTER TABLE construction_project_budget_lines ENABLE ROW LEVEL SECURITY");

  const journals = await client.query(`SELECT count(*)::int AS n FROM finance_journals`);
  assert(journals.rows[0].n === 0, "C4 fixture must not create finance journals");

  let denied = false;
  try {
    await withApp(client, tenant, userNoGrant, async () => {
      await client.query(
        `INSERT INTO construction_boq_versions
           (tenant_id, project_id, version_number, title, scope_type, scope_id, owner_user_account_id)
         VALUES ($1, $2, 99, 'Denied', 'business', $3, $4)`,
        [tenant, projectId, business, userNoGrant],
      );
    });
  } catch {
    denied = true;
  }
  assert(denied, "actor without manage_boq must be denied under RLS/triggers");

  console.log(
    JSON.stringify({
      event: "construction_c4_disposable_ok",
      permissions: permRows.rows.map((r) => r.code),
      projectId,
      budgetId: budgetRes.rows[0].id,
      deniedUnprivileged: denied,
    }),
  );
} finally {
  await client.end().catch(() => undefined);
  docker(["rm", "-f", container], { stdio: "ignore" });
}