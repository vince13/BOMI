#!/usr/bin/env node
/**
 * Apply SC-NOT notifications migrations 0036 + 006 + 031 to hosted staging.
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 * SC_NOT_VERIFY_ONLY=1 — read-only postflight.
 * SC_NOT_PREFLIGHT_ONLY=1 — read-only preflight (0035 present, 0036 absent, baseline counts).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.SC_NOT_VERIFY_ONLY === "1";
const preflightOnly = process.env.SC_NOT_PREFLIGHT_ONLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url || (!verifyOnly && !preflightOnly && !approved)) {
  console.error(
    JSON.stringify({
      event: "sc_not_migration_refused",
      need: [
        ...(verifyOnly || preflightOnly ? [] : ["HOSTED_EXECUTION_APPROVED=1"]),
        "DATABASE_ADMIN_URL",
      ],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const files = [
  "database/migrations/0036_storefront_notifications.sql",
  "database/functions/006_storefront_notifications.sql",
  "database/policies/031_storefront_notifications_rls.sql",
];

const NOTIFICATION_TABLES = [
  "commerce_notification_settings",
  "commerce_notifications",
  "commerce_notification_attempts",
  "commerce_notification_preferences",
  "commerce_notification_suppressions",
  "commerce_notification_opt_out_tokens",
];

const NOTIFICATION_FUNCTIONS = [
  "commerce_enqueue_notification_intent",
  "notification_mask_recipient",
  "notification_backoff_seconds",
  "notification_emit_audit",
  "notification_operator_assert",
  "notification_legal_opted_out",
  "notification_operator_set_settings",
  "notification_operator_requeue",
  "notification_operator_cancel",
  "notification_operator_set_preference",
  "notification_operator_list_preferences",
  "notification_operator_manage_suppression",
  "storefront_notification_opt_out",
  "notification_reap_expired",
  "notification_claim_due",
  "notification_get_context",
  "notification_register_opt_out_token",
  "notification_authorize_send",
  "notification_record_result",
];

const NOTIFICATION_APP_FUNCTIONS = new Set([
  "commerce_enqueue_notification_intent",
  "notification_operator_set_settings",
  "notification_operator_requeue",
  "notification_operator_cancel",
  "notification_operator_set_preference",
  "notification_operator_list_preferences",
  "notification_operator_manage_suppression",
  "storefront_notification_opt_out",
]);

const NOTIFICATION_WORKER_FUNCTIONS = new Set([
  "notification_reap_expired",
  "notification_claim_due",
  "notification_get_context",
  "notification_register_opt_out_token",
  "notification_authorize_send",
  "notification_record_result",
]);

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function baselineCounts() {
  const counts = await client.query(
    `SELECT
       (SELECT count(*)::int FROM commerce_orders) AS orders,
       (SELECT count(*)::int FROM commerce_order_events) AS order_events,
       (SELECT count(*)::int FROM commerce_media) AS media,
       (SELECT count(*)::int FROM geo_states) AS geo_states`,
  );
  return counts.rows[0];
}

async function preflight() {
  const head = await client.query(
    `SELECT
       to_regprocedure('bomi.storefront_media_quarantine_candidates(integer)') IS NOT NULL AS sc_int_0035_fn,
       to_regclass('public.commerce_notifications') IS NULL AS sc_not_absent`,
  );
  const row = head.rows[0];
  const ok = row.sc_int_0035_fn === true && row.sc_not_absent === true;
  const counts = await baselineCounts();
  return { ok, checks: row, counts };
}

async function verify() {
  const tables = await client.query(
    `SELECT count(*)::int AS n
       FROM pg_catalog.pg_class AS c
       JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = ANY($1::text[])`,
    [NOTIFICATION_TABLES],
  );
  const tablesOk = tables.rows[0].n === 6;

  const fnState = await client.query(
    `SELECT proc.proname, proc.prosecdef,
            proc.proconfig,
            proc.proowner::regrole::text AS owner,
            has_function_privilege('bomi_app', proc.oid, 'EXECUTE') AS app_exec,
            has_function_privilege('bomi_notification_worker', proc.oid, 'EXECUTE') AS worker_exec,
            has_function_privilege('bomi_login', proc.oid, 'EXECUTE') AS login_exec,
            EXISTS (
              SELECT 1 FROM pg_catalog.aclexplode(COALESCE(proc.proacl, pg_catalog.acldefault('f', proc.proowner))) AS acl
               WHERE acl.grantee = 0
            ) AS public_grant
       FROM pg_catalog.pg_proc AS proc
       JOIN pg_catalog.pg_namespace AS namespace ON namespace.oid = proc.pronamespace
      WHERE namespace.nspname = 'bomi' AND proc.proname = ANY($1::text[])
      ORDER BY proc.proname`,
    [NOTIFICATION_FUNCTIONS],
  );
  const fnOk =
    fnState.rows.length === NOTIFICATION_FUNCTIONS.length &&
    fnState.rows.every(
      (row) =>
        row.owner === "bomi_notification_owner" &&
        row.prosecdef === true &&
        Array.isArray(row.proconfig) &&
        row.proconfig.includes("search_path=pg_catalog") &&
        row.public_grant === false &&
        row.login_exec === false &&
        row.app_exec === NOTIFICATION_APP_FUNCTIONS.has(row.proname) &&
        row.worker_exec === NOTIFICATION_WORKER_FUNCTIONS.has(row.proname) &&
        !(NOTIFICATION_APP_FUNCTIONS.has(row.proname) && NOTIFICATION_WORKER_FUNCTIONS.has(row.proname)),
    );

  const tableState = await client.query(
    `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity,
            has_table_privilege('bomi_app', c.oid, 'SELECT') AS app_select,
            has_table_privilege('bomi_app', c.oid, 'INSERT') AS app_insert,
            has_table_privilege('bomi_notification_worker', c.oid, 'SELECT') AS worker_select,
            CASE
              WHEN EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bomi_notification_worker_login')
              THEN has_table_privilege('bomi_notification_worker_login', c.oid, 'SELECT')
              ELSE false
            END AS login_select,
            EXISTS (
              SELECT 1 FROM pg_catalog.aclexplode(COALESCE(c.relacl, pg_catalog.acldefault('r', c.relowner))) AS acl
               WHERE acl.grantee = 0
            ) AS public_grant
       FROM pg_catalog.pg_class AS c
       JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = ANY($1::text[])
      ORDER BY c.relname`,
    [NOTIFICATION_TABLES],
  );
  const tableAclOk =
    tableState.rows.length === 6 &&
    tableState.rows.every(
      (row) =>
        row.relrowsecurity === true &&
        row.relforcerowsecurity === true &&
        row.public_grant === false &&
        row.app_select === true &&
        row.app_insert === false &&
        row.worker_select === false &&
        row.login_select === false,
    );

  const policies = await client.query(
    `SELECT count(*)::int AS n
       FROM pg_policies
      WHERE schemaname = 'public' AND tablename = ANY($1::text[])`,
    [NOTIFICATION_TABLES],
  );
  const policiesOk = policies.rows[0].n === 6;

  const perms = await client.query(
    `SELECT count(*)::int AS n FROM permissions
      WHERE code IN ('commerce.notification.read', 'commerce.notification.operate')`,
  );
  const permsOk = perms.rows[0].n === 2;

  const roles = await client.query(
    `SELECT count(*)::int AS n FROM pg_roles
      WHERE rolname IN ('bomi_notification_owner', 'bomi_notification_worker')`,
  );
  const rolesOk = roles.rows[0].n === 2;

  const schemaPrivs = await client.query(
    `SELECT
       has_schema_privilege('bomi_notification_owner','bomi','USAGE') AS owner_usage,
       has_schema_privilege('bomi_notification_owner','bomi','CREATE') AS owner_create,
       has_schema_privilege('bomi_notification_worker','bomi','USAGE') AS worker_usage,
       has_schema_privilege('bomi_notification_worker','bomi','CREATE') AS worker_create`,
  );
  const schemaOk =
    schemaPrivs.rows[0].owner_usage === true &&
    schemaPrivs.rows[0].owner_create === false &&
    schemaPrivs.rows[0].worker_usage === true &&
    schemaPrivs.rows[0].worker_create === false;

  const checks = {
    tables_ok: tablesOk,
    functions_ok: fnOk,
    table_acl_ok: tableAclOk,
    policies_ok: policiesOk,
    permissions_ok: permsOk,
    roles_ok: rolesOk,
    schema_ok: schemaOk,
  };
  const ok = Object.values(checks).every((v) => v === true);
  const counts = await client.query(
    `SELECT
       (SELECT count(*)::int FROM commerce_notification_settings) AS settings,
       (SELECT count(*)::int FROM commerce_notifications) AS notifications`,
  );
  return { ok, checks, counts: counts.rows[0] };
}

try {
  if (preflightOnly) {
    const result = await preflight();
    console.log(JSON.stringify({ event: "sc_not_preflight", ...result }));
    process.exitCode = result.ok ? 0 : 1;
  } else {
    const existing = await client.query(
      "SELECT to_regclass('public.commerce_notifications') IS NOT NULL AS present",
    );
    if (verifyOnly) {
      const result = await verify();
      const baseline = await baselineCounts();
      console.log(
        JSON.stringify({ event: "sc_not_migration_verify", ...result, baseline_counts: baseline }),
      );
      process.exitCode = result.ok ? 0 : 1;
    } else if (existing.rows[0].present) {
      console.error(
        JSON.stringify({
          event: "sc_not_migration_refused",
          reason: "0036 already present; use SC_NOT_VERIFY_ONLY=1",
        }),
      );
      process.exitCode = 2;
    } else {
      const pre = await preflight();
      if (!pre.ok) {
        console.error(JSON.stringify({ event: "sc_not_preflight_failed", ...pre }));
        process.exitCode = 1;
      } else {
        const preCounts = pre.counts;
        await client.query("BEGIN");
        await client.query("SET LOCAL createrole_self_grant = 'set,inherit'");
        for (const file of files) {
          await client.query(readFileSync(path.join(root, file), "utf8"));
        }
        const result = await verify();
        if (!result.ok) throw new Error("post-apply verification failed");
        await client.query("COMMIT");
        const postBaseline = await baselineCounts();
        const countsUnchanged =
          preCounts.orders === postBaseline.orders &&
          preCounts.order_events === postBaseline.order_events &&
          preCounts.media === postBaseline.media &&
          preCounts.geo_states === postBaseline.geo_states;
        console.log(
          JSON.stringify({
            event: "sc_not_migration_applied",
            ...result,
            preflight_counts: preCounts,
            post_apply_baseline_counts: postBaseline,
            baseline_data_unchanged: countsUnchanged,
          }),
        );
        if (!countsUnchanged) {
          console.error(
            JSON.stringify({
              event: "sc_not_baseline_drift_warning",
              pre: preCounts,
              post: postBaseline,
            }),
          );
        }
      }
    }
  }
} catch (error) {
  try {
    await client.query("ROLLBACK");
  } catch {
    /* noop */
  }
  console.error(
    JSON.stringify({
      event: "sc_not_migration_fail",
      reason: error instanceof Error ? error.message : String(error),
    }),
  );
  process.exitCode = 1;
} finally {
  await client.end();
}