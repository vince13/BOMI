#!/usr/bin/env node
/** Post-apply checks for IMPL-018 migrations 0019/0020/0021 on hosted Postgres. */
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url) throw new Error("DATABASE_ADMIN_URL required");

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
const checks = [];
let exitCode = 0;

function fail(key, detail) {
  checks.push({ key, ok: false, detail });
  exitCode = 1;
}
function pass(key, detail = true) {
  checks.push({ key, ok: true, detail });
}

await client.connect();
try {
  const outcomes = await client.query(
    `SELECT c.oid::regclass AS tbl, c.relrowsecurity, c.relforcerowsecurity
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = 'onboarding_activation_outcomes'`,
  );
  if (!outcomes.rowCount) fail("table_onboarding_activation_outcomes");
  else {
    pass("table_onboarding_activation_outcomes");
    const r = outcomes.rows[0];
    if (!r.relrowsecurity || !r.relforcerowsecurity) {
      fail("rls_onboarding_activation_outcomes");
    } else pass("rls_onboarding_activation_outcomes");
  }

  const idx = await client.query(
    `SELECT 1 FROM pg_indexes WHERE indexname = 'onboarding_activation_outcomes_business_idx'`,
  );
  idx.rowCount ? pass("index_activation_outcomes_business") : fail("index_activation_outcomes_business");

  const policies = await client.query(
    `SELECT polname FROM pg_policy p
       JOIN pg_class c ON c.oid = p.polrelid
      WHERE c.relname = 'onboarding_activation_outcomes'`,
  );
  const names = policies.rows.map((r) => r.polname);
  for (const want of ["onboarding_activation_outcomes_select", "onboarding_activation_outcomes_insert"]) {
    names.includes(want) ? pass(`policy_${want}`) : fail(`policy_${want}`);
  }

  for (const fn of [
    "provision_tenant_login_membership",
    "actor_may_provision_tenant_membership",
    "onboarding_activation_grant_allowed",
    "grant_write_allowed",
    "enforce_grant_administration",
  ]) {
    const q = await client.query(
      `SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'bomi' AND p.proname = $1`,
      [fn],
    );
    q.rowCount ? pass(`function_bomi_${fn}`) : fail(`function_bomi_${fn}`);
  }

  const appPriv = await client.query(
    `SELECT has_function_privilege('bomi_app', 'bomi.provision_tenant_login_membership(uuid)', 'EXECUTE') AS ok,
            has_function_privilege('bomi_app', 'bomi.onboarding_activation_grant_allowed(text,uuid,uuid,uuid)', 'EXECUTE') AS ok2`,
  );
  appPriv.rows[0].ok ? pass("priv_provision_bomi_app") : fail("priv_provision_bomi_app");
  appPriv.rows[0].ok2 ? pass("priv_activation_grant_bomi_app") : fail("priv_activation_grant_bomi_app");

  const perms = await client.query(
    `SELECT code FROM permissions WHERE code IN ('access.manage_grants','workflow.approve','workforce.manage_employment') ORDER BY 1`,
  );
  pass("permission_catalogue_slice", perms.rows.map((r) => r.code));
} finally {
  await client.end();
}

console.log(JSON.stringify({ event: exitCode === 0 ? "impl_018_postflight_ok" : "impl_018_postflight_fail", checks }, null, 2));
process.exit(exitCode);