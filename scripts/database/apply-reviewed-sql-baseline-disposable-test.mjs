// Disposable validation: reviewed baseline under superuser (Docker) and Supabase-shaped postgres (optional URL).
import { execFileSync } from "node:child_process";
import pg from "pg";
import {
  applyReviewedSqlBaseline,
  verifyHardenedRoleAttributes,
  migrationRoleIsSuperuser,
} from "./reviewed-sql-baseline.mjs";

const { Client } = pg;
const container = "bomi-baseline-priv-test-pg";
const port = 54331;
const dbName = "bomi_baseline_priv";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const docker = (args, opts = {}) =>
  execFileSync("docker", args, { stdio: opts.stdio ?? "pipe", encoding: "utf8" });

function stopContainer() {
  try {
    docker(["rm", "-f", container], { stdio: "ignore" });
  } catch {
    /* noop */
  }
}

async function waitReady(url) {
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

async function recreateDb(adminUrl, name) {
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(
    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()",
    [name],
  );
  await admin.query(`DROP DATABASE IF EXISTS ${name}`);
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.end();
}

async function runPhase(label, databaseUrl, { skipPostgresCleanup = false } = {}) {
  console.log(`\n=== ${label} ===`);
  const adminBase = databaseUrl.replace(/\/[^/]+$/, "/postgres");
  const targetDb = databaseUrl.split("/").pop() || "postgres";
  if (targetDb !== "postgres") {
    await recreateDb(adminBase, targetDb);
  } else if (skipPostgresCleanup) {
    const probe = new Client({ connectionString: databaseUrl });
    await probe.connect();
    const t = await probe.query("SELECT to_regclass('public.tenants') AS tenants");
    await probe.end();
    if (t.rows[0]?.tenants) {
      throw new Error(
        "target postgres database is not empty (public.tenants exists); run supabase db reset or use a fresh database",
      );
    }
  } else {
    const admin = new Client({ connectionString: adminBase });
    await admin.connect();
    await admin.query("DROP SCHEMA IF EXISTS bomi CASCADE");
    await admin.query(
      `DO $$ DECLARE r RECORD; BEGIN
         FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE 'pg_%'
         LOOP EXECUTE 'DROP TABLE IF EXISTS public.' || quote_ident(r.tablename) || ' CASCADE'; END LOOP;
       END $$`,
    );
    await admin.query("DROP OWNED BY bomi_app CASCADE").catch(() => {});
    await admin.query("DROP OWNED BY bomi_login CASCADE").catch(() => {});
    await admin.query("DROP ROLE IF EXISTS bomi_login");
    await admin.query("DROP ROLE IF EXISTS bomi_app");
    await admin.end();
  }

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const isSuper = await migrationRoleIsSuperuser(client);
    console.log(`session superuser=${isSuper}`);
    await applyReviewedSqlBaseline(client, { verbose: true });
    await verifyHardenedRoleAttributes(client, "bomi_app");
    await verifyHardenedRoleAttributes(client, "bomi_login");
    const grant = await client.query(
      `SELECT 1 FROM pg_auth_members m
       JOIN pg_roles r ON r.oid = m.roleid
       JOIN pg_roles mbr ON mbr.oid = m.member
       WHERE r.rolname = 'bomi_app' AND mbr.rolname = 'bomi_login'`,
    );
    if (grant.rows.length !== 1) {
      throw new Error("expected GRANT bomi_app TO bomi_login");
    }
    const tenants = await client.query(
      "SELECT relrowsecurity, relforcerowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'tenants'",
    );
    if (tenants.rows.length !== 1) {
      throw new Error("tenants table missing after baseline");
    }
    if (!tenants.rows[0].relrowsecurity || !tenants.rows[0].relforcerowsecurity) {
      throw new Error("tenants must have RLS and FORCE RLS");
    }
    console.log(`PASS ${label}`);
    return true;
  } finally {
    await client.end();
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
    "-p",
    `127.0.0.1:${port}:5432`,
    "postgres:16-alpine",
  ]);
  let exitCode = 1;
  try {
    const superUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/${dbName}`;
    await waitReady(`postgresql://postgres:postgres@127.0.0.1:${port}/postgres`);
    await recreateDb(`postgresql://postgres:postgres@127.0.0.1:${port}/postgres`, dbName);
    await runPhase("disposable superuser postgres:16", superUrl);

    const supabaseUrl =
      process.env.BOMI_STAGING_DATABASE_URL ??
      process.env.SUPABASE_SHAPE_DATABASE_URL ??
      (process.env.RUN_BOMI_STAGING_BASELINE_TEST === "1"
        ? "postgresql://postgres:postgres@127.0.0.1:54352/postgres"
        : null);
    if (supabaseUrl) {
      await runPhase("Supabase-shaped migration role", supabaseUrl, {
        skipPostgresCleanup: true,
      });
    } else {
      console.log(
        "\nSKIP Supabase-shaped phase (set RUN_BOMI_STAGING_BASELINE_TEST=1 or BOMI_STAGING_DATABASE_URL)",
      );
    }
    exitCode = 0;
  } finally {
    stopContainer();
  }
  process.exit(exitCode);
}

main().catch((err) => {
  console.error(err);
  stopContainer();
  process.exit(1);
});