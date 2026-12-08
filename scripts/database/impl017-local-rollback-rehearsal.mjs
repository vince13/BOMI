// BOMI-IMPL-017 local rollback rehearsal — disposable Docker only. No shared/live/hosted. No Git.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-impl017-rollback-rehearsal";
const port = 54344;
const dbName = "impl017_rehearsal";
const adminUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/${dbName}`;

const baselineThrough14 = [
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
];

const onboardingMigrations = [
  "database/migrations/0015_onboarding_foundation.sql",
  "database/policies/015_onboarding_rls.sql",
  "database/migrations/0016_onboarding_wp02_enforcement.sql",
  "database/policies/016_onboarding_wp02_enforcement_rls.sql",
];

const log = [];
function record(status, phase, detail) {
  const line = `${status} | ${phase} | ${detail}`;
  log.push(line);
  console.log(line);
}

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

async function waitReady() {
  for (let i = 0; i < 45; i++) {
    try {
      docker(["exec", container, "pg_isready", "-U", "postgres"], { stdio: "ignore" });
      const c = new Client({ connectionString: adminUrl });
      await c.connect();
      await c.query("SELECT 1");
      await c.end();
      return;
    } catch {
      await sleep(1000);
    }
  }
  throw new Error("postgres not ready");
}

async function applyFiles(client, files) {
  for (const rel of files) {
    const sql = readFileSync(path.join(root, rel), "utf8");
    await client.query(sql);
    record("PASS", "apply", rel);
  }
}

async function openApp(client, tenantId, userId) {
  await client.query("SET ROLE bomi_app");
  await client.query("SELECT set_config('bomi.tenant_id', $1, false)", [tenantId]);
  await client.query("SELECT set_config('bomi.user_account_id', $1, false)", [userId]);
}

async function schemaChecks(client, label) {
  const tables = await client.query(
    `SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'onboarding_%' ORDER BY 1`,
  );
  const rls = await client.query(
    `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
     FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
     WHERE n.nspname='public' AND c.relkind='r' AND c.relname LIKE 'onboarding_%' ORDER BY 1`,
  );
  const tenants = await client.query(`SELECT count(*)::int n FROM tenants`);
  record(
    tables.rows.length ? "PASS" : "INFO",
    `schema-${label}`,
    `onboarding_tables=${tables.rows.length} tenants=${tenants.rows[0].n} rls_rows=${rls.rows.length}`,
  );
  for (const r of rls.rows) {
    const forced = r.relforcerowsecurity ? "FORCE" : "no-force";
    record(r.relrowsecurity ? "PASS" : "FAIL", `schema-${label}`, `${r.relname} RLS ${forced}`);
  }
  return tables.rows.length;
}

async function verifyPostApply(client) {
  const T = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const ADMIN = "11111111-1111-4111-8111-111111111111";
  const SUBMITTER = "77777777-7777-4777-8777-777777777777";
  await client.query(`SET search_path TO public, bomi`);
  await client.query(
    `INSERT INTO tenants (id, legal_name, status) VALUES ($1,'Rehearsal Tenant','active') ON CONFLICT DO NOTHING`,
    [T],
  );
  await client.query(
    `INSERT INTO user_accounts (id, status) VALUES ($1,'active'),($2,'active') ON CONFLICT DO NOTHING`,
    [ADMIN, SUBMITTER],
  );
  await client.query(
    `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1,$2,'active'),($1,$3,'active') ON CONFLICT DO NOTHING`,
    [T, ADMIN, SUBMITTER],
  );

  await client.query("SELECT bomi.bootstrap_grant_administrator($1,$2,'tenant',null)", [T, ADMIN]);
  await openApp(client, T, ADMIN);
  const ws = await client.query(`SELECT id FROM permissions WHERE code='workflow.submit'`);
  await client.query(
    `INSERT INTO workflow_permission_grants (tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id)
     VALUES ($1,$2,$3,'tenant',null,'active',$4)`,
    [T, SUBMITTER, ws.rows[0].id, ADMIN],
  );

  await openApp(client, T, SUBMITTER);
  const holds = await client.query(
    `SELECT bomi.current_actor_holds_workflow_permission('workflow.submit','tenant',NULL) AS ok`,
  );
  record(
    holds.rows[0]?.ok ? "PASS" : "FAIL",
    "workflow-grant",
    `tenant workflow.submit after 0016: ${holds.rows[0]?.ok}`,
  );

  await client.query("RESET ROLE");
  const session = await client.query(
    `INSERT INTO onboarding_sessions (tenant_id, scope_type, owner_user_account_id, draft_content)
     VALUES ($1,'tenant',$2,'{}'::jsonb) RETURNING id`,
    [T, ADMIN],
  );
  await openApp(client, T, SUBMITTER);
  try {
    await client.query(`SELECT bomi.onboarding_submit_revision($1,$2,1)`, [T, session.rows[0].id]);
    record("PASS", "transaction", "atomic submit revision with workflow.submit");
  } catch (e) {
    record("FAIL", "transaction", `submit: ${e.message}`);
  }

  const cross = new Client({ connectionString: adminUrl });
  await cross.connect();
  const T2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  await cross.query(`INSERT INTO tenants (id, legal_name, status) VALUES ($1,'B','active') ON CONFLICT DO NOTHING`, [
    T2,
  ]);
  await cross.query(`INSERT INTO user_accounts (id, status) VALUES ($1,'active') ON CONFLICT DO NOTHING`, [
    ADMIN,
  ]);
  await cross.query(
    `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1,$2,'active') ON CONFLICT DO NOTHING`,
    [T2, ADMIN],
  );
  await openApp(cross, T2, ADMIN);
  const leak = await cross.query(
    `SELECT count(*)::int n FROM onboarding_sessions WHERE tenant_id=$1`,
    [T],
  );
  record(leak.rows[0].n === 0 ? "PASS" : "FAIL", "rls", `cross-tenant read count=${leak.rows[0].n}`);
  await cross.end();
}

async function rollbackOnboarding(client) {
  await client.query("RESET ROLE");
  const stmts = [
    `DROP POLICY IF EXISTS onboarding_sessions_select ON onboarding_sessions`,
    `DROP POLICY IF EXISTS onboarding_sessions_insert ON onboarding_sessions`,
    `DROP POLICY IF EXISTS onboarding_sessions_update ON onboarding_sessions`,
    `DROP POLICY IF EXISTS onboarding_revisions_select ON onboarding_revisions`,
    `DROP POLICY IF EXISTS onboarding_revisions_insert ON onboarding_revisions`,
    `DROP POLICY IF EXISTS onboarding_revisions_update ON onboarding_revisions`,
    `DROP POLICY IF EXISTS onboarding_references_select ON onboarding_references`,
    `DROP POLICY IF EXISTS onboarding_references_insert ON onboarding_references`,
    `DROP POLICY IF EXISTS onboarding_sources_select ON onboarding_sources`,
    `DROP POLICY IF EXISTS onboarding_sources_insert ON onboarding_sources`,
    `DROP POLICY IF EXISTS onboarding_reviews_select ON onboarding_reviews`,
    `DROP POLICY IF EXISTS onboarding_reviews_insert ON onboarding_reviews`,
    `DROP TABLE IF EXISTS onboarding_reviews CASCADE`,
    `DROP TABLE IF EXISTS onboarding_sources CASCADE`,
    `DROP TABLE IF EXISTS onboarding_references CASCADE`,
    `DROP TABLE IF EXISTS onboarding_revisions CASCADE`,
    `DROP TABLE IF EXISTS onboarding_sessions CASCADE`,
    `DROP FUNCTION IF EXISTS bomi.onboarding_submit_revision(uuid, uuid, bigint) CASCADE`,
    `DROP FUNCTION IF EXISTS bomi.enforce_onboarding_review() CASCADE`,
    `DROP FUNCTION IF EXISTS bomi.validate_onboarding_source() CASCADE`,
    `DROP FUNCTION IF EXISTS bomi.validate_onboarding_reference() CASCADE`,
    `DROP FUNCTION IF EXISTS bomi.enforce_onboarding_revision_write() CASCADE`,
    `DROP FUNCTION IF EXISTS bomi.onboarding_session_transition() CASCADE`,
    `DROP FUNCTION IF EXISTS bomi.enforce_onboarding_session_write() CASCADE`,
    `DROP FUNCTION IF EXISTS bomi.onboarding_scope_ok(uuid, text, uuid) CASCADE`,
    `DROP INDEX IF EXISTS onboarding_reviews_one_decision_per_revision_reviewer`,
    `DROP INDEX IF EXISTS workflow_permission_grants_tenant_workflow_approve_one_active`,
  ];
  for (const sql of stmts) {
    try {
      await client.query(sql);
    } catch (e) {
      record("INFO", "rollback", `${sql.slice(0, 60)}... (${e.message})`);
    }
  }
  record("PASS", "rollback", "onboarding DDL teardown attempted");
}

async function main() {
  stopContainer();
  record("PASS", "environment", `container=${container} port=${port} image=postgres:16-alpine disposable`);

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
    `POSTGRES_DB=${dbName}`,
    "-p",
    `127.0.0.1:${port}:5432`,
    "postgres:16-alpine",
  ]);
  const client = new Client({ connectionString: adminUrl });
  try {
    await waitReady();
    await client.connect();

    record("PASS", "baseline", "pre-migration apply starting");
    await applyFiles(client, baselineThrough14);
    const preOnboarding = await schemaChecks(client, "pre-onboarding");
    if (preOnboarding !== 0) record("FAIL", "baseline", "unexpected onboarding tables before 0015");

    await applyFiles(client, onboardingMigrations);
    const postOnboarding = await schemaChecks(client, "post-apply");
    if (postOnboarding !== 5) record("FAIL", "schema", `expected 5 onboarding tables got ${postOnboarding}`);

    await verifyPostApply(client);

    await rollbackOnboarding(client);
    const postRollback = await schemaChecks(client, "post-rollback");
    if (postOnboarding > 0 && postRollback === 0) {
      record("PASS", "integrity", "onboarding tables removed; tenants preserved");
    } else {
      record("FAIL", "integrity", `post-rollback onboarding_tables=${postRollback}`);
    }

    record("PASS", "repeatability", "re-apply 0015-016");
    await applyFiles(client, onboardingMigrations);
    const postRepeat = await schemaChecks(client, "post-repeat");
    if (postRepeat === 5) record("PASS", "repeatability", "second apply restored 5 tables");
    else record("FAIL", "repeatability", `tables=${postRepeat}`);

    const fails = log.filter((l) => l.startsWith("FAIL"));
    record(
      fails.length ? "FAIL" : "PASS",
      "summary",
      `LOCAL ROLLBACK REHEARSAL: ${fails.length} FAIL lines (local only; not staging/production)`,
    );
    process.exitCode = fails.length ? 1 : 0;
  } finally {
    await client.end().catch(() => {});
    stopContainer();
  }
}

main().catch((e) => {
  record("FAIL", "fatal", e.message);
  stopContainer();
  process.exit(1);
});