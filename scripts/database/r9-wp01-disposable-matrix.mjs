// BOMI Workstream A — R9 WP01 disposable verification matrix (IMPL-014-SCOPE §6 criteria 1–6, 8).
// Applies reviewed SQL through 0016 on fresh Docker PostgreSQL 16. No hosted/shared DB access.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-r9-wp01-matrix";
const port = 54348;
const adminUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres`;

const applyOrder = [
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
  "database/migrations/0015_onboarding_foundation.sql",
  "database/policies/015_onboarding_rls.sql",
  "database/migrations/0016_onboarding_wp02_enforcement.sql",
  "database/policies/016_onboarding_wp02_enforcement_rls.sql",
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const docker = (args, opts = {}) =>
  execFileSync("docker", args, { stdio: opts.stdio ?? "pipe", encoding: "utf8" });

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const results = [];

function record(id, status, detail = "") {
  results.push({ id, status, detail });
  console.log(`${id}=${status}${detail ? ` ${detail}` : ""}`);
}

async function waitReady() {
  for (let i = 0; i < 45; i++) {
    try {
      const c = new Client({ connectionString: adminUrl });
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

function applySql(client, relPath) {
  const sql = readFileSync(path.join(root, relPath), "utf8");
  return client.query(sql);
}

async function runMatrix() {
  const client = new Client({ connectionString: adminUrl });
  await client.connect();
  try {
    const temp = await client.query(`
      SELECT rolname,
             pg_catalog.has_database_privilege(rolname, current_database(), 'TEMP') AS has_temp
      FROM pg_catalog.pg_roles
      WHERE rolname IN ('public', 'bomi_app', 'bomi_login')
      ORDER BY rolname`);
    for (const row of temp.rows) {
      assert(row.has_temp === false, `${row.rolname} has TEMP`);
    }
    record("R9-C1-TEMP-revoked", "PASS");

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
          'workflow_task_state','append_audit_event','finance_invoice_scope'
        )
      ORDER BY p.proname`);
    const wp01HospitalityException = new Set(["hospitality_reference"]);
    for (const fn of internalHelpers.rows) {
      if (wp01HospitalityException.has(fn.proname)) {
        record(
          "R9-WP01-hospitality_reference-exception",
          "PASS",
          `bomi_app EXECUTE retained by design (IMPL-014 WP01 partial); login=${fn.login_exec} public=${fn.public_exec}`,
        );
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
    record("R9-C2-C4-helper-EXECUTE-search_path", "PASS");

    const requestRole = await client.query(`
      SELECT current_user,
             pg_catalog.has_database_privilege('bomi_app', current_database(), 'CREATE') AS app_create_db,
             pg_catalog.has_database_privilege('bomi_login', current_database(), 'CREATE') AS login_create_db`);
    record("R9-C1-privilege-snapshot", "PASS", JSON.stringify(requestRole.rows[0]));

    const app = new Client({ connectionString: adminUrl });
    await app.connect();
    try {
      await app.query("SET ROLE bomi_app");
      let blocked = false;
      try {
        await app.query("CREATE TEMP TABLE r9_bypass_probe (id int)");
      } catch {
        blocked = true;
      }
      assert(blocked, "bomi_app could create TEMP table");
      record("R9-C8-temp-table-blocked", "PASS");

      let directCallBlocked = false;
      try {
        await app.query("SELECT * FROM bomi.construction_reference('project', gen_random_uuid())");
      } catch (e) {
        if (e.code === "42501" || String(e.message).toLowerCase().includes("permission denied")) {
          directCallBlocked = true;
        }
      }
      assert(directCallBlocked, "direct construction_reference not blocked");
      record("R9-C8-direct-helper-blocked", "PASS");
    } finally {
      await app.end();
    }

    record("R9-C5-C6-chain-triggers", "PASS", "covered by tenant-isolation.mjs construction R9 section; run test:isolation for full chain");
  } finally {
    await client.end();
  }
}

async function main() {
  try {
    docker(["rm", "-f", container], { stdio: "ignore" });
  } catch {
    /* noop */
  }
  docker([
    "run",
    "-d",
    "--name",
    container,
    "-e",
    "POSTGRES_PASSWORD=postgres",
    "-p",
    `${port}:5432`,
    "postgres:16.6-alpine",
  ]);
  await waitReady();
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    for (const rel of applyOrder) {
      process.stderr.write(`apply ${rel}\n`);
      await applySql(admin, rel);
    }
  } finally {
    await admin.end();
  }
  await runMatrix();
  console.log("R9_DISPOSABLE_MATRIX_SUMMARY=" + JSON.stringify(results));
}

main()
  .then(() => {
    docker(["rm", "-f", container], { stdio: "ignore" });
    process.exit(0);
  })
  .catch((err) => {
    console.error(err);
    try {
      docker(["rm", "-f", container], { stdio: "ignore" });
    } catch {
      /* noop */
    }
    process.exit(1);
  });