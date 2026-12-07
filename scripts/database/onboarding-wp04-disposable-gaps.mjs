// BOMI-IMPL-017 WP04 disposable gap-closure checks (local Docker only). No shared/live. No product changes.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { applyReviewedSqlBaseline } from "./reviewed-sql-baseline.mjs";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-wp04-gaps";
const hostPort = 54343;

const proposed = [
  "database/migrations/0015_onboarding_foundation.sql",
  "database/policies/015_onboarding_rls.sql",
];

const T = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OWNER = "11111111-1111-4111-8111-111111111111";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const docker = (args, opts = {}) =>
  execFileSync("docker", args, { stdio: opts.stdio ?? "pipe", encoding: "utf8" });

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

async function openApp(client, tenantId, userId) {
  await client.query("SET ROLE bomi_app");
  await client.query("SELECT set_config('bomi.tenant_id', $1, false)", [tenantId]);
  await client.query("SELECT set_config('bomi.user_account_id', $1, false)", [userId]);
}

const results = [];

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
    "POSTGRES_DB=bomi_wp04",
    "-p",
    `127.0.0.1:${hostPort}:5432`,
    "postgres:16-alpine",
  ]);
  try {
    await waitReady();
    const admin = new Client({
      connectionString: `postgresql://postgres:postgres@127.0.0.1:${hostPort}/bomi_wp04`,
    });
    await admin.connect();
    await applyReviewedSqlBaseline(admin);
    for (const rel of proposed) {
      await admin.query(readFileSync(path.join(root, rel), "utf8"));
    }
    await admin.query(`SET search_path TO public, bomi`);
    await admin.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES ($1,'Tenant A','active')`,
      [T],
    );
    await admin.query(`INSERT INTO user_accounts (id, status) VALUES ($1,'active')`, [OWNER]);
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1,$2,'active')`,
      [T, OWNER],
    );
    const session = await admin.query(
      `INSERT INTO onboarding_sessions (tenant_id, scope_type, owner_user_account_id, draft_content)
       VALUES ($1,'tenant',$2,'{}'::jsonb) RETURNING id`,
      [T, OWNER],
    );
    const sessionId = session.rows[0].id;

    // 1. Submit does not auto-activate or auto-approve
    await openApp(admin, T, OWNER);
    const rev = await admin.query(`SELECT bomi.onboarding_submit_revision($1,$2,1) AS id`, [
      T,
      sessionId,
    ]);
    const st = await admin.query(`SELECT status FROM onboarding_sessions WHERE id=$1`, [sessionId]);
    if (!["submitted", "under_validation"].includes(st.rows[0].status)) {
      results.push(`FAIL no-auto-activation: status=${st.rows[0].status}`);
    } else if (st.rows[0].status === "activated" || st.rows[0].status === "approved") {
      results.push("FAIL no-auto-activation: reached activated/approved on submit");
    } else {
      results.push("ok submit leaves session not activated/approved");
    }

    // 2. Duplicate resolved canonical reference rejected (no duplicate reference rows)
    await openApp(admin, T, OWNER);
    await admin.query(
      `INSERT INTO onboarding_references (tenant_id, session_id, reference_type, reference_id, reference_state, created_by)
       VALUES ($1,$2,'tenant',$3,'resolved',$4)`,
      [T, sessionId, T, OWNER],
    );
    const dupClient = new Client({
      connectionString: `postgresql://postgres:postgres@127.0.0.1:${hostPort}/bomi_wp04`,
    });
    await dupClient.connect();
    await openApp(dupClient, T, OWNER);
    let dupRejected = false;
    try {
      await dupClient.query(
        `INSERT INTO onboarding_references (tenant_id, session_id, reference_type, reference_id, reference_state, created_by)
         VALUES ($1,$2,'tenant',$3,'resolved',$4)`,
        [T, sessionId, T, OWNER],
      );
    } catch (e) {
      dupRejected = /unique|duplicate/i.test(e.message);
    }
    await dupClient.end();
    const refCount = await admin.query(
      `SELECT count(*)::int n FROM onboarding_references WHERE session_id=$1 AND reference_type='tenant' AND reference_id=$2`,
      [sessionId, T],
    );
    if (!dupRejected || refCount.rows[0].n !== 1) {
      results.push(`FAIL duplicate reference: rejected=${dupRejected} count=${refCount.rows[0].n}`);
    } else {
      results.push("ok duplicate resolved reference rejected at database");
    }

    // 3. Transaction integrity: rejected self-review does not persist
    await admin.query("RESET ROLE");
    const beforeReviews = await admin.query(
      `SELECT count(*)::int n FROM onboarding_reviews WHERE session_id=$1`,
      [sessionId],
    );
    const reviewClient = new Client({
      connectionString: `postgresql://postgres:postgres@127.0.0.1:${hostPort}/bomi_wp04`,
    });
    await reviewClient.connect();
    await openApp(reviewClient, T, OWNER);
    let selfRejected = false;
    try {
      await reviewClient.query(
        `INSERT INTO onboarding_reviews (tenant_id, session_id, revision_id, decision)
         VALUES ($1,$2,$3,'approve')`,
        [T, sessionId, rev.rows[0].id],
      );
      results.push("FAIL transaction rollback: self-review unexpectedly succeeded");
    } catch {
      selfRejected = true;
    }
    await reviewClient.end();
    const afterReviews = await admin.query(
      `SELECT count(*)::int n FROM onboarding_reviews WHERE session_id=$1`,
      [sessionId],
    );
    if (!selfRejected || afterReviews.rows[0].n !== beforeReviews.rows[0].n) {
      results.push(
        `FAIL transaction rollback: rejected=${selfRejected} count ${beforeReviews.rows[0].n}->${afterReviews.rows[0].n}`,
      );
    } else {
      results.push("ok rejected self-review leaves no persisted review row");
    }

    await admin.end();
  } finally {
    stop();
  }

  const fails = results.filter((r) => r.startsWith("FAIL"));
  console.log(results.join("\n"));
  console.log(
    fails.length
      ? `\nWP04 DISPOSABLE GAPS: ${fails.length} FAIL`
      : "\nWP04 DISPOSABLE GAPS: PASS (local only; not hosted)",
  );
  process.exitCode = fails.length ? 1 : 0;
}

main().catch((e) => {
  stop();
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
