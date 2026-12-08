// BOMI-IMPL-017 WP02 disposable tenant-reviewer verification. Fresh docker. No bypass. No RLS/trigger disable. No superuser review. Rollback + drop.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-wp02-reviewer";
const port = 54342;
const adminUrl = `postgresql://postgres:postgres@127.0.0.1:${port}/wp02`;

const T = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const T2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ADMIN = "11111111-1111-4111-8111-111111111111";
const REV = "22222222-2222-4222-8222-222222222222";
const MEM = "33333333-3333-4333-8333-333333333333";
const NOREV = "44444444-4444-4444-8444-444444444444";
const GRANTADMIN = "66666666-6666-4666-8666-666666666666";
const SUBMITTER = "77777777-7777-4777-8777-777777777777";
const BUSINESS = "55555555-5555-4555-8555-555555555555";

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
  execFileSync("docker", args, { stdio: opts.stdio ?? "ignore", encoding: "utf8" });
const stop = () => {
  try {
    docker(["rm", "-f", container]);
  } catch {
    /* noop */
  }
};
async function waitReady() {
  for (let i = 0; i < 45; i++) {
    try {
      docker(["exec", container, "pg_isready", "-U", "postgres"]);
      const probe = new Client({ connectionString: adminUrl });
      await probe.connect();
      await probe.query("SELECT 1");
      await probe.end();
      return;
    } catch {
      await sleep(1000);
    }
  }
  throw new Error("postgres not ready on host");
}

const results = [];
async function test(name, fn) {
  const tag = "tsp_" + ++sp;
  await c.query("SAVEPOINT " + tag);
  try {
    const evidence = await fn();
    results.push(["PASS", name, evidence ?? ""]);
    await c.query("RELEASE SAVEPOINT " + tag);
  } catch (e) {
    results.push(["FAIL", name, e.message]);
    await c.query("ROLLBACK TO SAVEPOINT " + tag);
    await c.query("RELEASE SAVEPOINT " + tag);
  }
}
let sp = 0;
async function mustReject(name, fn) {
  const tag = "sp_" + ++sp;
  try {
    await resetRole(c);
  } catch {
    /* noop */
  }
  await c.query("SAVEPOINT " + tag);
  try {
    await fn();
    results.push(["FAIL", name, "was not rejected"]);
    await c.query("ROLLBACK TO SAVEPOINT " + tag);
  } catch (e) {
    results.push(["PASS", name, String(e.message).slice(0, 200)]);
    await c.query("ROLLBACK TO SAVEPOINT " + tag);
  }
  await c.query("RELEASE SAVEPOINT " + tag);
}
async function app(c, tenant, actor) {
  await c.query("SET ROLE bomi_app");
  await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [tenant]);
  await c.query("SELECT set_config('bomi.user_account_id',$1,true)", [actor]);
}
async function resetRole(c) {
  await c.query("RESET ROLE");
}
async function applySql(c, rel) {
  const file = path.join(root, rel);
  try {
    await c.query(readFileSync(file, "utf8"));
  } catch (e) {
    throw new Error(`${rel}: ${e.message}`);
  }
}

let c;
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
  "POSTGRES_DB=wp02",
  "-p",
  `127.0.0.1:${port}:5432`,
  "postgres:16-alpine",
]);
try {
  await waitReady();
  c = new Client({ connectionString: adminUrl });
  c.on("error", () => {
    /* transaction rollback may terminate the connection; handled in finally */
  });
  await c.connect();

  for (const rel of applyOrder) await applySql(c, rel);

  await c.query(
    "INSERT INTO tenants (id,legal_name,status) VALUES ($1,'A','active'),($2,'B','active')",
    [T, T2],
  );
  await c.query(
    "INSERT INTO user_accounts (id,status) VALUES ($1,'active'),($2,'active'),($3,'active'),($4,'active'),($5,'active'),($6,'active')",
    [ADMIN, REV, MEM, NOREV, GRANTADMIN, SUBMITTER],
  );
  await c.query(
    "INSERT INTO tenant_memberships (tenant_id,user_account_id,status) VALUES ($1,$2,'active'),($1,$3,'active'),($1,$4,'active'),($1,$5,'active'),($1,$6,'active'),($1,$7,'active')",
    [T, ADMIN, REV, MEM, NOREV, GRANTADMIN, SUBMITTER],
  );

  await resetRole(c);
  const legal = await c.query(
    "INSERT INTO legal_entities (tenant_id,name,status,owner_user_account_id) VALUES ($1,'Legal','active',$2) RETURNING id",
    [T, ADMIN],
  );
  await c.query(
    "INSERT INTO businesses (id,tenant_id,legal_entity_id,name,status,owner_user_account_id) VALUES ($1,$2,$3,'Biz','active',$4)",
    [BUSINESS, T, legal.rows[0].id, ADMIN],
  );

  await c.query("BEGIN");

  try {
    await c.query("SELECT bomi.bootstrap_grant_administrator($1,$2,'tenant',null) id", [T, ADMIN]);
  } catch (e) {
    throw new Error(`bootstrap_grant_administrator: ${e.message}`);
  }
  await app(c, T, ADMIN);
  const ws = await c.query("SELECT id FROM permissions WHERE code='workflow.submit'");
  const wa = await c.query("SELECT id FROM permissions WHERE code='workflow.approve'");
  await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);

  const accessManageGrants = await c.query(
    "SELECT id FROM permissions WHERE code='access.manage_grants'",
  );
  try {
    await c.query(
      `INSERT INTO access_permission_grants (tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id,provisioned_by)
       VALUES ($1,$2,$3,'business',$4,'active',$2,'wp02-disposable')`,
      [T, GRANTADMIN, accessManageGrants.rows[0].id, BUSINESS],
    );
  } catch (e) {
    throw new Error(`business access.manage_grants appoint (tenant-root admin): ${e.message}`);
  }
  try {
    await c.query(
      `INSERT INTO workflow_permission_grants (tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id) VALUES
      ($1,$5,$3,'tenant',null,'active',$2),($1,$4,$6,'tenant',null,'active',$2)`,
      [T, ADMIN, ws.rows[0].id, REV, SUBMITTER, wa.rows[0].id],
    );
  } catch (e) {
    throw new Error(`tenant workflow_permission_grants seed: ${e.message}`);
  }
  await app(c, T, GRANTADMIN);
  await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
  try {
    await c.query(
      `INSERT INTO workflow_permission_grants (tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id) VALUES
      ($1,$2,$3,'business',$4,'active',$2),($1,$5,$6,'business',$4,'active',$2)`,
      [T, SUBMITTER, ws.rows[0].id, BUSINESS, REV, wa.rows[0].id],
    );
  } catch (e) {
    throw new Error(`business workflow_permission_grants seed: ${e.message}`);
  }
  await app(c, T, ADMIN);
  await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);

  await test("authorised grant administrator creates tenant reviewer grant", async () => {
    const r = await c.query(
      `SELECT count(*)::int n FROM workflow_permission_grants
       WHERE scope_type='tenant' AND scope_id IS NULL AND status='active' AND actor_user_account_id=$1`,
      [REV],
    );
    if (r.rows[0].n !== 1)
      throw new Error(`expected 1 tenant grant for reviewer, got ${r.rows[0].n}`);
    return `tenant workflow.approve grant id count=${r.rows[0].n}`;
  });

  await test("tenant grant nullable scope_id + tenant vs organisation scope separation", async () => {
    const tenantGrants = await c.query(
      `SELECT count(*)::int n FROM workflow_permission_grants WHERE scope_type='tenant' AND scope_id IS NULL`,
    );
    const bizGrants = await c.query(
      `SELECT count(*)::int n FROM workflow_permission_grants WHERE scope_type='business' AND scope_id IS NOT NULL`,
    );
    if (tenantGrants.rows[0].n < 1 || bizGrants.rows[0].n < 2) {
      throw new Error(`tenant=${tenantGrants.rows[0].n} business=${bizGrants.rows[0].n}`);
    }
    return `tenant_null_scope=${tenantGrants.rows[0].n} business_scoped=${bizGrants.rows[0].n}`;
  });

  await test("tenant workflow.approve grant uniqueness enforced", async () => {
    await c.query("SAVEPOINT uniq_grant");
    let rejected = false;
    let message = "";
    try {
      await c.query(
        `INSERT INTO workflow_permission_grants (tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id)
         VALUES ($1,$2,$3,'tenant',null,'active',$4)`,
        [T, REV, wa.rows[0].id, ADMIN],
      );
    } catch (e) {
      rejected = true;
      message = e.message;
      if (!/unique|duplicate/i.test(e.message)) throw e;
    } finally {
      await c.query("ROLLBACK TO SAVEPOINT uniq_grant");
      await c.query("RELEASE SAVEPOINT uniq_grant");
    }
    if (!rejected) throw new Error("duplicate active tenant grant accepted");
    return message.slice(0, 120);
  });

  await test("reviewer review does not require access.manage_grants", async () => {
    const r = await c.query(
      "SELECT count(*)::int n FROM access_permission_grants WHERE actor_user_account_id=$1",
      [REV],
    );
    if (r.rows[0].n !== 0) throw new Error("reviewer has access.manage_grants");
    return "access_permission_grants count=0 for reviewer";
  });

  await test("A-WP02-01 draft revision create and edit", async () => {
    const s = await c.query(
      "INSERT INTO onboarding_sessions (tenant_id,scope_type,owner_user_account_id,draft_content) VALUES ($1,'tenant',$2,$3::jsonb) RETURNING id",
      [T, ADMIN, JSON.stringify({ business: { name: "draft-a" } })],
    );
    const sid = s.rows[0].id;
    const d = await c.query(
      `INSERT INTO onboarding_revisions (tenant_id,session_id,revision_number,kind,content,created_by)
       VALUES ($1,$2,1,'draft',$3::jsonb,$4) RETURNING id`,
      [T, sid, JSON.stringify({ business: { name: "draft-rev" } }), ADMIN],
    );
    await c.query("UPDATE onboarding_revisions SET content=$1::jsonb WHERE id=$2", [
      JSON.stringify({ business: { name: "draft-rev-edited" } }),
      d.rows[0].id,
    ]);
    const chk = await c.query(
      "SELECT content->'business'->>'name' n FROM onboarding_revisions WHERE id=$1",
      [d.rows[0].id],
    );
    if (chk.rows[0].n !== "draft-rev-edited") throw new Error("draft not editable");
    return `session=${sid} draft_revision=${d.rows[0].id}`;
  });

  const s = await c.query(
    "INSERT INTO onboarding_sessions (tenant_id,scope_type,owner_user_account_id,draft_content) VALUES ($1,'tenant',$2,$3::jsonb) RETURNING id",
    [T, ADMIN, JSON.stringify({ business: { name: "submit-path" } })],
  );
  const sid = s.rows[0].id;

  await mustReject("A-WP02-04 workflow.submit enforced for submission", async () => {
    await app(c, T, MEM);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    await c.query("SELECT bomi.onboarding_submit_revision($1,$2,1)", [T, sid]);
  });

  await app(c, T, SUBMITTER);
  await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
  const rev = await c.query("SELECT bomi.onboarding_submit_revision($1,$2,1) id", [T, sid]);
  const rid = rev.rows[0].id;

  await resetRole(c);
  const auditBefore = await c.query(
    "SELECT count(*)::int n FROM audit_events WHERE object_type='onboarding_reviews'",
  );
  await app(c, T, SUBMITTER);
  await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);

  await app(c, T, REV);
  await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
  await test("active reviewer with workflow.approve reviews submitted revision", async () => {
    await c.query(
      "INSERT INTO onboarding_reviews (tenant_id,session_id,revision_id,decision) VALUES ($1,$2,$3,'approve')",
      [T, sid, rid],
    );
    return `review inserted revision_id=${rid}`;
  });

  await test("A-WP02-02 lifecycle transition after review outcome", async () => {
    await app(c, T, ADMIN);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    await c.query(
      "UPDATE onboarding_sessions SET status='reviewed', revision=revision+1 WHERE id=$1 AND tenant_id=$2 AND revision=2",
      [sid, T],
    );
    const s = await c.query("SELECT status, revision FROM onboarding_sessions WHERE id=$1", [sid]);
    if (s.rows[0].status !== "reviewed" || Number(s.rows[0].revision) !== 3) {
      throw new Error(`status=${s.rows[0].status} revision=${s.rows[0].revision}`);
    }
    return `submitted->reviewed revision=3`;
  });

  await mustReject("A-WP02-02 stale resubmit idempotency conflict", async () => {
    await app(c, T, SUBMITTER);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    await c.query("SELECT bomi.onboarding_submit_revision($1,$2,2)", [T, sid]);
  });

  await test("valid review creates expected audit record", async () => {
    await resetRole(c);
    const auditAfter = await c.query(
      "SELECT count(*)::int n FROM audit_events WHERE object_type='onboarding_reviews'",
    );
    if (auditAfter.rows[0].n <= auditBefore.rows[0].n) {
      throw new Error(`audit before=${auditBefore.rows[0].n} after=${auditAfter.rows[0].n}`);
    }
    const row = await c.query(
      `SELECT action, object_type FROM audit_events WHERE object_type='onboarding_reviews' ORDER BY occurred_at DESC LIMIT 1`,
    );
    await app(c, T, REV);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    return `${row.rows[0].object_type} action=${row.rows[0].action}`;
  });

  await mustReject("self-review rejected", async () => {
    await app(c, T, ADMIN);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    await c.query(
      "INSERT INTO onboarding_reviews (tenant_id,session_id,revision_id,decision) VALUES ($1,$2,$3,'approve')",
      [T, sid, rid],
    );
  });

  await mustReject("ordinary member without reviewer grant rejected", async () => {
    await app(c, T, MEM);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    await c.query(
      "INSERT INTO onboarding_reviews (tenant_id,session_id,revision_id,decision) VALUES ($1,$2,$3,'approve')",
      [T, sid, rid],
    );
  });

  await mustReject("missing reviewer grant rejected", async () => {
    await app(c, T, NOREV);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    await c.query(
      "INSERT INTO onboarding_reviews (tenant_id,session_id,revision_id,decision) VALUES ($1,$2,$3,'approve')",
      [T, sid, rid],
    );
  });

  await mustReject("inactive membership rejected", async () => {
    await resetRole(c);
    await c.query(
      "UPDATE tenant_memberships SET status='suspended' WHERE tenant_id=$1 AND user_account_id=$2",
      [T, REV],
    );
    await app(c, T, REV);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    await c.query(
      "INSERT INTO onboarding_reviews (tenant_id,session_id,revision_id,decision) VALUES ($1,$2,$3,'approve')",
      [T, sid, rid],
    );
  });

  await resetRole(c);
  await c.query(
    "UPDATE tenant_memberships SET status='active' WHERE tenant_id=$1 AND user_account_id=$2",
    [T, REV],
  );

  await mustReject("submitted revision history mutation rejected", async () => {
    await app(c, T, REV);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    await c.query("UPDATE onboarding_revisions SET content='{}'::jsonb WHERE id=$1", [rid]);
  });

  await mustReject("submitted review append-only update rejected", async () => {
    await app(c, T, REV);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    await c.query(
      "UPDATE onboarding_reviews SET decision='reject',reason='x' WHERE revision_id=$1",
      [rid],
    );
  });

  await mustReject("submitted review append-only delete rejected", async () => {
    await app(c, T, REV);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    await c.query("DELETE FROM onboarding_reviews WHERE revision_id=$1", [rid]);
  });

  await mustReject("cross-tenant review rejected", async () => {
    await app(c, T2, REV);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    await c.query(
      "INSERT INTO onboarding_reviews (tenant_id,session_id,revision_id,decision) VALUES ($1,$2,$3,'approve')",
      [T, sid, rid],
    );
  });

  await mustReject("revoked reviewer grant rejected", async () => {
    await resetRole(c);
    await app(c, T, ADMIN);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    await c.query(
      "UPDATE workflow_permission_grants SET status='revoked' WHERE tenant_id=$1 AND actor_user_account_id=$2 AND scope_type='tenant' AND permission_id=$3",
      [T, REV, wa.rows[0].id],
    );
    await app(c, T, REV);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    await c.query(
      "INSERT INTO onboarding_reviews (tenant_id,session_id,revision_id,decision) VALUES ($1,$2,$3,'approve')",
      [T, sid, rid],
    );
  });

  await mustReject("inactive reviewer grant rejected (revoked-only grant row)", async () => {
    await resetRole(c);
    await app(c, T, ADMIN);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    await c.query(
      `INSERT INTO workflow_permission_grants (tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id)
       VALUES ($1,$2,$3,'tenant',null,'revoked',$4)`,
      [T, NOREV, wa.rows[0].id, ADMIN],
    );
    await app(c, T, NOREV);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    await c.query(
      "INSERT INTO onboarding_reviews (tenant_id,session_id,revision_id,decision) VALUES ($1,$2,$3,'approve')",
      [T, sid, rid],
    );
  });

  await mustReject("unauthorised direct database review rejected", async () => {
    await app(c, T, MEM);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    await c.query(
      "INSERT INTO onboarding_reviews (tenant_id,session_id,revision_id,decision,reason) VALUES ($1,$2,$3,'reject','x')",
      [T, sid, rid],
    );
  });

  await mustReject("review foreign-key mismatch rejected", async () => {
    await app(c, T, REV);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    await c.query(
      "INSERT INTO onboarding_reviews (tenant_id,session_id,revision_id,decision) VALUES ($1,$2,$3,'approve')",
      [T, sid, "00000000-0000-4000-8000-000000000099"],
    );
  });

  await test("organisation-scoped workflow.approve grant reviews business-scoped session", async () => {
    await app(c, T, ADMIN);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    const s2 = await c.query(
      `INSERT INTO onboarding_sessions (tenant_id,scope_type,scope_id,owner_user_account_id,draft_content)
       VALUES ($1,'business',$2,$3,$4::jsonb) RETURNING id`,
      [T, BUSINESS, ADMIN, JSON.stringify({ business: { name: "org-scope" } })],
    );
    const sid2 = s2.rows[0].id;
    await app(c, T, SUBMITTER);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    const rid2 = (await c.query("SELECT bomi.onboarding_submit_revision($1,$2,1) id", [T, sid2]))
      .rows[0].id;
    await app(c, T, REV);
    await c.query("SELECT set_config('bomi.tenant_id',$1,true)", [T]);
    await c.query(
      "INSERT INTO onboarding_reviews (tenant_id,session_id,revision_id,decision) VALUES ($1,$2,$3,'approve')",
      [T, sid2, rid2],
    );
    return `business session=${sid2} reviewed`;
  });

  await resetRole(c);
  await c.query("ROLLBACK");

  for (const row of results) {
    console.log([row[0], row[1], row[2]].filter(Boolean).join(" | "));
  }
  const fails = results.filter((x) => x[0] === "FAIL");
  console.log(
    fails.length
      ? `\nNOT-ACCEPTANCE-READY ${fails.length} FAIL`
      : "\nACCEPTANCE-READY tenant-reviewer disposable matrix PASS (local only; not hosted)",
  );
  process.exitCode = fails.length ? 1 : 0;
  await c.end();
} catch (e) {
  console.error("HARNESS_FATAL:", e.message);
  process.exitCode = 1;
} finally {
  stop();
}
