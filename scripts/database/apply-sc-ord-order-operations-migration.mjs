#!/usr/bin/env node
/**
 * Apply SC-ORD order operations migration 0033 to hosted staging.
 * Additive: assignment column, indexes, assignment guard trigger,
 * operator directory and committed-quantity helper functions.
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 * SC_ORD_VERIFY_ONLY=1 performs read-only verification.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.SC_ORD_VERIFY_ONLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url || (!verifyOnly && !approved)) {
  console.error(
    JSON.stringify({
      event: "sc_ord_migration_refused",
      need: [...(verifyOnly ? [] : ["HOSTED_EXECUTION_APPROVED=1"]), "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const file = "database/migrations/0033_storefront_order_operations.sql";
const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const checks = await client.query(
    `SELECT
       EXISTS (
         SELECT 1 FROM information_schema.columns
          WHERE table_schema='public' AND table_name='commerce_orders'
            AND column_name='assigned_user_account_id'
       ) AS assignment_column,
       (SELECT count(*)::int FROM pg_indexes
         WHERE schemaname='public'
           AND indexname IN (
             'commerce_orders_tenant_status_idx',
             'commerce_orders_branch_placed_idx',
             'commerce_orders_fulfilment_idx',
             'commerce_orders_assigned_idx'
           )) = 4 AS indexes_present,
       EXISTS (
         SELECT 1 FROM pg_trigger
          WHERE tgrelid='public.commerce_orders'::regclass
            AND tgname='commerce_orders_assignment_guard'
            AND NOT tgisinternal
       ) AS assignment_guard,
       to_regprocedure('bomi.commerce_order_operators(uuid)') IS NOT NULL AS operators_fn,
       to_regprocedure('bomi.commerce_variant_committed_quantity(uuid)') IS NOT NULL AS committed_fn,
       has_function_privilege('bomi_app','bomi.commerce_order_operators(uuid)','EXECUTE') AS operators_exec,
       has_function_privilege('bomi_app','bomi.commerce_variant_committed_quantity(uuid)','EXECUTE') AS committed_exec`,
  );
  const ok = Object.values(checks.rows[0]).every((value) => value === true);
  const counts = await client.query(
    `SELECT
       (SELECT count(*)::int FROM commerce_orders) AS orders,
       (SELECT count(*)::int FROM commerce_order_events) AS events`,
  );
  return { ok, checks: checks.rows[0], counts: counts.rows[0] };
}

try {
  const existing = await client.query(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.columns
        WHERE table_schema='public' AND table_name='commerce_orders'
          AND column_name='assigned_user_account_id'
     ) AS present`,
  );
  if (verifyOnly) {
    const result = await verify();
    console.log(JSON.stringify({ event: "sc_ord_migration_verify", ...result }));
    process.exitCode = result.ok ? 0 : 1;
  } else if (existing.rows[0].present) {
    console.error(
      JSON.stringify({
        event: "sc_ord_migration_refused",
        reason: "0033 already present; use SC_ORD_VERIFY_ONLY=1",
      }),
    );
    process.exitCode = 2;
  } else {
    await client.query("BEGIN");
    await client.query(readFileSync(path.join(root, file), "utf8"));
    const result = await verify();
    if (!result.ok) throw new Error("post-apply verification failed");
    await client.query("COMMIT");
    console.log(JSON.stringify({ event: "sc_ord_migration_applied", ...result }));
  }
} catch (error) {
  try {
    await client.query("ROLLBACK");
  } catch {
    /* noop */
  }
  console.error(
    JSON.stringify({
      event: "sc_ord_migration_fail",
      reason: error instanceof Error ? error.message : String(error),
    }),
  );
  process.exitCode = 1;
} finally {
  await client.end();
}
