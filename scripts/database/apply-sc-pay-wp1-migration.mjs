#!/usr/bin/env node
/**
 * SC-PAY WP1 migration apply/verify (hosted gate).
 * SC_PAY_WP1_VERIFY_ONLY=1 — read-only postflight on DATABASE_ADMIN_URL.
 * SC_PAY_WP1_PREFLIGHT_ONLY=1 — read-only preflight (commerce present, SC-PAY absent).
 * HOSTED_EXECUTION_APPROVED=1 required for apply.
 *
 * Apply runs all five SQL files in a single database transaction. On any stage failure or
 * failed in-transaction verify, the transaction is rolled back (no silent partial apply).
 * Use DATABASE_ADMIN_URL on a session/direct connection (not transaction-pooling mode).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, poolerPgClientOptions } from "./load-env-local.mjs";
import {
  SC_PAY_WP1_APPLY_FILES,
  preflightScPayWp1,
  verifyScPayWp1,
} from "./sc-pay-wp1-verify.mjs";

loadEnvLocal();
const verifyOnly = process.env.SC_PAY_WP1_VERIFY_ONLY === "1";
const preflightOnly = process.env.SC_PAY_WP1_PREFLIGHT_ONLY === "1";
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url || (!verifyOnly && !preflightOnly && !approved)) {
  console.error(
    JSON.stringify({
      event: "sc_pay_wp1_migration_refused",
      need: [
        ...(verifyOnly || preflightOnly ? [] : ["HOSTED_EXECUTION_APPROVED=1"]),
        "DATABASE_ADMIN_URL",
      ],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const files = SC_PAY_WP1_APPLY_FILES.map((file) => path.join(root, file));

const client = new pg.Client(poolerPgClientOptions(url));
await client.connect();

try {
  if (preflightOnly) {
    const result = await preflightScPayWp1(client);
    console.log(JSON.stringify({ event: "sc_pay_wp1_preflight", ...result }));
    process.exit(result.ok ? 0 : 1);
  }

  if (verifyOnly) {
    const result = await verifyScPayWp1(client);
    console.log(JSON.stringify({ event: "sc_pay_wp1_verify", ...result }));
    process.exit(result.ok ? 0 : 1);
  }

  const existing = await client.query(
    `SELECT to_regclass('public.commerce_payment_intents') IS NOT NULL AS present`,
  );
  if (existing.rows[0].present) {
    console.error(
      JSON.stringify({
        event: "sc_pay_wp1_migration_refused",
        reason: "SC-PAY WP1 already present; use SC_PAY_WP1_VERIFY_ONLY=1",
      }),
    );
    process.exit(2);
  }

  const pre = await preflightScPayWp1(client);
  if (!pre.ok) {
    console.error(JSON.stringify({ event: "sc_pay_wp1_preflight_failed", ...pre }));
    process.exit(1);
  }

  const preCounts = pre.counts;
  let failedStage = null;

  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL createrole_self_grant = 'set,inherit'");
    for (const absolutePath of files) {
      const stage = path.relative(root, absolutePath);
      failedStage = stage;
      await client.query(readFileSync(absolutePath, "utf8"));
    }
    failedStage = "verify";
    const verifyResult = await verifyScPayWp1(client);
    if (!verifyResult.ok) {
      const err = new Error("in-transaction post-apply verification failed");
      err.verifyResult = verifyResult;
      throw err;
    }
    await client.query("COMMIT");
    failedStage = null;

    const postCounts = await client.query(
      `SELECT
         (SELECT count(*)::int FROM commerce_orders) AS orders,
         (SELECT count(*)::int FROM commerce_storefronts) AS storefronts`,
    );
    const post = postCounts.rows[0];
    const baselineUnchanged =
      preCounts.orders === post.orders && preCounts.storefronts === post.storefronts;

    console.log(
      JSON.stringify({
        event: "sc_pay_wp1_apply",
        ok: true,
        transaction: "committed",
        stages: files.map((f) => path.relative(root, f)),
        verify: verifyResult.checks,
        preflight_counts: preCounts,
        post_apply_counts: post,
        baseline_data_unchanged: baselineUnchanged,
      }),
    );
    if (!baselineUnchanged) {
      console.error(
        JSON.stringify({
          event: "sc_pay_wp1_baseline_drift_warning",
          pre: preCounts,
          post,
        }),
      );
    }
    process.exit(0);
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      /* connection may be aborted */
    }
    const payload = {
      event: "sc_pay_wp1_migration_fail",
      transaction: "rolled_back",
      failed_stage: failedStage,
      reason: error instanceof Error ? error.message : String(error),
    };
    if (error?.verifyResult) {
      payload.verify = error.verifyResult;
    }
    console.error(JSON.stringify(payload));
    process.exit(1);
  }
} finally {
  await client.end();
}