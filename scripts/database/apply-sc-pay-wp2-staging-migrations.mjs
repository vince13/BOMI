#!/usr/bin/env node
/**
 * Apply SC-PAY WP2 migrations 0041 + 0042 on hosted staging (authorized gate).
 * SC_PAY_WP2_VERIFY_ONLY=1 — read-only WP1+WP2 verify.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, poolerPgClientOptions } from "./load-env-local.mjs";
import { verifyScPayWp2 } from "./sc-pay-wp2-verify.mjs";

loadEnvLocal();
const verifyOnly = process.env.SC_PAY_WP2_VERIFY_ONLY === "1";
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url || (!verifyOnly && !approved)) {
  console.error(
    JSON.stringify({
      event: "sc_pay_wp2_apply_refused",
      need: [...(verifyOnly ? [] : ["HOSTED_EXECUTION_APPROVED=1"]), "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migrations = [
  "database/migrations/0041_storefront_payment_webhook_role_membership.sql",
  "database/migrations/0042_storefront_payment_intent_storefront_rls.sql",
];

const client = new pg.Client(poolerPgClientOptions(url));
await client.connect();

try {
  if (verifyOnly) {
    const result = await verifyScPayWp2(client);
    console.log(JSON.stringify({ event: "sc_pay_wp2_verify", ...result }));
    process.exit(result.ok ? 0 : 1);
  }

  const memberBefore = await client.query(
    `SELECT pg_has_role('bomi_app', 'bomi_payment_webhook', 'MEMBER') AS member`,
  );
  if (memberBefore.rows[0]?.member === true) {
    const policy = await client.query(
      `SELECT pg_get_expr(p.polqual, p.polrelid) AS qual
         FROM pg_policy p
         JOIN pg_class c ON c.oid = p.polrelid
        WHERE c.relname = 'commerce_payment_intents'
          AND p.polname = 'commerce_payment_intents_select'`,
    );
    const qual = policy.rows[0]?.qual ?? "";
    if (qual.includes("current_storefront_id")) {
      console.error(
        JSON.stringify({
          event: "sc_pay_wp2_apply_refused",
          reason: "0041+0042 appear applied; use SC_PAY_WP2_VERIFY_ONLY=1",
        }),
      );
      process.exit(2);
    }
  }

  const ownerProbe = await client.query(
    `SELECT pg_get_userbyid(p.proowner) AS owner
       FROM pg_proc p
      WHERE p.oid = to_regprocedure('bomi.commerce_apply_payment_provider_event(text, text, text, text, text, bigint, text, text)')`,
  );
  if (ownerProbe.rows[0]?.owner !== "bomi_payment_owner") {
    console.error(
      JSON.stringify({
        event: "sc_pay_wp2_apply_refused",
        reason: "0040 ownership prerequisite missing",
        owner: ownerProbe.rows[0]?.owner,
      }),
    );
    process.exit(2);
  }

  await client.query("BEGIN");
  try {
    for (const file of migrations) {
      await client.query(readFileSync(path.join(root, file), "utf8"));
    }
    const verifyResult = await verifyScPayWp2(client);
    if (!verifyResult.ok) {
      const err = new Error("in-transaction WP2 verify failed");
      err.verifyResult = verifyResult;
      throw err;
    }
    await client.query("COMMIT");
    const after = await verifyScPayWp2(client);
    console.log(
      JSON.stringify({
        event: "sc_pay_wp2_migrations_applied",
        ok: true,
        migrations,
        transaction: "committed",
        verify: after.checks,
      }),
    );
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error(
      JSON.stringify({
        event: "sc_pay_wp2_migrations_fail",
        transaction: "rolled_back",
        reason: error instanceof Error ? error.message : String(error),
        verify: error?.verifyResult,
      }),
    );
    process.exit(1);
  }
} finally {
  await client.end();
}