#!/usr/bin/env node
/**
 * Read-only RLS origin investigation: hosted Supabase + disposable PG16 control.
 * Writes JSON to .local/sc-pay-int01-rls-origin-investigation.json
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, poolerPgClientOptions } from "./load-env-local.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const M43 = readFileSync(path.join(root, "database/migrations/0043_commerce_payment_connections.sql"), "utf8");

async function collect(client, label) {
  const q = async (name, sql) => {
    try {
      return { name, rows: (await client.query(sql)).rows };
    } catch (e) {
      return { name, error: e.message };
    }
  };
  const partial = await q("partial_tables", `
    SELECT c.relname, c.relrowsecurity AS rls_on, c.relforcerowsecurity AS force_rls,
           pg_get_userbyid(c.relowner) AS owner
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname IN (
      'commerce_business_payment_connection','commerce_business_payment_connection_event')`);
  const extensions = await q("extensions", `
    SELECT extname, extversion FROM pg_extension ORDER BY 1`);
  const event_triggers = await q("event_triggers", `
    SELECT evtname, evtevent, evtenabled::text, evttags FROM pg_event_trigger ORDER BY 1`);
  const rls_auto_enable = await q("rls_auto_enable_def", `
    SELECT pg_get_functiondef(p.oid) AS def FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname='rls_auto_enable'`);
  const rls_triggers = await q("triggers_on_partial", `
    SELECT tgname, c.relname, pg_get_triggerdef(t.oid, true) AS def
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND NOT t.tgisinternal
      AND c.relname LIKE 'commerce_business_payment_connection%'`);
  const settings = await q("rls_settings", `
    SELECT name, setting, source FROM pg_settings
    WHERE name ILIKE '%rls%' OR name IN ('session_preload_libraries', 'shared_preload_libraries')`);
  const ddl_capture = await q("pg_stat_statements_skip", `SELECT 1 AS stub`);
  return { label, collected_utc: new Date().toISOString(), partial, extensions, event_triggers, rls_auto_enable, rls_triggers, settings };
}

async function disposableControl() {
  const container = "bomi-rls-origin-control";
  const port = 54356;
  const url = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres`;
  const docker = (a) => execFileSync("docker", a, { stdio: "ignore" });
  try {
    docker(["rm", "-f", container]);
  } catch {}
  docker(["run", "-d", "--name", container, "-e", "POSTGRES_PASSWORD=postgres", "-p", `127.0.0.1:${port}:5432`, "postgres:16-alpine"]);
  let client;
  for (let i = 0; i < 45; i++) {
    const c = new pg.Client({ connectionString: url });
    try {
      await c.connect();
      client = c;
      break;
    } catch {
      await c.end().catch(() => {});
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  if (!client) throw new Error("control db not ready");
  await client.query(`CREATE TABLE tenants (id uuid PRIMARY KEY)`);
  await client.query(`CREATE TABLE businesses (tenant_id uuid, id uuid, PRIMARY KEY (tenant_id, id), FOREIGN KEY (tenant_id) REFERENCES tenants(id))`);
  await client.query(`CREATE TABLE commerce_payment_provider_registry (provider_key text PRIMARY KEY)`);
  await client.query(`INSERT INTO commerce_payment_provider_registry VALUES ('mock')`);
  await client.query(`CREATE TABLE user_accounts (id uuid PRIMARY KEY)`);
  const before = await client.query(`
    SELECT false AS exists_before`);
  const m43sql = M43.replace(/-- Public commerce[\s\S]*/m, "");
  await client.query(m43sql);
  const after = await client.query(`
    SELECT c.relname, c.relrowsecurity AS rls_on, c.relforcerowsecurity AS force_rls
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname LIKE 'commerce_business_payment_connection%'`);
  const control = await collect(client, "disposable_pg16_vanilla");
  control.m43_only_rls_after = after.rows;
  await client.end();
  docker(["rm", "-f", container]);
  return control;
}

loadEnvLocal();
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url) throw new Error("DATABASE_ADMIN_URL required");
const hosted = new pg.Client(poolerPgClientOptions(url));
process.env.SUPABASE_POOLER_SSL_NO_VERIFY = process.env.SUPABASE_POOLER_SSL_NO_VERIFY ?? "1";
await hosted.connect();
const hostedReport = await collect(hosted, "hosted_supabase_wadhuazwjgyvdcfceunu");
await hosted.end();

const controlReport = await disposableControl();
const out = {
  migration_0043_enables_rls: M43.toLowerCase().includes("row level security"),
  hosted: hostedReport,
  control: controlReport,
};
mkdirSync(path.join(root, ".local"), { recursive: true });
const outPath = path.join(root, ".local/sc-pay-int01-rls-origin-investigation.json");
writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log(JSON.stringify({ event: "rls_origin_investigation", outPath, hosted_event_triggers: hostedReport.event_triggers.rows?.length, control_m43_rls: controlReport.m43_only_rls_after }, null, 2));