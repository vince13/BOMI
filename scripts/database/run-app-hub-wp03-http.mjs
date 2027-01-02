#!/usr/bin/env node
/** Disposable Docker Postgres + dedicated BOMI Moments WP03 HTTP/DB/RLS verification. */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { APP_HUB_WP05_SCHEMA_FILES } from "./app-hub-wp05-disposable-schema.mjs";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const pgVersion = process.env.BOMI_APP_HUB_WP03_PG_VERSION === "17" ? "17" : "16";
const container = `bomi-app-hub-wp03-pg${pgVersion}`;
const hostPort = pgVersion === "17" ? 54353 : 54352;
const databaseName = `bomi_app_hub_wp03_pg${pgVersion}`;
const adminUrl = `postgresql://postgres@127.0.0.1:${hostPort}/postgres`;
const databaseAdminUrl = `postgresql://postgres@127.0.0.1:${hostPort}/${databaseName}`;
const appUrl = `postgresql://bomi_login@127.0.0.1:${hostPort}/${databaseName}`;
const objectDir = mkdtempSync(path.join(tmpdir(), "bomi-moments-wp03-"));

function docker(args) {
  return execFileSync("docker", args, { stdio: "pipe", encoding: "utf8" });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForDatabase() {
  let lastError;
  for (let i = 1; i <= 60; i += 1) {
    try {
      docker(["exec", container, "pg_isready", "-U", "postgres"]);
      const probe = new Client({ connectionString: adminUrl, connectionTimeoutMillis: 2000 });
      try {
        await probe.connect();
        await probe.query("SELECT 1");
        await probe.end();
        return;
      } catch (error) {
        lastError = error;
        await probe.end().catch(() => undefined);
      }
    } catch (error) {
      lastError = error;
    }
    await sleep(500);
  }
  const logs = (() => {
    try {
      return docker(["logs", container]);
    } catch {
      return "";
    }
  })();
  throw new Error(
    `PostgreSQL did not become ready over TCP: ${lastError?.message ?? String(lastError)}\n${logs}`,
  );
}

function stopContainer() {
  try {
    docker(["rm", "-f", container]);
  } catch {
    /* ignore */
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
    "POSTGRES_HOST_AUTH_METHOD=trust",
    "-p",
    `127.0.0.1:${hostPort}:5432`,
    `postgres:${pgVersion}-alpine`,
  ]);
  try {
    await waitForDatabase();
    await recreateDatabase();
    const client = new Client({ connectionString: databaseAdminUrl });
    await client.connect();
    for (const relativePath of APP_HUB_WP05_SCHEMA_FILES) {
      await client.query(readFileSync(path.join(root, relativePath), "utf8"));
    }
    await client.query("ALTER ROLE bomi_login LOGIN");
    await client.end();

    const jest = path.join(root, "node_modules/.bin/jest");
    const result = spawnSync(
      jest,
      ["--runInBand", "apps/server/test/app-hub-wp03-http-database.spec.ts"],
      {
        cwd: root,
        stdio: "inherit",
        env: {
          ...process.env,
          DATABASE_URL_APP: appUrl,
          DATABASE_ADMIN_URL: databaseAdminUrl,
          SUPABASE_JWT_SECRET: "app-hub-wp03-test-secret",
          SUPABASE_JWT_ISSUER: "https://project-ref.supabase.co/auth/v1",
          SUPABASE_JWT_AUDIENCE: "authenticated",
          STOREFRONT_CREDENTIAL_KEY: Buffer.alloc(32, 19).toString("base64"),
          STOREFRONT_CREDENTIAL_KEY_VERSION: "1",
          BOMI_MOMENTS_LOCAL_OBJECT_DIR: objectDir,
          MOMENTS_PUBLIC_BASE_URL: "https://bomi.example.test",
          NODE_ENV: "test",
        },
      },
    );
    process.exitCode = result.status ?? 1;
  } finally {
    stopContainer();
    rmSync(objectDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  stopContainer();
  rmSync(objectDir, { recursive: true, force: true });
  console.error(error);
  process.exit(1);
});
