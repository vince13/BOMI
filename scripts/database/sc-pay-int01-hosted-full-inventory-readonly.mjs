#!/usr/bin/env node
/** Read-only hosted staging inventory for SC-PAY INT-01 R3/R4. Writes JSON to .local/ */
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, poolerPgClientOptions } from "./load-env-local.mjs";

const EXPECTED = "wadhuazwjgyvdcfceunu";
loadEnvLocal();
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url) throw new Error("DATABASE_ADMIN_URL required");
const tenant = decodeURIComponent(new URL(url.replace(/^postgresql:/, "postgres:")).username).split(".").pop();
if (tenant !== EXPECTED) throw new Error(`project ref mismatch: ${tenant}`);

const client = new pg.Client(poolerPgClientOptions(url));
await client.connect();

const queries = {
  identity: `SELECT now() AT TIME ZONE 'utc' AS collected_utc, current_database(), current_user, version()`,
  probe_object: `SELECT c.oid::regclass::text AS name, c.relkind, pg_get_userbyid(c.relowner) AS owner,
    c.relrowsecurity AS rls, c.relforcerowsecurity AS force_rls,
    (SELECT count(*)::bigint FROM pg_depend d WHERE d.refobjid = c.oid AND d.deptype = 'n') AS dependents
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = '_sc_pay_gate_c_probe'`,
  int01_relations: `SELECT c.relname, c.relkind, pg_get_userbyid(c.relowner) AS owner,
    c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS force_rls,
    pg_stat_get_live_tuples(c.oid) AS est_live_rows
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND (
      c.relname LIKE 'commerce_business_payment%'
      OR c.relname IN ('commerce_payment_late_success_review','commerce_business_payment_policy','commerce_storefront_payment_policy')
    )
    ORDER BY c.relname, c.relkind`,
  row_counts: `SELECT 'commerce_business_payment_connection' AS t,
    (SELECT count(*)::bigint FROM commerce_business_payment_connection) AS rows
    UNION ALL SELECT 'commerce_business_payment_connection_event',
    (SELECT count(*)::bigint FROM commerce_business_payment_connection_event)`,
  policies_int01: `SELECT schemaname, tablename, policyname, roles, cmd, qual IS NOT NULL AS has_using, with_check IS NOT NULL AS has_with_check
    FROM pg_policies WHERE schemaname = 'public' AND tablename LIKE 'commerce_business_payment%'`,
  policies_late: `SELECT * FROM pg_policies WHERE schemaname = 'public'
    AND tablename IN ('commerce_business_payment_policy','commerce_storefront_payment_policy','commerce_payment_late_success_review')`,
  connection_id_column: `SELECT column_name, data_type, is_nullable, column_default
    FROM information_schema.columns WHERE table_schema='public' AND table_name='commerce_payment_intents'
    AND column_name IN ('connection_id','tenant_id','storefront_id')`,
  int01_functions: `SELECT p.proname, pg_get_userbyid(p.proowner) AS owner, p.prosecdef, p.provolatile, p.proconfig
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'bomi'
    AND p.proname SIMILAR TO '(commerce_(create_payment_connection|public_cod_allowed|payment_webhook|store_payment|link_storefront|revoke_payment)|payment_connection_assert|commerce_is_prepaid)%'
    ORDER BY p.proname`,
  apply_result_check: `SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
    WHERE conname = 'commerce_payment_provider_events_apply_result_check'`,
  fk_dependents_on_partial: `SELECT conname, conrelid::regclass::text AS from_tbl, confrelid::regclass::text AS to_tbl
    FROM pg_constraint WHERE contype = 'f' AND (
      confrelid IN ('public.commerce_business_payment_connection'::regclass, 'public.commerce_business_payment_connection_event'::regclass)
      OR conrelid IN ('public.commerce_business_payment_connection'::regclass, 'public.commerce_business_payment_connection_event'::regclass)
    )`,
  triggers_partial: `SELECT tgname, relname AS table_name FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname='public' AND NOT t.tgisinternal AND c.relname LIKE 'commerce_business_payment%'`,
  schema_privs: `SELECT nspname, (aclexplode(nspacl)).grantee::regrole::text AS grantee,
    (aclexplode(nspacl)).privilege_type AS priv
    FROM pg_namespace n WHERE nspname IN ('public','bomi')
    AND nspacl IS NOT NULL`,
  role_attrs: `SELECT rolname, rolsuper, rolbypassrls, rolcanlogin FROM pg_roles
    WHERE rolname IN ('postgres','bomi_payment_owner','bomi_app','bomi_payment_webhook')`,
  secret_grants: `SELECT grantee, privilege_type FROM information_schema.table_privileges
    WHERE table_schema='public' AND table_name='commerce_business_payment_connection_secret'`,
  enablement_connection_id: `SELECT EXISTS (
    SELECT 1 FROM information_schema.columns WHERE table_schema='public'
    AND table_name='commerce_storefront_payment_provider_enablements' AND column_name='connection_id') AS col_present`,
};

const out = { project_ref: tenant, results: {} };
for (const [k, q] of Object.entries(queries)) {
  try {
    const r = await client.query(q);
    out.results[k] = r.rows;
  } catch (e) {
    out.results[k] = { error: e.message };
  }
}
await client.end();
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../.local");
mkdirSync(dir, { recursive: true });
const ts = new Date().toISOString().replace(/[:.]/g, "-");
const outPath = path.join(dir, `sc-pay-int01-hosted-full-inventory-${ts}.json`);
writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log(JSON.stringify({ event: "hosted_inventory", outPath, keys: Object.keys(out.results) }));