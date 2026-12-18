#!/usr/bin/env node
/** Read-only hosted payment-owner / DEFINER security inventory (wadhuazwjgyvdcfceunu). */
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
  roles: `
    SELECT rolname, rolsuper, rolbypassrls, rolinherit, rolcreaterole, rolcreatedb, rolcanlogin
    FROM pg_roles
    WHERE rolname IN ('postgres','bomi_app','bomi_payment_owner','bomi_payment_webhook','authenticator','service_role')
    ORDER BY rolname`,
  memberships: `
    SELECT r.rolname AS role, m.rolname AS member
    FROM pg_auth_members am
    JOIN pg_roles r ON r.oid = am.roleid
    JOIN pg_roles m ON m.oid = am.member
    WHERE r.rolname IN ('bomi_payment_owner','bomi_payment_webhook','bomi_app')
       OR m.rolname IN ('bomi_payment_owner','bomi_payment_webhook','bomi_app')
    ORDER BY 1, 2`,
  schema_ownership: `
    SELECT nspname, pg_get_userbyid(nspowner) AS owner
    FROM pg_namespace WHERE nspname IN ('public','bomi')`,
  payment_table_rls: `
    SELECT c.relname, pg_get_userbyid(c.relowner) AS owner,
      c.relrowsecurity AS rls_on, c.relforcerowsecurity AS force_rls
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
      AND c.relname IN (
        'commerce_payment_intents','commerce_payment_provider_events',
        'commerce_business_payment_connection','commerce_business_payment_connection_secret',
        'commerce_business_payment_connection_event','commerce_payment_late_success_review',
        'commerce_storefront_payment_settings','commerce_orders'
      )
    ORDER BY c.relname`,
  payment_policies: `
    SELECT schemaname, tablename, policyname, roles::text, cmd,
      left(qual::text, 200) AS using_snip
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename SIMILAR TO '(commerce_payment|commerce_business_payment|commerce_storefront_payment|commerce_order)%'
    ORDER BY tablename, policyname`,
  definer_functions: `
    SELECT n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' AS signature,
      pg_get_userbyid(p.proowner) AS owner,
      p.prosecdef AS security_definer,
      p.provolatile,
      p.proconfig,
      pg_catalog.array_to_string(p.proacl::text[], ', ') AS acl
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'bomi'
      AND (
        p.proname SIMILAR TO '(commerce_(payment|create_payment|apply_payment|configure_storefront|public_cod|store_payment|link_storefront|revoke_payment|payment_webhook|list_checkout)|payment_(operator|connection|intent)_)%'
        OR p.proname IN ('enforce_commerce_order_payment_status_guard')
      )
    ORDER BY signature`,
  secret_grants: `
    SELECT grantee, privilege_type FROM information_schema.table_privileges
    WHERE table_schema = 'public' AND table_name = 'commerce_business_payment_connection_secret'
    ORDER BY grantee, privilege_type`,
  migration_0037_expected: {
    note: "From database/migrations/0037_storefront_payments_foundation.sql validation block",
    bomi_payment_owner: {
      rolcanlogin: false,
      rolsuper: false,
      rolcreatedb: false,
      rolcreaterole: false,
      rolinherit: false,
      rolbypassrls: true,
    },
    bomi_payment_webhook: {
      rolcanlogin: false,
      rolsuper: false,
      rolcreatedb: false,
      rolcreaterole: false,
      rolinherit: false,
      rolbypassrls: false,
    },
  },
};

const out = { project_ref: tenant, collected_utc: new Date().toISOString(), results: {} };
for (const [k, q] of Object.entries(queries)) {
  if (k === "migration_0037_expected") {
    out.results[k] = q;
    continue;
  }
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
const outPath = path.join(dir, `sc-pay-payment-owner-security-hosted-${ts}.json`);
writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log(JSON.stringify({ event: "payment_owner_security_hosted", outPath }));