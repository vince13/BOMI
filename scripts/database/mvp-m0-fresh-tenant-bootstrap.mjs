#!/usr/bin/env node
/**
 * One-command disposable M0 stack: baseline + IMPL-017/018 SQL + fresh tenant seed.
 * Prints DATABASE_URL_APP for Jest M0 spec. Does not touch hosted DB.
 *
 * Usage:
 *   node scripts/database/mvp-m0-fresh-tenant-bootstrap.mjs
 *   node scripts/database/mvp-m0-fresh-tenant-bootstrap.mjs --run-test
 *   node scripts/database/mvp-m0-fresh-tenant-bootstrap.mjs --keep
 */
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { applyReviewedSqlBaseline } from "./reviewed-sql-baseline.mjs";
import { M0_IDS, M0_IMPL018_SQL } from "./mvp-m0-ids.mjs";
import { seedM0FreshTenant } from "./mvp-m0-seed.mjs";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-m0-pg";
const hostPort = 54341;
const databaseName = "bomi_m0";
const adminUrl = `postgresql://postgres@127.0.0.1:${hostPort}/postgres`;
const databaseAdminUrl = `postgresql://postgres@127.0.0.1:${hostPort}/${databaseName}`;
const appUrl = `postgresql://bomi_login@127.0.0.1:${hostPort}/${databaseName}`;

const runTest = process.argv.includes("--run-test");
const keep = process.argv.includes("--keep");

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
    await applyReviewedSqlBaseline(client);
    await client.query("ALTER ROLE bomi_login LOGIN");
    for (const rel of M0_IMPL018_SQL) {
      await client.query(readFileSync(path.join(root, rel), "utf8"));
    }
    const manifest = await seedM0FreshTenant(client);
    await client.end();

    const payload = {
      event: "m0_fresh_tenant_bootstrap_ok",
      manifest,
      databaseUrlApp: appUrl,
      databaseAdminUrl: databaseAdminUrl,
      jwt: {
        secret: "m0-launch-spine-jwt-secret",
        issuer: "https://m0.local/auth/v1",
        audience: "authenticated",
      },
    };
    console.log(JSON.stringify(payload, null, 2));

    if (runTest) {
      const jest = path.join(root, "node_modules/.bin/jest");
      const result = spawnSync(
        jest,
        ["--runInBand", "apps/server/test/m0-launch-spine-http-database.spec.ts"],
        {
          cwd: root,
          stdio: "inherit",
          env: {
            ...process.env,
            DATABASE_URL_APP: appUrl,
            DATABASE_ADMIN_URL: databaseAdminUrl,
            SUPABASE_JWT_SECRET: payload.jwt.secret,
            SUPABASE_JWT_ISSUER: payload.jwt.issuer,
            SUPABASE_JWT_AUDIENCE: payload.jwt.audience,
          },
        },
      );
      process.exitCode = result.status ?? 1;
    }
  } finally {
    if (!keep) stopContainer();
  }
}

main().catch((error) => {
  stopContainer();
  console.error(error);
  process.exit(1);
});