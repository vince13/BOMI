#!/usr/bin/env node
/**
 * Apply SC-DEL geography provenance migration 0034 + policy 030 to hosted staging.
 * Additive: source metadata table, provenance columns, source-record/pcode indexes.
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 * GEOGRAPHY_PROVENANCE_VERIFY_ONLY=1 performs read-only verification.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.GEOGRAPHY_PROVENANCE_VERIFY_ONLY === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url || (!verifyOnly && !approved)) {
  console.error(
    JSON.stringify({
      event: "geography_provenance_migration_refused",
      need: [...(verifyOnly ? [] : ["HOSTED_EXECUTION_APPROVED=1"]), "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const files = [
  "database/migrations/0034_storefront_geography_provenance.sql",
  "database/policies/030_storefront_geography_provenance_rls.sql",
];
const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function verify() {
  const checks = await client.query(
    `SELECT
       to_regclass('public.geo_sources') IS NOT NULL AS sources_table,
       EXISTS (
         SELECT 1 FROM pg_class
          WHERE oid = to_regclass('public.geo_sources')
            AND relrowsecurity AND relforcerowsecurity
       ) AS sources_rls_forced,
       EXISTS (
         SELECT 1 FROM pg_policies
          WHERE schemaname='public' AND tablename='geo_sources' AND policyname='geo_sources_select'
       ) AS sources_policy,
       has_table_privilege('bomi_app','public.geo_sources','SELECT') AS sources_select,
       NOT has_table_privilege('bomi_app','public.geo_sources','INSERT') AS no_sources_insert,
       (SELECT count(*)::int FROM information_schema.columns
         WHERE table_schema='public' AND table_name='geo_states'
           AND column_name IN ('source_code','source_record_id','source_metadata')) = 3 AS state_columns,
       (SELECT count(*)::int FROM information_schema.columns
         WHERE table_schema='public' AND table_name='geo_lgas'
           AND column_name IN ('source_code','source_record_id','source_metadata')) = 3 AS lga_columns,
       (SELECT count(*)::int FROM information_schema.columns
         WHERE table_schema='public' AND table_name='geo_localities'
           AND column_name IN ('source_code','source_record_id','pcode','source_metadata')) = 4 AS locality_columns,
       (SELECT count(*)::int FROM pg_indexes
         WHERE schemaname='public'
           AND indexname IN (
             'geo_states_source_record_idx',
             'geo_lgas_source_record_idx',
             'geo_localities_source_record_idx',
             'geo_localities_source_pcode_idx',
             'geo_localities_lga_name_idx'
           )) = 5 AS indexes_present`,
  );
  const counts = await client.query(
    `SELECT
       (SELECT count(*)::int FROM geo_sources) AS sources,
       (SELECT count(*)::int FROM geo_countries) AS countries,
       (SELECT count(*)::int FROM geo_states) AS states,
       (SELECT count(*)::int FROM geo_lgas) AS lgas,
       (SELECT count(*)::int FROM geo_localities) AS localities`,
  );
  const ok = Object.values(checks.rows[0]).every((value) => value === true);
  return { ok, checks: checks.rows[0], counts: counts.rows[0] };
}

try {
  const existing = await client.query(
    "SELECT to_regclass('public.geo_sources') IS NOT NULL AS present",
  );
  if (verifyOnly) {
    const result = await verify();
    console.log(JSON.stringify({ event: "geography_provenance_verify", ...result }));
    process.exitCode = result.ok ? 0 : 1;
  } else if (existing.rows[0].present) {
    console.error(
      JSON.stringify({
        event: "geography_provenance_migration_refused",
        reason: "0034 already present; use GEOGRAPHY_PROVENANCE_VERIFY_ONLY=1",
      }),
    );
    process.exitCode = 2;
  } else {
    await client.query("BEGIN");
    for (const file of files) await client.query(readFileSync(path.join(root, file), "utf8"));
    const result = await verify();
    if (!result.ok) throw new Error("post-apply verification failed");
    await client.query("COMMIT");
    console.log(JSON.stringify({ event: "geography_provenance_migration_applied", ...result }));
  }
} catch (error) {
  try {
    await client.query("ROLLBACK");
  } catch {
    /* noop */
  }
  console.error(
    JSON.stringify({
      event: "geography_provenance_migration_fail",
      reason: error instanceof Error ? error.message : String(error),
    }),
  );
  process.exitCode = 1;
} finally {
  await client.end();
}
