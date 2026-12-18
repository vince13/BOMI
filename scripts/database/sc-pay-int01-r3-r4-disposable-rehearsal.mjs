#!/usr/bin/env node
/**
 * SC-PAY INT-01 R3/R4 disposable rehearsal (local only).
 * Scenario 1: clean WP2 + INT-01 apply.
 * Scenario 2: partial 0043 (+ Supabase-like RLS) + probe + R3 cleanup + full INT-01.
 * Scenario 3: transactional INT-01 apply then ROLLBACK (objects absent post-rollback).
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
const database = "bomi_sc_pay_int01_r3r4";
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/${database}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const docker = (a) => execFileSync("docker", a, { stdio: "ignore" });

async function startDatabase() {
  try {
    docker(["rm", "-f", container]);
  } catch {}
  docker([
    "run",
    "-d",
    "--name",
    container,
    "-e",
    "POSTGRES_PASSWORD=postgres",
    "-e",
    `POSTGRES_DB=${database}`,
    "-p",
    `127.0.0.1:${port}:5432`,
    "postgres:16-alpine",
  ]);
  for (let i = 0; i < 60; i += 1) {
    const c = new pg.Client({ connectionString: url });
    try {
      await c.connect();
      await c.query("SET statement_timeout = '180s'");
      return c;
    } catch {
      await c.end().catch(() => {});
      await sleep(1000);
    }
  }
  throw new Error("database not ready");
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
  await client.query(`
    ALTER TABLE public.commerce_business_payment_connection ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.commerce_business_payment_connection_event ENABLE ROW LEVEL SECURITY`);
  await client.query(`CREATE TABLE IF NOT EXISTS public._sc_pay_gate_c_probe (id int)`);
  let cleanup = readFileSync(path.join(root, "scripts/database/sc-pay-int01-r3-cleanup-staging.sql"), "utf8");
  cleanup = cleanup.replace(/^BEGIN;\s*/m, "").replace(/\n-- Operator:[\s\S]*$/m, "");
  await client.query("BEGIN");
  await client.query(cleanup);
  await client.query("COMMIT");
  const pre = await client.query(`
    SELECT to_regclass('public.commerce_business_payment_connection') IS NULL AS partial_gone,
           to_regclass('public.commerce_payment_intents') IS NOT NULL AS wp1_intents_remain`);
  await apply(client, STOREFRONT_COMMERCE_SC_PAY_INT01_FILES);
  const v = await verifyState(client, "scenario2_partial_cleanup_reapply");
  return { ...v, pre_cleanup_checks: pre.rows[0] };
}

async function scenario3Rollback(client) {
  await apply(client, STOREFRONT_COMMERCE_SCHEMA_FILES);
  await apply(client, STOREFRONT_COMMERCE_SC_PAY_WP1_FILES);
  const baseline = await client.query(`
    SELECT to_regclass('public.commerce_business_payment_connection') IS NULL AS no_conn,
           to_regprocedure('bomi.commerce_public_cod_allowed(uuid)') IS NULL AS no_cod`);
  await client.query("BEGIN");
  try {
    for (const f of STOREFRONT_COMMERCE_SC_PAY_INT01_FILES) {
      await client.query(readFileSync(path.join(root, f), "utf8"));
    }
    const inTxn = await client.query(`
      SELECT to_regclass('public.commerce_business_payment_connection') IS NOT NULL AS conn_in_txn`);
    if (!inTxn.rows[0].conn_in_txn) throw new Error("expected INT-01 objects in open transaction");
    await client.query("ROLLBACK");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  }
  const after = await client.query(`
    SELECT to_regclass('public.commerce_business_payment_connection') IS NULL AS no_conn,
           to_regprocedure('bomi.commerce_public_cod_allowed(uuid)') IS NULL AS no_cod,
           to_regclass('public.commerce_payment_intents') IS NOT NULL AS wp1_ok`);
  const ok =
    baseline.rows[0].no_conn &&
    baseline.rows[0].no_cod &&
    after.rows[0].no_conn &&
    after.rows[0].no_cod &&
    after.rows[0].wp1_ok;
  return { label: "scenario3_txn_rollback", ok, after: after.rows[0] };
}

function writeReport(report) {
  const reportJson = JSON.stringify(report, null, 2);
  mkdirSync(path.join(root, ".local"), { recursive: true });
  const outPath = path.join(root, ".local/sc-pay-int01-r3r4-rehearsal-report.json");
  writeFileSync(outPath, reportJson);
  console.log(reportJson);
}

async function main() {
  const report = { event: "sc_pay_int01_r3r4_rehearsal", collected_utc: new Date().toISOString(), scenarios: [] };
  let admin = null;
  try {
    admin = await startDatabase();
    report.scenarios.push(await scenario1(admin));
    await admin.end();
    admin = null;

    admin = await startDatabase();
    report.scenarios.push(await scenario2(admin));
    await admin.end();
    admin = null;

    admin = await startDatabase();
    report.scenarios.push(await scenario3Rollback(admin));
    report.all_ok = report.scenarios.every((s) => s.ok);
  } catch (e) {
    report.all_ok = false;
    report.error = e.message;
    throw e;
  } finally {
    if (admin) await admin.end().catch(() => {});
    try {
      docker(["rm", "-f", container]);
    } catch {}
    writeReport(report);
  }
  return report.all_ok ? 0 : 1;
}

main()
  .then((code) => process.exit(code))
  .catch((e) => {
    console.error(JSON.stringify({ event: "sc_pay_int01_r3r4_rehearsal_fail", error: e.message }));
    process.exit(1);
  });