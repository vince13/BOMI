// BOMI-IMPL-017 full 0016 platform rollback verification — disposable Docker only.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-impl017-0016-rollback";
const port = 54345;
const dbName = "impl017_0016_verify";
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

const onboardingPre16 = [
  "database/migrations/0015_onboarding_foundation.sql",
  "database/policies/015_onboarding_rls.sql",
];

const m16 = "database/migrations/0016_onboarding_wp02_enforcement.sql";
const p16 = "database/policies/016_onboarding_wp02_enforcement_rls.sql";

const log = [];
function record(status, phase, detail) {
  const line = `${status} | ${phase} | ${detail}`;
  log.push(line);
  console.log(line);
}

function norm(s) {
  return s.replace(/\s+/g, " ").trim();
}

function extractBomiFunction(rel, name) {
  const sql = readFileSync(path.join(root, rel), "utf8");
  const re = new RegExp(
    `CREATE OR REPLACE FUNCTION bomi\\.${name}[\\s\\S]*?^\\$\\$;`,
    "m",
  );
  const m = sql.match(re);
  if (!m) throw new Error(`function ${name} not found in ${rel}`);
  return m[0];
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
    await client.query(readFileSync(path.join(root, rel), "utf8"));
    record("PASS", "apply", rel);
  }
}

async function snapshot(client) {
  const constraint = await client.query(
    `SELECT pg_get_constraintdef(oid) AS def
     FROM pg_constraint WHERE conname = 'workflow_permission_grants_scope_type_check'`,
  );
  const nullable = await client.query(
    `SELECT is_nullable FROM information_schema.columns
     WHERE table_name = 'workflow_permission_grants' AND column_name = 'scope_id'`,
  );
  const helper = await client.query(
    `SELECT pg_get_functiondef(p.oid) AS def
     FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'bomi' AND p.proname = 'current_actor_holds_workflow_permission'`,
  );
  const privs = await client.query(
    `SELECT grantee, privilege_type FROM information_schema.routine_privileges
     WHERE specific_schema = 'bomi' AND routine_name = 'current_actor_holds_workflow_permission'
     ORDER BY grantee, privilege_type`,
  );
  const idx = await client.query(
    `SELECT indexname FROM pg_indexes
     WHERE tablename IN ('workflow_permission_grants','onboarding_reviews')
       AND indexname IN (
         'workflow_permission_grants_tenant_workflow_approve_one_active',
         'onboarding_reviews_one_decision_per_revision_reviewer'
       )`,
  );
  const wpgRls = await client.query(
    `SELECT c.relrowsecurity, c.relforcerowsecurity
     FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relname = 'workflow_permission_grants'`,
  );
  return {
    constraint: constraint.rows[0]?.def ?? null,
    scopeIdNullable: nullable.rows[0]?.is_nullable,
    helper: helper.rows[0]?.def ?? null,
    privs: privs.rows.map((r) => `${r.grantee}:${r.privilege_type}`).join(","),
    idx: idx.rows.map((r) => r.indexname).sort(),
    wpgRls: wpgRls.rows[0],
  };
}

async function openApp(client, tenantId, userId) {
  await client.query("SET ROLE bomi_app");
  await client.query("SELECT set_config('bomi.tenant_id', $1, false)", [tenantId]);
  await client.query("SELECT set_config('bomi.user_account_id', $1, false)", [userId]);
}

async function restorePre0016Functions(client) {
  await client.query(extractBomiFunction("database/migrations/0005_workflow.sql", "current_actor_holds_workflow_permission"));
  for (const fn of [
    "enforce_onboarding_review",
    "onboarding_submit_revision",
    "enforce_onboarding_revision_write",
  ]) {
    await client.query(
      extractBomiFunction("database/migrations/0015_onboarding_foundation.sql", fn),
    );
  }
  await client.query(
    readFileSync(path.join(root, "scripts/database/rollback-0016-platform.sql"), "utf8"),
  );
  await client.query(`REVOKE ALL ON FUNCTION bomi.current_actor_holds_workflow_permission(text,text,uuid) FROM PUBLIC`);
  await client.query(
    `GRANT EXECUTE ON FUNCTION bomi.current_actor_holds_workflow_permission(text,text,uuid) TO bomi_app`,
  );
}

async function seedStep(client, label, fn) {
  try {
    return await fn();
  } catch (e) {
    throw new Error(`seedPlatform:${label}: ${e.message}`);
  }
}

async function seedPlatform(client) {
  const T = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const ADMIN = "11111111-1111-4111-8111-111111111111";
  const MEM = "33333333-3333-4333-8333-333333333333";
  await client.query(`SET search_path TO public, bomi`);
  await seedStep(client, "tenant", () =>
    client.query(`INSERT INTO tenants (id, legal_name, status) VALUES ($1,'T','active')`, [T]),
  );
  await seedStep(client, "users", () =>
    client.query(
      `INSERT INTO user_accounts (id, status) VALUES ($1,'active'),($2,'active')`,
      [ADMIN, MEM],
    ),
  );
  await seedStep(client, "memberships", () =>
    client.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1,$2,'active'),($1,$3,'active')`,
      [T, ADMIN, MEM],
    ),
  );
  const legal = await seedStep(client, "legal_entity", () =>
    client.query(
      `INSERT INTO legal_entities (tenant_id,name,status,owner_user_account_id) VALUES ($1,'L','active',$2) RETURNING id`,
      [T, ADMIN],
    ),
  );
  const biz = "55555555-5555-4555-8555-555555555555";
  await seedStep(client, "business", () =>
    client.query(
      `INSERT INTO businesses (id,tenant_id,legal_entity_id,name,status,owner_user_account_id) VALUES ($1,$2,$3,'B','active',$4)`,
      [biz, T, legal.rows[0].id, ADMIN],
    ),
  );
  await client.query("BEGIN");
  await seedStep(client, "bootstrap-business", () =>
    client.query(`SELECT bomi.bootstrap_grant_administrator($1,$2,'business',$3)`, [
      T,
      ADMIN,
      biz,
    ]),
  );
  await seedStep(client, "bootstrap-tenant", () =>
    client.query(`SELECT bomi.bootstrap_grant_administrator($1,$2,'tenant',null)`, [T, ADMIN]),
  );
  await client.query("COMMIT");
  const ws = (await client.query(`SELECT id FROM permissions WHERE code='workflow.submit'`)).rows[0]
    .id;
  await seedStep(client, "workflow_grant", async () => {
    await openApp(client, T, ADMIN);
    try {
      await client.query(
        `INSERT INTO workflow_permission_grants (tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id)
         VALUES ($1,$2,$3,'business',$4,'active',$2)`,
        [T, MEM, ws, biz],
      );
    } finally {
      await client.query("RESET ROLE");
    }
  });
  return { T, ADMIN, MEM, biz, ws };
}

async function tryInsertTenantGrant(client, T, actor, permId, owner) {
  await openApp(client, T, owner);
  try {
    await client.query(
      `INSERT INTO workflow_permission_grants (tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id)
       VALUES ($1,$2,$3,'tenant',null,'active',$4)`,
      [T, actor, permId, owner],
    );
    return { ok: true };
  } catch (e) {
    return { ok: false, msg: e.message };
  } finally {
    await client.query("RESET ROLE");
  }
}

async function main() {
  stopContainer();
  record("PASS", "environment", `docker postgres:16 port=${port} disposable`);

  docker([
    "run",
    "-d",
    "--name",
    container,
    "-e",
    "POSTGRES_PASSWORD=postgres",
    "-p",
    `127.0.0.1:${port}:5432`,
    "-e",
    `POSTGRES_DB=${dbName}`,
    "postgres:16-alpine",
  ]);

  const client = new Client({ connectionString: adminUrl });
  try {
    await waitReady();
    await client.connect();
    await applyFiles(client, baselineThrough14);
    await applyFiles(client, onboardingPre16);

    const pre16 = await snapshot(client);
    record("PASS", "catalog-pre-0016", `constraint=${pre16.constraint} nullable=${pre16.scopeIdNullable}`);

    const seed = await seedPlatform(client);
    await openApp(client, seed.T, seed.MEM);
    const holdsBiz = await client.query(
      `SELECT bomi.current_actor_holds_workflow_permission('workflow.submit','business',$1) ok`,
      [seed.biz],
    );
    await client.query("RESET ROLE");
    record(
      holdsBiz.rows[0].ok ? "PASS" : "FAIL",
      "grant-pre-0016",
      `business workflow.submit=${holdsBiz.rows[0].ok}`,
    );

    const denyTenant = await tryInsertTenantGrant(client, seed.T, seed.MEM, seed.ws, seed.ADMIN);
    record(
      denyTenant.ok ? "FAIL" : "PASS",
      "grant-pre-0016",
      denyTenant.ok ? "tenant grant wrongly accepted" : `tenant grant rejected: ${denyTenant.msg.slice(0, 80)}`,
    );

    const grantCountBefore = (
      await client.query(`SELECT count(*)::int n FROM workflow_permission_grants WHERE tenant_id=$1`, [
        seed.T,
      ])
    ).rows[0].n;

    await client.query(readFileSync(path.join(root, m16), "utf8"));
    await client.query(readFileSync(path.join(root, p16), "utf8"));
    record("PASS", "apply", m16);
    record("PASS", "apply", p16);

    const post16 = await snapshot(client);
    const hasTenantInCheck = /tenant/.test(post16.constraint ?? "");
    record(
      hasTenantInCheck && post16.scopeIdNullable === "YES" ? "PASS" : "FAIL",
      "catalog-post-0016",
      `constraint tenant=${hasTenantInCheck} scope_id_nullable=${post16.scopeIdNullable} idx=${post16.idx.join(",")}`,
    );

    const allowTenant = await tryInsertTenantGrant(client, seed.T, seed.MEM, seed.ws, seed.ADMIN);
    record(allowTenant.ok ? "PASS" : "FAIL", "grant-post-0016", `tenant grant insert=${allowTenant.ok}`);

    await restorePre0016Functions(client);
    record("PASS", "rollback", "0016 platform DDL + 0005/0015 function restore");

    const postRb = await snapshot(client);
    const constraintMatch =
      norm(postRb.constraint ?? "") === norm(pre16.constraint ?? "");
    const helperMatch =
      norm(postRb.helper ?? "").includes("access_grant.scope_id = current_actor_holds_workflow_permission.scope_id") &&
      !norm(postRb.helper ?? "").includes("IS NOT DISTINCT FROM");
    record(constraintMatch ? "PASS" : "FAIL", "catalog-rollback", `constraint restored match=${constraintMatch}`);
    record(postRb.scopeIdNullable === "NO" ? "PASS" : "FAIL", "catalog-rollback", `scope_id NOT NULL=${postRb.scopeIdNullable}`);
    record(helperMatch ? "PASS" : "FAIL", "catalog-rollback", `helper 0005 semantics=${helperMatch}`);
    record(
      postRb.idx.length === 0 ? "PASS" : "FAIL",
      "catalog-rollback",
      `0016 indexes removed count=${postRb.idx.length}`,
    );
    record(
      pre16.privs === postRb.privs ? "PASS" : "INFO",
      "privileges",
      `pre=${pre16.privs} post-rollback=${postRb.privs}`,
    );

    const grantCountAfter = (
      await client.query(`SELECT count(*)::int n FROM workflow_permission_grants WHERE tenant_id=$1`, [
        seed.T,
      ])
    ).rows[0].n;
    record(
      grantCountAfter === grantCountBefore ? "PASS" : "INFO",
      "grant-integrity",
      `business grants before=${grantCountBefore} after=${grantCountAfter} (tenant rows removed by rollback SQL)`,
    );

    await openApp(client, seed.T, seed.MEM);
    const holdsBiz2 = await client.query(
      `SELECT bomi.current_actor_holds_workflow_permission('workflow.submit','business',$1) ok`,
      [seed.biz],
    );
    await client.query("RESET ROLE");
    record(
      holdsBiz2.rows[0].ok ? "PASS" : "FAIL",
      "grant-post-rollback",
      `business submit still=${holdsBiz2.rows[0].ok}`,
    );

    const denyTenant2 = await tryInsertTenantGrant(client, seed.T, seed.MEM, seed.ws, seed.ADMIN);
    record(
      denyTenant2.ok ? "FAIL" : "PASS",
      "grant-post-rollback",
      `tenant grant rejected again`,
    );

    const onbTables = await client.query(
      `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relname LIKE 'onboarding_%' AND c.relkind = 'r'
       ORDER BY c.relname`,
    );
    const onbRlsOk = onbTables.rows.every((r) => r.relrowsecurity && r.relforcerowsecurity);
    record(
      onbTables.rows.length === 5 ? "PASS" : "FAIL",
      "onboarding-compat",
      `0015 tables remain count=${onbTables.rows.length}`,
    );
    record(onbRlsOk ? "PASS" : "FAIL", "rls", "onboarding tables RLS+FORCE after platform rollback");
    record(
      postRb.wpgRls?.relrowsecurity && postRb.wpgRls?.relforcerowsecurity ? "PASS" : "FAIL",
      "rls",
      "workflow_permission_grants RLS+FORCE unchanged",
    );

    const T2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    await client.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES ($1,'B2','active') ON CONFLICT DO NOTHING`,
      [T2],
    );
    await client.query(
      `INSERT INTO user_accounts (id, status) VALUES ($1,'active') ON CONFLICT DO NOTHING`,
      [seed.ADMIN],
    );
    await client.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1,$2,'active') ON CONFLICT DO NOTHING`,
      [T2, seed.ADMIN],
    );
    const cross = new Client({ connectionString: adminUrl });
    await cross.connect();
    await openApp(cross, T2, seed.ADMIN);
    const leak = await cross.query(`SELECT count(*)::int n FROM onboarding_sessions WHERE tenant_id=$1`, [
      seed.T,
    ]);
    await cross.query("RESET ROLE");
    await cross.end();
    record(leak.rows[0].n === 0 ? "PASS" : "FAIL", "rls", `cross-tenant onboarding_sessions count=${leak.rows[0].n}`);

    await client.query(readFileSync(path.join(root, m16), "utf8"));
  await client.query(readFileSync(path.join(root, p16), "utf8"));
    const postRe = await snapshot(client);
    record(
      norm(postRe.constraint ?? "") === norm(post16.constraint ?? "")
        ? "PASS"
        : "FAIL",
      "reapply-0016",
      "constraint matches first post-0016",
    );

    const fails = log.filter((l) => l.startsWith("FAIL"));
    record(
      fails.length ? "FAIL" : "PASS",
      "summary",
      `0016 FULL PLATFORM ROLLBACK LOCAL: ${fails.length} FAIL (not staging/production)`,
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