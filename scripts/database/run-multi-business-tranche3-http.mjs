#!/usr/bin/env node
/** Disposable Docker Postgres + multi-business Tranche 3 integrated spec (includes Tranche 2 regression). */
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { CORE_API_HTTP_SCHEMA_FILES } from "./core-api-http-disposable-schema.mjs";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-multi-business-tranche3-pg";
const hostPort = 54334;
const databaseName = "bomi_multi_business_t3";
const adminUrl = `postgresql://postgres@127.0.0.1:${hostPort}/postgres`;
const databaseAdminUrl = `postgresql://postgres@127.0.0.1:${hostPort}/${databaseName}`;
const appUrl = `postgresql://bomi_login@127.0.0.1:${hostPort}/${databaseName}`;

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
    /* noop */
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
    for (const relativePath of CORE_API_HTTP_SCHEMA_FILES) {
      await client.query(readFileSync(path.join(root, relativePath), "utf8"));
    }
    await client.query("ALTER ROLE bomi_login LOGIN");
    await client.end();
    const jest = path.join(root, "node_modules/.bin/jest");
    const result = spawnSync(
      jest,
      [
        "--runInBand",
        "apps/server/test/multi-business-tranche2-http-database.spec.ts",
        "apps/server/test/multi-business-tranche2-audit-database.spec.ts",
        "apps/server/test/multi-business-tranche3-http-database.spec.ts",
        "apps/server/test/multi-business-tranche31-outbox-worker.spec.ts",
        "apps/server/test/multi-business-tranche32-http-database.spec.ts",
        "apps/server/test/multi-business-model-a-starter-grant-database.spec.ts",
        "apps/server/test/industry-permission-grant-revoke-http-database.spec.ts",
        "apps/server/test/ci-03-post-activation-activity-http-database.spec.ts",
      ],
      {
        cwd: root,
        stdio: "inherit",
        env: {
          ...process.env,
          DATABASE_URL_APP: appUrl,
          DATABASE_ADMIN_URL: databaseAdminUrl,
          SUPABASE_JWT_SECRET: "multi-business-tranche3-secret",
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