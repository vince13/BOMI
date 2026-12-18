#!/usr/bin/env node
/**
 * SC-PAY INT-01 R3/R4 disposable rehearsal (local only).
 * Scenario 1: clean WP2 + INT-01 apply at current repo.
 * Scenario 2: partial 0043 stub + R3 cleanup SQL + full INT-01 apply.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import {
  STOREFRONT_COMMERCE_SCHEMA_FILES,
  STOREFRONT_COMMERCE_SC_PAY_WP1_FILES,
  STOREFRONT_COMMERCE_SC_PAY_INT01_FILES,
} from "./storefront-commerce-schema.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-sc-pay-r3r4-rehearsal";
const port = 54355;
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres`;
const docker = (a) => execFileSync("docker", a, { stdio: "ignore" });
const log = (o) => console.log(JSON.stringify(o));

async function waitDb() {
  for (let i = 0; i < 60; i++) {
    const c = new pg.Client({ connectionString: url });
    try {
      await c.connect();
      await c.end();
      return new pg.Client({ connectionString: url });
    } catch {
      await c.end().catch(() => {});
      await new Promise((r) => setTimeout(r, 800));
    }
  }
  throw new Error("db not ready");
}

async function apply(client, files) {
  for (const f of files) {
    await client.query(readFileSync(path.join(root, f), "utf8"));
  }
}

async function verifyState(client, label) {
  const r = await client.query(`
    SELECT
      to_regclass('public.commerce_business_payment_connection') IS NOT NULL AS conn,
      to_regclass('public.commerce_business_payment_connection_secret') IS NOT NULL AS secret,
      to_regprocedure('bomi.commerce_public_cod_allowed(uuid)') IS NOT NULL AS cod_fn,
      (
        SELECT pg_get_constraintdef(oid) LIKE '%late_success_review%'
        FROM pg_constraint WHERE conname = 'commerce_payment_provider_events_apply_result_check'
      ) AS late_success_check,
      (
        SELECT c.relforcerowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname='public' AND c.relname='commerce_business_payment_connection_secret'
      ) AS secret_force_rls,
      (
        SELECT count(*)::int FROM information_schema.table_privileges
        WHERE table_name='commerce_business_payment_connection_secret' AND grantee='bomi_app' AND privilege_type='SELECT'
      ) AS app_secret_select
  `);
  const owners = await client.query(`
    SELECT c.relname, pg_get_userbyid(c.relowner) AS owner
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind='r' AND c.relname IN (
      'commerce_payment_intents','commerce_business_payment_connection',
      'commerce_business_payment_connection_secret')
  `);
  const ok =
    r.rows[0].conn &&
    r.rows[0].secret &&
    r.rows[0].cod_fn &&
    r.rows[0].late_success_check &&
    r.rows[0].secret_force_rls === true &&
    r.rows[0].app_secret_select === 0 &&
    owners.rows.every((x) => x.owner === "postgres");
  return { label, ok, ...r.rows[0], owners: owners.rows };
}

async function scenario1(client) {
  await apply(client, STOREFRONT_COMMERCE_SCHEMA_FILES);
  await apply(client, STOREFRONT_COMMERCE_SC_PAY_WP1_FILES);
  await apply(client, STOREFRONT_COMMERCE_SC_PAY_INT01_FILES);
  return verifyState(client, "scenario1_clean_install");
}

async function scenario2(client) {
  await apply(client, STOREFRONT_COMMERCE_SCHEMA_FILES);
  await apply(client, STOREFRONT_COMMERCE_SC_PAY_WP1_FILES);
  await apply(client, [STOREFRONT_COMMERCE_SC_PAY_INT01_FILES[0]]);
  await client.query(`CREATE TABLE IF NOT EXISTS public._sc_pay_gate_c_probe (id int)`);
  let cleanup = readFileSync(path.join(root, "scripts/database/sc-pay-int01-r3-cleanup-staging.sql"), "utf8");
  cleanup = cleanup.replace(/^BEGIN;\s*/m, "").replace(/-- Operator: COMMIT.*/s, "");
  await client.query("BEGIN");
  await client.query(cleanup);
  await client.query("COMMIT");
  await apply(client, STOREFRONT_COMMERCE_SC_PAY_INT01_FILES);
  return verifyState(client, "scenario2_partial_cleanup_reapply");
}

async function main() {
  const report = { event: "sc_pay_int01_r3r4_rehearsal", scenarios: [] };
  try {
    docker(["rm", "-f", container]);
  } catch {}
  docker(["run", "-d", "--name", container, "-e", "POSTGRES_PASSWORD=postgres", "-p", `127.0.0.1:${port}:5432`, "postgres:16-alpine"]);

  let admin = await waitDb();
  try {
    report.scenarios.push(await scenario1(admin));
    await admin.end();
    docker(["rm", "-f", container]);
    docker(["run", "-d", "--name", container, "-e", "POSTGRES_PASSWORD=postgres", "-p", `127.0.0.1:${port}:5432`, "postgres:16-alpine"]);
    admin = await waitDb();
    report.scenarios.push(await scenario2(admin));
    report.all_ok = report.scenarios.every((s) => s.ok);
  } finally {
    await admin.end().catch(() => {});
    docker(["rm", "-f", container]);
  }
  const reportJson = JSON.stringify(report, null, 2);
  mkdirSync(path.join(root, ".local"), { recursive: true });
  writeFileSync(path.join(root, ".local/sc-pay-int01-r3r4-rehearsal-report.json"), reportJson);
  console.log(reportJson);
  process.exit(report.all_ok ? 0 : 1);
}

main().catch((e) => {
  console.error(JSON.stringify({ event: "sc_pay_int01_r3r4_rehearsal_fail", error: e.message }));
  process.exit(1);
});