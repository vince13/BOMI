#!/usr/bin/env node
/**
 * SC-PAY WP1 migration apply/verify (hosted gate — not authorised in WP1).
 * SC_PAY_WP1_VERIFY_ONLY=1 — read-only postflight on DATABASE_ADMIN_URL.
 * HOSTED_EXECUTION_APPROVED=1 required for apply.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, poolerPgClientOptions } from "./load-env-local.mjs";

loadEnvLocal();
const verifyOnly = process.env.SC_PAY_WP1_VERIFY_ONLY === "1";
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url || (!verifyOnly && !approved)) {
  console.error(
    JSON.stringify({
      event: "sc_pay_wp1_migration_refused",
      need: [...(verifyOnly ? [] : ["HOSTED_EXECUTION_APPROVED=1"]), "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const files = [
  "database/migrations/0037_storefront_payments_foundation.sql",
  "database/migrations/0038_storefront_payment_provider_registry.sql",
  "database/migrations/0039_storefront_payment_multi_provider_config.sql",
  "database/functions/007_storefront_payments.sql",
  "database/policies/032_storefront_payments_rls.sql",
];

const client = new pg.Client(poolerPgClientOptions(url));
await client.connect();

try {
  if (!verifyOnly) {
    for (const file of files) {
      await client.query(readFileSync(path.join(root, file), "utf8"));
    }
  }
  const tables = await client.query(
    `SELECT count(*)::int AS c FROM information_schema.tables
      WHERE table_schema='public'
        AND table_name IN (
          'commerce_payment_intents',
          'commerce_payment_provider_events',
          'commerce_storefront_payment_settings',
          'commerce_storefront_payment_provider_enablements'
        )`,
  );
  const perms = await client.query(
    `SELECT count(*)::int AS c FROM permissions WHERE code LIKE 'commerce.payment.%'`,
  );
  const registry = await client.query(
    `SELECT count(*)::int AS c FROM commerce_payment_provider_registry WHERE status='active'`,
  );
  const ok = tables.rows[0].c === 4 && perms.rows[0].c === 3 && registry.rows[0].c >= 3;
  console.log(
    JSON.stringify({
      event: verifyOnly ? "sc_pay_wp1_verify" : "sc_pay_wp1_apply",
      ok,
      tables: tables.rows[0].c,
      permissions: perms.rows[0].c,
    }),
  );
  if (!ok) process.exit(1);
} finally {
  await client.end();
}