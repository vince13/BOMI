#!/usr/bin/env node
/**
 * INV-OPS-01 disposable PostgreSQL + pilot HTTP integration (local Docker only).
 */
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-inv-ops-01-pilot";
const hostPort = 54355;
const databaseName = "bomi_inv_ops_01";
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function stopContainer() {
  try {
    docker(["rm", "-f", container], { stdio: "ignore" });
  } catch {
    /* noop */
  }
}

async function waitForDatabase() {
  for (let i = 0; i < 30; i += 1) {
    try {
      docker(["exec", container, "pg_isready", "-U", "postgres"], { stdio: "ignore" });
      await sleep(2000);
      return;
    } catch {
      await sleep(1000);
    }
  }
  throw new Error("PostgreSQL did not become ready");
}

async function recreateDatabase() {
  const admin = new pg.Client({ connectionString: adminUrl });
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
  for (const file of sqlFiles) {
    await client.query(readFileSync(path.join(root, file), "utf8"));
  }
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
    const client = new pg.Client({ connectionString: databaseAdminUrl });
    await client.connect();
    await applySql(client);
    await client.query("ALTER ROLE bomi_login LOGIN");
    await client.end();

    const jest = path.join(root, "node_modules/.bin/jest");
    const result = spawnSync(
      jest,
      ["--runInBand", "apps/server/test/inv-ops-01-pilot-http-database.spec.ts"],
      {
        cwd: root,
        stdio: "inherit",
        env: {
          ...process.env,
          DATABASE_URL_APP: appUrl,
          DATABASE_ADMIN_URL: databaseAdminUrl,
          SUPABASE_JWT_SECRET: "inv-ops-01-http-pg-secret",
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
  console.error(JSON.stringify({ event: "inv_ops_01_disposable_pilot", ok: false, error: String(error) }));
  process.exit(1);
});