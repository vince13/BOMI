import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export function docker(args, options = { stdio: "pipe" }) {
  return execFileSync("docker", args, { encoding: "utf8", ...options });
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function startDisposablePostgresFromServer({
  adminUrl,
  databaseName,
  sqlFiles,
  appRole = "bomi_login",
}) {
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(
    `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
    [databaseName],
  );
  await admin.query(`DROP DATABASE IF EXISTS ${databaseName}`);
  await admin.query(`CREATE DATABASE ${databaseName}`);
  await admin.end();
  const adminBase = new URL(adminUrl);
  adminBase.pathname = `/${databaseName}`;
  const databaseAdminUrl = adminBase.toString();
  const client = new pg.Client({ connectionString: databaseAdminUrl });
  await client.connect();
  for (const relativePath of sqlFiles) {
    await client.query(readFileSync(path.join(root, relativePath), "utf8"));
  }
  const disposablePassword = process.env.FORMS_SLICE4_APP_PASSWORD ?? "slice4disposable";
  await client.query(`ALTER ROLE bomi_login LOGIN PASSWORD '${disposablePassword.replace(/'/g, "''")}'`);
  await client.end();
  const appBase = new URL(adminUrl);
  appBase.username = appRole;
  appBase.password = disposablePassword;
  appBase.pathname = `/${databaseName}`;
  const appUrl = appBase.toString();
  return { databaseAdminUrl, appUrl, container: null };
}

export async function startDisposablePostgres({
  container,
  hostPort,
  databaseName,
  sqlFiles,
}) {
  try {
    docker(["rm", "-f", container], { stdio: "ignore" });
  } catch {
    /* noop */
  }
  docker(
    [
      "run",
      "-d",
      "--name",
      container,
      "-e",
      "POSTGRES_HOST_AUTH_METHOD=trust",
      "-p",
      `127.0.0.1:${hostPort}:5432`,
      "postgres:16-alpine",
    ],
    { stdio: "ignore" },
  );
  for (let attempt = 0; attempt < 45; attempt += 1) {
    try {
      docker(["exec", container, "pg_isready", "-U", "postgres"], { stdio: "ignore" });
      break;
    } catch {
      if (attempt === 44) throw new Error("PostgreSQL did not become ready");
      await sleep(1000);
    }
  }
  const adminUrl = `postgresql://postgres@127.0.0.1:${hostPort}/postgres`;
  const databaseAdminUrl = `postgresql://postgres@127.0.0.1:${hostPort}/${databaseName}`;
  const appUrl = `postgresql://bomi_login@127.0.0.1:${hostPort}/${databaseName}`;
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(
    `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
    [databaseName],
  );
  await admin.query(`DROP DATABASE IF EXISTS ${databaseName}`);
  await admin.query(`CREATE DATABASE ${databaseName}`);
  await admin.end();
  const client = new pg.Client({ connectionString: databaseAdminUrl });
  await client.connect();
  for (const relativePath of sqlFiles) {
    await client.query(readFileSync(path.join(root, relativePath), "utf8"));
  }
  await client.query("ALTER ROLE bomi_login LOGIN");
  await client.end();
  return { databaseAdminUrl, appUrl, container };
}

export function stopDisposablePostgres(container) {
  try {
    docker(["rm", "-f", container], { stdio: "ignore" });
  } catch {
    /* noop */
  }
}