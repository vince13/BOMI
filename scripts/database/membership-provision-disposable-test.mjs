// Disposable verification of bomi.provision_tenant_login_membership under the application role.
// No shared/hosted DB. No trigger suppression. Fresh docker cluster, dropped at the end.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-provision-test";
const port = 54343;
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/bomi_provision`;
const T = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const T2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ADMIN = "11111111-1111-4111-8111-111111111111";
const MEMBER = "22222222-2222-4222-8222-222222222222";
const TARGET_SUB = "33333333-3333-4333-8333-333333333333";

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
  "database/migrations/0020_tenant_member_provision.sql",
  "database/migrations/0022_provision_membership_ambiguous_tenant_id.sql",
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const docker = (args) => execFileSync("docker", args, { stdio: "ignore" });
const stop = () => {
  try {
    docker(["rm", "-f", container]);
  } catch {
    /* noop */
  }
};
const results = [];
async function expectOk(name, fn) {
  try {
    await fn();
    results.push(["PASS", name]);
  } catch (e) {
    results.push(["FAIL", name + ": " + e.message]);
  }
}
async function expectReject(name, fn) {
  try {
    await fn();
    results.push(["FAIL", name + ": was not rejected"]);
  } catch {
    results.push(["PASS", name]);
  }
}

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
  "POSTGRES_DB=bomi_provision",
  "-p",
  `127.0.0.1:${port}:5432`,
  "postgres:16-alpine",
]);
let admin;
try {
  await sleep(5000);
  admin = new pg.Client({ connectionString: url });
  await admin.connect();
  for (const f of files) await admin.query(readFileSync(path.join(root, f), "utf8"));

  await admin.query(
    "INSERT INTO tenants (id, legal_name, status) VALUES ($1,'A','active'),($2,'B','active')",
    [T, T2],
  );
  await admin.query("INSERT INTO user_accounts (id,status) VALUES ($1,'active'),($2,'active')", [
    ADMIN,
    MEMBER,
  ]);
  await admin.query(
    "INSERT INTO tenant_memberships (tenant_id,user_account_id,status) VALUES ($1,$2,'active'),($1,$3,'active')",
    [T, ADMIN, MEMBER],
  );
  await admin.query("SELECT bomi.bootstrap_grant_administrator($1,$2,'tenant',null)", [T, ADMIN]);

  const app = new pg.Client({ connectionString: url });
  await app.connect();
  const asActor = async (tenant, actor) => {
    await app.query("BEGIN");
    await app.query("SET LOCAL ROLE bomi_app");
    await app.query("SELECT set_config('bomi.tenant_id',$1,true)", [tenant]);
    await app.query("SELECT set_config('bomi.user_account_id',$1,true)", [actor]);
  };
  const commit = async () => {
    await app.query("COMMIT");
  };
  const rollback = async () => {
    try {
      await app.query("ROLLBACK");
    } catch {
      /* noop */
    }
  };

  let firstId;
  await expectOk("admin provisions a Supabase login into the tenant", async () => {
    await asActor(T, ADMIN);
    const r = await app.query("SELECT bomi.provision_tenant_login_membership($1::uuid) AS id", [
      TARGET_SUB,
    ]);
    firstId = r.rows[0].id;
    if (!firstId) throw new Error("no account id");
    await commit();
  });
  await expectOk("membership exists exactly once (duplicate protection)", async () => {
    const r = await admin.query(
      "SELECT count(*)::int n FROM tenant_memberships tm JOIN user_accounts ua ON ua.id=tm.user_account_id WHERE tm.tenant_id=$1::uuid AND ua.supabase_user_id=$2::uuid",
      [T, TARGET_SUB],
    );
    if (r.rows[0].n !== 1) throw new Error("expected 1 membership, got " + r.rows[0].n);
  });
  await expectOk("re-provision is idempotent (same account, one membership)", async () => {
    await asActor(T, ADMIN);
    const r = await app.query("SELECT bomi.provision_tenant_login_membership($1::uuid) AS id", [
      TARGET_SUB,
    ]);
    if (r.rows[0].id !== firstId) throw new Error("account changed");
    await commit();
    const c = await admin.query(
      "SELECT count(*)::int n FROM tenant_memberships WHERE tenant_id=$1::uuid AND user_account_id=$2::uuid",
      [T, firstId],
    );
    if (c.rows[0].n !== 1) throw new Error("duplicate membership");
  });
  await expectReject("ordinary member without provisioning authority is rejected", async () => {
    await asActor(T, MEMBER);
    try {
      await app.query("SELECT bomi.provision_tenant_login_membership($1::uuid)", [
        "44444444-4444-4444-8444-444444444444",
      ]);
    } finally {
      await rollback();
    }
  });
  await expectReject("cross-tenant provisioning is rejected", async () => {
    await asActor(T2, ADMIN); // admin is not a member of tenant B
    try {
      await app.query("SELECT bomi.provision_tenant_login_membership($1::uuid)", [
        "55555555-5555-4555-8555-555555555555",
      ]);
    } finally {
      await rollback();
    }
  });
  await app.end();

  const grants = await admin.query(
    "SELECT count(*)::int n FROM access_permission_grants WHERE tenant_id=$1::uuid AND actor_user_account_id=$2::uuid AND status='active'",
    [T, ADMIN],
  );
  console.log("bootstrap admin grants:", grants.rows[0].n);
  console.log(results.map((x) => x.join(" ")).join("\n"));
  const fails = results.filter((x) => x[0] === "FAIL");
  console.log(
    fails.length ? `FAIL ${fails.length}` : "PASS membership provisioning disposable (not hosted)",
  );
  process.exitCode = fails.length ? 1 : 0;
  await admin.end();
} finally {
  stop();
}
