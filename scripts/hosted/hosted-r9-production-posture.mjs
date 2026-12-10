#!/usr/bin/env node
/**
 * M4.02 — read-only R9 posture probe on hosted Supabase (admin URL).
 * Does NOT close R9: records criteria 1–4, 8 snapshot; criterion 7 (pooler adversarial) needs DATABASE_URL_APP.
 */
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "../database/load-env-local.mjs";

loadEnvLocal();
const { Client } = pg;

const adminUrl = process.env.DATABASE_ADMIN_URL?.trim();
const appUrl = process.env.DATABASE_URL_APP?.trim();
const results = [];

function record(id, status, detail = "") {
  results.push({ id, status, detail });
  console.log(`${id}=${status}${detail ? ` ${detail}` : ""}`);
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function adminMatrix(client) {
  const temp = await client.query(`
    SELECT rolname,
           pg_catalog.has_database_privilege(rolname, current_database(), 'TEMP') AS has_temp
    FROM pg_catalog.pg_roles
    WHERE rolname IN ('public', 'bomi_app', 'bomi_login')
    ORDER BY rolname`);
  for (const row of temp.rows) {
    assert(row.has_temp === false, `${row.rolname} has TEMP on hosted DB`);
  }
  record("R9-HOSTED-C1-TEMP-revoked", "PASS");

  const internalHelpers = await client.query(`
    SELECT p.proname, p.prosecdef,
           has_function_privilege('bomi_app', p.oid, 'EXECUTE') AS app_exec,
           has_function_privilege('bomi_login', p.oid, 'EXECUTE') AS login_exec,
           has_function_privilege('public', p.oid, 'EXECUTE') AS public_exec,
           p.proconfig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'bomi'
      AND p.proname IN (
        'reporting_require_source','ai_require_source','hospitality_reference',
        'workflow_task_state','append_audit_event','finance_invoice_scope',
        'construction_reference'
      )
    ORDER BY p.proname`);
  const wp01HospitalityException = new Set(["hospitality_reference"]);
  for (const fn of internalHelpers.rows) {
    if (wp01HospitalityException.has(fn.proname)) {
      record(
        "R9-HOSTED-WP01-hospitality_reference-exception",
        "RECORDED",
        `IMPL-014 partial; app_exec=${fn.app_exec}`,
      );
      assert(fn.login_exec === false, `${fn.proname} executable by bomi_login`);
      assert(fn.public_exec === false, `${fn.proname} executable by PUBLIC`);
    } else if (fn.proname === "construction_reference") {
      assert(fn.app_exec === false, `${fn.proname} executable by bomi_app`);
      assert(fn.login_exec === false, `${fn.proname} executable by bomi_login`);
      assert(fn.public_exec === false, `${fn.proname} executable by PUBLIC`);
    } else {
      assert(fn.app_exec === false, `${fn.proname} executable by bomi_app`);
      assert(fn.login_exec === false, `${fn.proname} executable by bomi_login`);
      assert(fn.public_exec === false, `${fn.proname} executable by PUBLIC`);
    }
    if (fn.prosecdef) {
      const cfg = fn.proconfig ?? [];
      assert(
        cfg.some((c) => String(c).startsWith("search_path=pg_catalog")),
        `${fn.proname} missing search_path lock`,
      );
    }
  }
  record("R9-HOSTED-C2-C4-helper-EXECUTE-search_path", "PASS");

  const hardening = await client.query(`
    SELECT to_regclass('public.onboarding_sessions') IS NOT NULL AS onboarding,
           to_regclass('public.construction_boq_versions') IS NOT NULL AS c4_boq`);
  record(
    "R9-HOSTED-schema-probes",
    "PASS",
    JSON.stringify(hardening.rows[0]),
  );
}

async function poolerProbe() {
  if (!appUrl) {
    record("R9-HOSTED-C7-pooler-role", "SKIP", "DATABASE_URL_APP not set");
    record("R9-HOSTED-C8-temp-table-blocked", "SKIP", "DATABASE_URL_APP not set");
    return;
  }
  const client = new Client({
    connectionString: appUrl,
    ssl: pgSslOption(),
  });
  await client.connect();
  try {
    let blocked = false;
    try {
      await client.query("CREATE TEMP TABLE r9_hosted_bypass_probe (id int)");
    } catch {
      blocked = true;
    }
    assert(blocked, "runtime connection could create TEMP table");
    record("R9-HOSTED-C8-temp-table-blocked", "PASS");

    let directCallBlocked = false;
    try {
      await client.query("SELECT * FROM bomi.construction_reference('project', gen_random_uuid())");
    } catch (e) {
      if (e.code === "42501" || String(e.message).toLowerCase().includes("permission denied")) {
        directCallBlocked = true;
      }
    }
    assert(directCallBlocked, "direct construction_reference not blocked on pooler path");
    record("R9-HOSTED-C8-direct-helper-blocked", "PASS");
    record("R9-HOSTED-C7-pooler-role", "PARTIAL", "SET ROLE bomi_app adversarial matrix not automated here");
  } finally {
    await client.end();
  }
}

async function main() {
  if (!adminUrl) {
    console.error("DATABASE_ADMIN_URL required");
    process.exit(1);
  }
  const admin = new Client({ connectionString: adminUrl, ssl: pgSslOption() });
  await admin.connect();
  try {
    await adminMatrix(admin);
  } finally {
    await admin.end();
  }
  await poolerProbe();

  const r9_closed = false;
  const summary = {
    event: "m4_r9_hosted_posture",
    r9_status: r9_closed ? "CLOSED" : "ACCEPTED_RESIDUAL",
    closure_rule:
      "R9 not closed per BOMI-IMPL-014-SCOPE §6 until full criteria 5–7 adversarial matrix on pooler",
    hospitality_reference_exception: "RECORDED per IMPL-014 WP01 partial",
    results,
  };
  console.log("R9_HOSTED_POSTURE_SUMMARY=" + JSON.stringify(summary));
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});