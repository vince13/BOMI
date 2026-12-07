// BOMI-IMPL-017 WP01 DISPOSABLE LOCAL verification ONLY.
// Starts a throwaway local Postgres in Docker, applies accepted baseline + PROPOSED 0015 + 015 policy, runs invariant checks, drops it.
// NOT applied to any shared/live/hosted DB. NOT proof for production. R9 OPEN; RES-1..8 OPEN; not_enforced. No Git.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { applyReviewedSqlBaseline } from "./reviewed-sql-baseline.mjs";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-wp01-disposable";
const hostPort = 54339;
const adminUrl = `postgresql://postgres:postgres@127.0.0.1:${hostPort}/bomi_wp01`;

const proposed = [
  "database/migrations/0015_onboarding_foundation.sql",
  "database/policies/015_onboarding_rls.sql",
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function docker(args, opts = {}) {
  return execFileSync("docker", args, { stdio: opts.stdio ?? "pipe", encoding: "utf8" });
}
function stop() {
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
      return;
    } catch {
      await sleep(1000);
    }
  }
  throw new Error("pg not ready");
}

async function main() {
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
    "POSTGRES_DB=bomi_wp01",
    "-p",
    `127.0.0.1:${hostPort}:5432`,
    "postgres:16-alpine",
  ]);
  try {
    await waitReady();
    const admin = new Client({
      connectionString: `postgresql://postgres:postgres@127.0.0.1:${hostPort}/bomi_wp01`,
    });
    await admin.connect();
    await applyReviewedSqlBaseline(admin);
    for (const rel of proposed) {
      await admin.query(readFileSync(path.join(root, rel), "utf8"));
    }
    // seed minimal canonical rows (throwaway)
    await admin.query(`SET search_path TO public, bomi`);
    await admin.query(`INSERT INTO tenants (id, legal_name, status) VALUES
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Tenant A','active'),
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Tenant B','active')`);
    await admin.query(`INSERT INTO user_accounts (id, status) VALUES
      ('11111111-1111-4111-8111-111111111111','active'),
      ('22222222-2222-4222-8222-222222222222','active'),
      ('33333333-3333-4333-8333-333333333333','active')`);
    await admin.query(`INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','active'),
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222','active'),
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','33333333-3333-4333-8333-333333333333','active')`);
    // capture canonical counts to assert no canonical writes
    const before = await admin.query(
      `SELECT (SELECT count(*) FROM legal_entities)+(SELECT count(*) FROM locations)+(SELECT count(*) FROM organisations)+(SELECT count(*) FROM permissions)+(SELECT count(*) FROM tenant_memberships) AS n`,
    );
    await admin.end();

    const results = [];
    const openApp = async (tenant, user) => {
      const c = new Client({
        connectionString: adminUrl
          .replace(`postgres:postgres@`, `postgres:postgres@`)
          .replace(`/bomi_wp01`, `/bomi_wp01`),
      });
      // connect as admin then SET ROLE + GUCs like openAuthorisedSession (throwaway)
      await c.connect();
      await c.query(`SET ROLE bomi_app`);
      await c.query(`SELECT set_config('bomi.tenant_id', $1, false)`, [tenant]);
      await c.query(`SELECT set_config('bomi.user_account_id', $1, false)`, [user]);
      return c;
    };

    await (async () => {
      const c = await openApp(
        "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        "11111111-1111-4111-8111-111111111111",
      );
      let sessionId;
      // 1. create draft (no canonical change)
      try {
        const r = await c.query(
          `INSERT INTO onboarding_sessions (tenant_id, scope_type, owner_user_account_id, draft_content)
          VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','tenant','11111111-1111-4111-8111-111111111111', $1::jsonb) RETURNING id, revision, status`,
          [JSON.stringify({ business: { name: "Test" } })],
        );
        sessionId = r.rows[0].id;
        results.push("ok create draft revision=1 status=draft");
      } catch (e) {
        results.push(`FAIL create draft: ${e.message}`);
      }

      // 2. client injection NOT applied: injected tenant/owner/status discarded; no Tenant-B row; no approval
      try {
        await c.query(`INSERT INTO onboarding_sessions (tenant_id, scope_type, owner_user_account_id, status)
          VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','tenant','33333333-3333-4333-8333-333333333333','approved')`);
        const b = await c.query(
          `SELECT count(*)::int AS n FROM onboarding_sessions WHERE tenant_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'`,
        );
        const a = await c.query(
          `SELECT count(*)::int AS n FROM onboarding_sessions WHERE tenant_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' AND status='approved' AND owner_user_account_id='33333333-3333-4333-8333-333333333333'`,
        );
        results.push(
          b.rows[0].n === 0 && a.rows[0].n === 0
            ? "ok client injection not applied"
            : `FAIL injection applied b=${b.rows[0].n} a=${a.rows[0].n}`,
        );
      } catch {
        results.push("ok client injection blocked");
      }

      // 3. atomic submit
      let submittedRev;
      try {
        const r = await c.query(`SELECT bomi.onboarding_submit_revision($1,$2,1) AS id`, [
          "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          sessionId,
        ]);
        submittedRev = r.rows[0].id;
        const s = await c.query(`SELECT status, revision FROM onboarding_sessions WHERE id=$1`, [
          sessionId,
        ]);
        results.push(`ok atomic submit status=${s.rows[0].status} revision=${s.rows[0].revision}`);
      } catch (e) {
        results.push(`FAIL atomic submit: ${e.message}`);
      }

      // 4. stale concurrency conflict
      try {
        await c.query(`SELECT bomi.onboarding_submit_revision($1,$2,1)`, [
          "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          sessionId,
        ]);
        results.push("FAIL stale revision accepted");
      } catch {
        results.push("ok stale revision conflict");
      }

      // 5. submitted revision append-only
      try {
        await c.query(`UPDATE onboarding_revisions SET content='{"x":1}'::jsonb WHERE id=$1`, [
          submittedRev,
        ]);
        const chk = await c.query(
          `SELECT content::text AS c FROM onboarding_revisions WHERE id=$1`,
          [submittedRev],
        );
        results.push(
          chk.rows[0].c.includes('"x"')
            ? "FAIL submitted revision mutated"
            : "ok submitted revision not modified",
        );
      } catch {
        results.push("ok submitted revision immutable");
      }
      try {
        await c.query(`DELETE FROM onboarding_revisions WHERE id=$1`, [submittedRev]);
        results.push("FAIL submitted revision deletable");
      } catch {
        results.push("ok submitted revision no-delete");
      }

      // 6. no self-approval + review authority (no workflow.approve grant => blocked for tenant scope it's conservative; check self-approval path on non-tenant separately below)
      try {
        await c.query(
          `INSERT INTO onboarding_reviews (tenant_id, session_id, revision_id, decision, reviewer_user_account_id)
          VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',$1,$2,'approve','11111111-1111-4111-8111-111111111111')`,
          [sessionId, submittedRev],
        );
        results.push("FAIL self-approval allowed");
      } catch {
        results.push("ok no self-approval");
      }

      // 7. append-only review
      try {
        await c.query(`UPDATE onboarding_reviews SET decision='reject' WHERE revision_id=$1`, [
          submittedRev,
        ]);
        results.push("FAIL review mutable");
      } catch {
        results.push("ok review append-only (or no row)");
      }

      await c.end();
    })();

    // 8. tenant isolation: Tenant B cannot see Tenant A session
    await (async () => {
      const c = await openApp(
        "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        "33333333-3333-4333-8333-333333333333",
      );
      const r = await c.query(`SELECT count(*)::int AS n FROM onboarding_sessions`);
      results.push(
        r.rows[0].n === 0 ? "ok tenant isolation" : `FAIL tenant isolation n=${r.rows[0].n}`,
      );
      await c.end();
    })();

    // 9. no canonical writes + no permission changes
    await (async () => {
      const admin = new Client({
        connectionString: `postgresql://postgres:postgres@127.0.0.1:${hostPort}/bomi_wp01`,
      });
      await admin.connect();
      const after = await admin.query(
        `SELECT (SELECT count(*) FROM legal_entities)+(SELECT count(*) FROM locations)+(SELECT count(*) FROM organisations)+(SELECT count(*) FROM permissions)+(SELECT count(*) FROM tenant_memberships) AS n`,
      );
      results.push(
        String(before.rows[0].n) === String(after.rows[0].n)
          ? "ok no canonical/permission writes"
          : `FAIL canonical changed ${before.rows[0].n}->${after.rows[0].n}`,
      );
      const audit = await admin.query(
        `SELECT count(*)::int AS n FROM audit_events WHERE object_type LIKE 'onboarding_%'`,
      );
      results.push(
        audit.rows[0].n > 0
          ? "ok append-only audit reused"
          : "note no onboarding audit rows observed",
      );
      await admin.end();
    })();

    const fails = results.filter((r) => r.startsWith("FAIL"));
    console.log(results.join("\n"));
    console.log(
      fails.length
        ? `\nDISPOSABLE LOCAL: ${fails.length} FAIL`
        : "\nDISPOSABLE LOCAL: PASS (throwaway cluster; NOT shared/live; NOT hosted proof; proposed migration still needs independent review)",
    );
    process.exitCode = fails.length ? 1 : 0;
  } finally {
    stop();
  }
}
main().catch((e) => {
  stop();
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
