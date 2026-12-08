import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-core-api-pg";
const hostPort = 54332;
const databaseName = "bomi_core_api";
const adminUrl = `postgresql://postgres@127.0.0.1:${hostPort}/postgres`;
const databaseAdminUrl = `postgresql://postgres@127.0.0.1:${hostPort}/${databaseName}`;
const appUrl = `postgresql://bomi_login@127.0.0.1:${hostPort}/${databaseName}`;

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
  "database/migrations/0012_hospitality.sql",
  "database/migrations/0013_construction.sql",
  "database/migrations/0014_r9_hardening.sql",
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
  "database/policies/012_hospitality_rls.sql",
  "database/policies/013_construction_rls.sql",
  "database/policies/014_r9_hardening_rls.sql",
  "database/functions/002_subject_identity.sql",
  "database/functions/003_authorised_tenant_labels.sql",
  "database/roles/002_bomi_login.sql",
];

function docker(args) {
  return execFileSync("docker", args, { stdio: "pipe", encoding: "utf8" });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
async function waitForDatabase() {
  for (let i = 1; i <= 30; i += 1) {
    try {
      docker(["exec", container, "pg_isready", "-U", "postgres"], { stdio: "ignore" });
      return;
    } catch {
      await sleep(1000);
    }
  }
  throw new Error("PostgreSQL did not become ready");
}

function stopContainer() {
  try {
    docker(["rm", "-f", container], { stdio: "ignore" });
  } catch {
    // Already stopped.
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
  for (const relativePath of sqlFiles)
    await client.query(readFileSync(path.join(root, relativePath), "utf8"));
}

async function seed(client, tenantA, tenantB, userA, userB, subjectA, subjectB, business) {
  await client.query("BEGIN");
  await client.query("SET session_replication_role = replica");
  await client.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantA]);
  await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userA]);
  await client.query(
    `INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'Tenant A', 'active'), ($2, 'Tenant B', 'active')`,
    [tenantA, tenantB],
  );
  await client.query(
    `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1, $3, 'active'), ($2, $4, 'active')`,
    [userA, userB, subjectA, subjectB],
  );
  await client.query(
    `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1, $2, 'active'), ($1, $3, 'active')`,
    [tenantA, userA, userB],
  );
  const legal = await client.query(
    `INSERT INTO legal_entities (tenant_id, name, status, owner_user_account_id) VALUES ($1, 'Legal', 'active', $2) RETURNING id`,
    [tenantA, userA],
  );
  await client.query(
    `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES ($1, $2, $3, 'Business', 'active', $4)`,
    [business, tenantA, legal.rows[0].id, userA],
  );
  const permission = (code) =>
    ({
      "access.manage_grants": "11111111-1111-4111-8111-111111111121",
      "workflow.submit": "11111111-1111-4111-8111-111111111117",
      "workflow.approve": "11111111-1111-4111-8111-111111111118",
      "workflow.read": "11111111-1111-4111-8111-111111111116",
      "workforce.read": "11111111-1111-4111-8111-111111111113",
      "workforce.manage_structure": "11111111-1111-4111-8111-111111111114",
      "workforce.manage_employment": "11111111-1111-4111-8111-111111111115",
      "evidence.capture": "11111111-1111-4111-8111-111111111109",
      "evidence.read": "11111111-1111-4111-8111-111111111110",
      "evidence.annotate": "11111111-1111-4111-8111-111111111111",
      "audit.read": "11111111-1111-4111-8111-111111111112",
    })[code];
  for (const scopeType of ["tenant", "business"]) {
    await client.query(
      `INSERT INTO access_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id, provisioned_by) VALUES ($1, $2, $3, $4, $5::uuid, 'active', $6, 'provisioning')`,
      [
        tenantA,
        userA,
        permission("access.manage_grants"),
        scopeType,
        scopeType === "tenant" ? null : business,
        userA,
      ],
    );
  }
  const workforce = ["workforce.read", "workforce.manage_structure", "workforce.manage_employment"];
  for (const code of workforce)
    await client.query(
      `INSERT INTO workforce_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id) VALUES ($1, $2, $3, 'business', $4, 'active', $5)`,
      [tenantA, userA, permission(code), business, userA],
    );
  const workflow = {
    workflowSubmit: permission("workflow.submit"),
    workflowApprove: permission("workflow.approve"),
    workflowRead: permission("workflow.read"),
  };
  await client.query(
    `INSERT INTO workflow_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id) VALUES ($1, $2, $3, 'business', $4, 'active', $5), ($1, $2, $6, 'business', $4, 'active', $5), ($1, $7, $8, 'business', $4, 'active', $2)`,
    [
      tenantA,
      userA,
      workflow.workflowSubmit,
      business,
      userA,
      workflow.workflowRead,
      userB,
      workflow.workflowApprove,
    ],
  );
  const evidence = ["evidence.capture", "evidence.read", "evidence.annotate", "audit.read"];
  for (const code of evidence) {
    const scopeType = code === "audit.read" ? "tenant" : "business";
    await client.query(
      `INSERT INTO evidence_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id) VALUES ($1, $2, $3, $4, $5::uuid, 'active', $6)`,
      [
        tenantA,
        userA,
        permission(code),
        scopeType,
        scopeType === "tenant" ? null : business,
        userA,
      ],
    );
  }
  await client.query("SET session_replication_role = origin");
  await client.query("COMMIT");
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
    await waitForDatabase();
    await recreateDatabase();
    const client = new Client({ connectionString: databaseAdminUrl });
    await client.connect();
    await applySql(client);
    await client.query("ALTER ROLE bomi_login LOGIN");
    const tenantA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const tenantB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const userA = "11111111-1111-4111-8111-111111111111";
    const userB = "33333333-3333-4333-8333-333333333333";
    const subjectA = "44444444-4444-4444-8444-444444444444";
    const subjectB = "55555555-5555-4555-8555-555555555555";
    const business = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
    await seed(client, tenantA, tenantB, userA, userB, subjectA, subjectB, business);
    await client.end();
    const jest = path.join(root, "node_modules/.bin/jest");
    const result = spawnSync(
      jest,
      [
        "--runInBand",
        "apps/server/test/core-api-http-database.spec.ts",
        "apps/server/test/business-control-food-http-database.spec.ts",
      ],
      {
        cwd: root,
        stdio: "inherit",
        env: {
          ...process.env,
          DATABASE_URL_APP: appUrl,
          DATABASE_ADMIN_URL: databaseAdminUrl,
          SUPABASE_JWT_SECRET: "core-api-http-pg-secret",
          SUPABASE_JWT_ISSUER: "https://project-ref.supabase.co/auth/v1",
          SUPABASE_JWT_AUDIENCE: "authenticated",
        },
      },
    );
    process.exitCode = result.status ?? 1;
  } finally {
    stopContainer();
  }
}

main().catch((error) => {
  stopContainer();
  console.error(error);
  process.exit(1);
});
