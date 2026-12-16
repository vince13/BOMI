#!/usr/bin/env node
/**
 * SC-PAY WP1 ownership remediation 0040 (hosted gate — not run unless authorized).
 * SC_PAY_WP1_OWNERSHIP_VERIFY_ONLY=1 — read-only verify via sc-pay-wp1-verify.mjs
 * HOSTED_EXECUTION_APPROVED=1 required for apply.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, poolerPgClientOptions } from "./load-env-local.mjs";
import { verifyScPayWp1 } from "./sc-pay-wp1-verify.mjs";

loadEnvLocal();
const verifyOnly = process.env.SC_PAY_WP1_OWNERSHIP_VERIFY_ONLY === "1";
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url || (!verifyOnly && !approved)) {
  console.error(
    JSON.stringify({
      event: "sc_pay_wp1_ownership_refused",
      need: [
        ...(verifyOnly ? [] : ["HOSTED_EXECUTION_APPROVED=1"]),
        "DATABASE_ADMIN_URL",
      ],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migration = path.join(
  root,
  "database/migrations/0040_storefront_payment_function_ownership.sql",
);

const client = new pg.Client(poolerPgClientOptions(url));
await client.connect();

try {
  if (verifyOnly) {
    const result = await verifyScPayWp1(client);
    console.log(JSON.stringify({ event: "sc_pay_wp1_ownership_verify", ...result }));
    process.exit(result.ok ? 0 : 1);
  }

  const probe = await client.query(
    `SELECT pg_get_userbyid(p.proowner) AS owner
       FROM pg_proc p
      WHERE p.oid = to_regprocedure('bomi.commerce_list_checkout_payment_providers(uuid, text, text, text)')`,
  );
  if (probe.rows[0]?.owner === "bomi_payment_owner") {
    console.error(
      JSON.stringify({
        event: "sc_pay_wp1_ownership_refused",
        reason: "0040 already applied; use SC_PAY_WP1_OWNERSHIP_VERIFY_ONLY=1",
      }),
    );
    process.exit(2);
  }

  await client.query("BEGIN");
  try {
    await client.query(readFileSync(migration, "utf8"));
    const verifyResult = await verifyScPayWp1(client);
    if (!verifyResult.ok) {
      const err = new Error("in-transaction ownership verify failed");
      err.verifyResult = verifyResult;
      throw err;
    }
    await client.query("COMMIT");
    console.log(
      JSON.stringify({
        event: "sc_pay_wp1_ownership_applied",
        ok: true,
        transaction: "committed",
        verify: verifyResult.checks,
      }),
    );
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error(
      JSON.stringify({
        event: "sc_pay_wp1_ownership_fail",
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