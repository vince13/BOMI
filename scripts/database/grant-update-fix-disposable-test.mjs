// Disposable proof for migration 0023: authorised revoke of a bootstrap-created access grant.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-grant-fix";
const port = 54344;
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/bomi_fix`;
const T = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ADMIN = "11111111-1111-4111-8111-111111111111";
const ADMIN_B = "22222222-2222-4222-8222-222222222222";
const files = [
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
  "database/roles/002_bomi_login.sql",
  "database/migrations/0015_onboarding_foundation.sql",
  "database/policies/015_onboarding_rls.sql",
  "database/migrations/0016_onboarding_wp02_enforcement.sql",
  "database/policies/016_onboarding_wp02_enforcement_rls.sql",
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const docker = (a) => execFileSync("docker", a, { stdio: "ignore" });
const stop = () => {
  try {
    docker(["rm", "-f", container]);
  } catch {
    /* noop */
  }
};
const results = [];
const record = (ok, name, extra = "") =>
  results.push([ok ? "PASS" : "FAIL", name + (extra ? ": " + extra : "")]);

stop();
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
  "POSTGRES_DB=bomi_fix",
  "-p",
  `127.0.0.1:${port}:5432`,
  "postgres:16-alpine",
]);
let c;
try {
  await sleep(5000);
  c = new pg.Client({ connectionString: url });
  await c.connect();
  for (const f of files) await c.query(readFileSync(path.join(root, f), "utf8"));
  await c.query("INSERT INTO tenants (id, legal_name, status) VALUES ($1,'A','active')", [T]);
  await c.query("INSERT INTO user_accounts (id,status) VALUES ($1,'active'),($2,'active')", [
    ADMIN,
    ADMIN_B,
  ]);
  await c.query(
    "INSERT INTO tenant_memberships (tenant_id,user_account_id,status) VALUES ($1,$2,'active'),($1,$3,'active')",
    [T, ADMIN, ADMIN_B],
  );
  await c.query("SELECT bomi.bootstrap_grant_administrator($1,$2,'tenant',null)", [T, ADMIN]);
  await c.query("SELECT bomi.bootstrap_grant_administrator($1,$2,'tenant',null)", [T, ADMIN_B]);
  const grant = await c.query(
    "SELECT id, provisioned_by FROM access_permission_grants WHERE tenant_id=$1::uuid AND actor_user_account_id=$2::uuid AND status='active'",
    [T, ADMIN_B],
  );
  record(
    grant.rows[0]?.provisioned_by === "postgres",
    "bootstrap grant has provisioned_by",
    String(grant.rows[0]?.provisioned_by),
  );
  const id = grant.rows[0].id;

  const app = new pg.Client({ connectionString: url });
  await app.connect();
  const revoke = async () => {
    await app.query("BEGIN");
    await app.query("SET LOCAL ROLE bomi_app");
    await app.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    await app.query("SELECT set_config('bomi.user_account_id',$1,true)", [ADMIN]);
    try {
      await app.query(
        "UPDATE access_permission_grants SET status='revoked', updated_at=now() WHERE id=$1::uuid AND status='active'",
        [id],
      );
      await app.query("COMMIT");
      return null;
    } catch (e) {
      try {
        await app.query("ROLLBACK");
      } catch {
        /* noop */
      }
      return e.message;
    }
  };
  const before = await revoke();
  record(
    Boolean(before && before.includes("cannot be widened")),
    "pre-0023 revoke is blocked (defect reproduced)",
    before ?? "no error",
  );

  await c.query(
    readFileSync(
      path.join(root, "database/migrations/0023_grant_provisioned_by_update_fix.sql"),
      "utf8",
    ),
  );
  const after = await revoke();
  record(after === null, "post-0023 revoke succeeds under the app role", after ?? "ok");

  const st = await c.query("SELECT status FROM access_permission_grants WHERE id=$1::uuid", [id]);
  record(st.rows[0]?.status === "revoked", "grant is revoked", st.rows[0]?.status);
  const audit = await c.query(
    "SELECT actor_user_account_id FROM audit_events WHERE tenant_id=$1::uuid AND object_type='access_permission_grants' AND object_id=$2::uuid AND actor_user_account_id=$3::uuid",
    [T, id, ADMIN],
  );
  record(audit.rowCount >= 1, "revoke is audited to the admin actor", String(audit.rowCount));
  await app.end();
  await c.end();

  console.log(results.map((r) => r.join(" ")).join("\n"));
  const fails = results.filter((r) => r[0] === "FAIL");
  console.log(
    fails.length ? `FAIL ${fails.length}` : "PASS grant update fix disposable (not hosted)",
  );
  process.exitCode = fails.length ? 1 : 0;
} finally {
  stop();
}
