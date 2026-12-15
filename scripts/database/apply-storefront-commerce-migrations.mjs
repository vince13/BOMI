#!/usr/bin/env node
/**
 * Apply reviewed Workstream G storefront commerce migrations/policies to a
 * hosted Postgres database in dependency order:
 *   0030 + functions/004 + policies/027
 *   0031 + functions/005 + policies/028
 *   0032 + policies/029
 *
 * Additive and transactional. Requires HOSTED_EXECUTION_APPROVED=1 and
 * DATABASE_ADMIN_URL. STOREFRONT_VERIFY_ONLY=1 performs read-only postflight
 * verification without applying anything.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.STOREFRONT_VERIFY_ONLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url || (!verifyOnly && !approved)) {
  console.error(
    JSON.stringify({
      event: "storefront_migrations_refused",
      need: [...(verifyOnly ? [] : ["HOSTED_EXECUTION_APPROVED=1"]), "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const files = [
  "database/migrations/0030_storefront_commerce_foundation.sql",
  "database/functions/004_storefront_commerce.sql",
  "database/policies/027_storefront_commerce_rls.sql",
  "database/migrations/0031_storefront_registry_operational_hardening.sql",
  "database/functions/005_storefront_registry_operations.sql",
  "database/policies/028_storefront_registry_operations_rls.sql",
  "database/migrations/0032_storefront_service_periods.sql",
  "database/policies/029_storefront_service_periods_rls.sql",
];

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const checks = {};
  const tables = await client.query(
    `SELECT relname, relrowsecurity, relforcerowsecurity
       FROM pg_class
      WHERE relkind = 'r'
        AND (relname LIKE 'commerce%' OR relname LIKE 'geo\\_%')
      ORDER BY relname`,
  );
  checks.commerce_tables = tables.rows.length === 36 || tables.rows.length === 37;
  checks.rls_enabled_forced =
    tables.rows.length > 0 &&
    tables.rows.every((row) => row.relrowsecurity && row.relforcerowsecurity);
  checks.auth_events_table = tables.rows.some(
    (row) => row.relname === "commerce_storefront_auth_events",
  );
  checks.service_periods_table = tables.rows.some(
    (row) => row.relname === "commerce_service_periods",
  );
  checks.geography_sources_table = tables.rows.some((row) => row.relname === "geo_sources");
  checks.geography_sources_table_or_baseline =
    tables.rows.length === 36 || checks.geography_sources_table;

  const permissions = await client.query(
    "SELECT count(*)::int AS count FROM permissions WHERE code LIKE 'commerce.%'",
  );
  checks.commerce_permissions = permissions.rows[0].count === 10;

  const functions = await client.query(
    `SELECT to_regprocedure('bomi.current_storefront_id()') IS NOT NULL
          AND to_regprocedure('bomi.commerce_business_write_allowed(uuid,text)') IS NOT NULL
          AND to_regprocedure('bomi.storefront_credential_lookup(text)') IS NOT NULL
          AND to_regprocedure('bomi.storefront_credential_mark_used(uuid)') IS NOT NULL
          AND to_regprocedure('bomi.storefront_nonce_accept(uuid,text,timestamptz)') IS NOT NULL
          AND to_regprocedure('bomi.storefront_rate_limit_hit(text,integer,integer)') IS NOT NULL
          AND to_regprocedure('bomi.storefront_record_auth_event(uuid,text,text,text,text)') IS NOT NULL
          AND to_regprocedure('bomi.storefront_auth_monitoring(integer)') IS NOT NULL
          AND to_regprocedure('bomi.storefront_security_cleanup(integer,integer,integer)') IS NOT NULL
          AND to_regprocedure('bomi.storefront_reencrypt_credential(uuid,text,text,text,integer)') IS NOT NULL AS ok`,
  );
  checks.required_functions = functions.rows[0].ok === true;

  const policies = await client.query(
    `SELECT
       EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='commerce_storefronts' AND policyname='commerce_storefronts_select') AS storefronts,
       EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='commerce_media' AND policyname='commerce_media_select') AS media,
       EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='commerce_orders' AND policyname='commerce_orders_select') AS orders,
       EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='commerce_service_periods' AND policyname='commerce_service_periods_select') AS periods,
       NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='commerce_storefront_auth_events') AS no_auth_event_policies`,
  );
  Object.assign(checks, policies.rows[0]);

  const privileges = await client.query(
    `SELECT
       has_table_privilege('bomi_app','public.commerce_storefronts','SELECT') AS storefront_select,
       has_table_privilege('bomi_app','public.commerce_storefronts','INSERT') AS storefront_insert,
       has_table_privilege('bomi_app','public.commerce_service_periods','SELECT') AS period_select,
       has_table_privilege('bomi_app','public.commerce_service_periods','INSERT') AS period_insert,
       NOT has_table_privilege('bomi_app','public.commerce_orders','DELETE') AS no_order_delete,
       NOT has_table_privilege('bomi_app','public.commerce_storefront_request_nonces','SELECT') AS no_nonce_select,
       NOT has_table_privilege('bomi_app','public.commerce_storefront_auth_events','SELECT') AS no_auth_event_select`,
  );
  Object.assign(checks, privileges.rows[0]);

  const provenance = await client.query(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.columns
        WHERE table_schema='public' AND table_name='geo_states' AND column_name='source_code'
     ) AS present`,
  );
  const hasProvenance = provenance.rows[0].present === true;
  const geography = await client.query(
    `SELECT
       (SELECT count(*)::int FROM geo_countries WHERE code='NG') AS nigeria,
       (SELECT count(*)::int FROM geo_states) AS states,
       ${
         hasProvenance
           ? "(SELECT count(*)::int FROM geo_states WHERE source_code IS NULL OR source_record_id IS NULL)"
           : "0"
       } AS unsourced_states`,
  );
  checks.nigeria_reference_present = geography.rows[0].nigeria === 1;
  checks.geography_rows_sourced =
    geography.rows[0].states === 0 || geography.rows[0].unsourced_states === 0;

  const counts = await client.query(
    `SELECT
       (SELECT count(*)::int FROM commerce_storefronts) AS storefronts,
       (SELECT count(*)::int FROM commerce_storefront_credentials) AS credentials,
       (SELECT count(*)::int FROM commerce_service_periods) AS service_periods`,
  );
  const ok = Object.values(checks).every((value) => value === true);
  return { ok, checks, counts: counts.rows[0] };
}

try {
  const existing = await client.query(
    `SELECT to_regclass('public.commerce_storefronts') IS NOT NULL AS storefronts,
            to_regclass('public.commerce_service_periods') IS NOT NULL AS service_periods,
            to_regclass('public.commerce_storefront_auth_events') IS NOT NULL AS auth_events`,
  );
  const present = existing.rows[0];
  if (verifyOnly) {
    const result = await verify();
    console.log(JSON.stringify({ event: "storefront_migrations_verify", ...result }));
    process.exitCode = result.ok ? 0 : 1;
  } else if (present.storefronts || present.service_periods || present.auth_events) {
    console.error(
      JSON.stringify({
        event: "storefront_migrations_refused",
        reason: "one or more storefront commerce migrations already present; use verify-only",
      }),
    );
    process.exitCode = 2;
  } else {
    await client.query("BEGIN");
    for (const file of files) await client.query(readFileSync(path.join(root, file), "utf8"));
    const result = await verify();
    if (!result.ok) throw new Error("post-apply verification failed");
    await client.query("COMMIT");
    console.log(JSON.stringify({ event: "storefront_migrations_applied", ...result }));
  }
} catch (error) {
  try {
    await client.query("ROLLBACK");
  } catch {
    /* noop */
  }
  console.error(
    JSON.stringify({
      event: "storefront_migrations_fail",
      reason: error instanceof Error ? error.message : String(error),
    }),
  );
  process.exitCode = 1;
} finally {
  await client.end();
}
