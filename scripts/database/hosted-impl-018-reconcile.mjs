#!/usr/bin/env node
/** Read-only reconcile: hosted migration history vs IMPL-018 0019/0020/0021 prerequisites. */
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url) {
  console.error("DATABASE_ADMIN_URL required");
  process.exit(2);
}

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

const report = { ok: true, checks: {}, blockers: [] };

function set(key, value, blocker = false) {
  report.checks[key] = value;
  if (blocker && !value) {
    report.ok = false;
    report.blockers.push(key);
  }
}

try {
  const ver = await client.query("SELECT version()");
  report.checks.server_version = ver.rows[0].version.split(",")[0];

  set(
    "has_tenants",
    Boolean((await client.query(`SELECT to_regclass('public.tenants')`)).rows[0].to_regclass),
  );
  set(
    "has_onboarding_sessions",
    Boolean(
      (await client.query(`SELECT to_regclass('public.onboarding_sessions')`)).rows[0].to_regclass,
    ),
    true,
  );

  const idx0016 = await client.query(
    `SELECT 1 FROM pg_indexes WHERE indexname = 'workflow_permission_grants_tenant_workflow_approve_one_active'`,
  );
  set("prereq_0016_workflow_idx", idx0016.rowCount > 0, true);

  const submitFn = await client.query(
    `SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'bomi' AND p.proname = 'onboarding_submit_revision'`,
  );
  set("prereq_onboarding_submit_fn", submitFn.rowCount > 0, true);

  const outcomes = await client.query(
    `SELECT to_regclass('public.onboarding_activation_outcomes') AS r`,
  );
  set("mig_0019_outcomes_table", Boolean(outcomes.rows[0].r));

  const outcomesRls = await client.query(
    `SELECT c.relrowsecurity, c.relforcerowsecurity
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = 'onboarding_activation_outcomes'`,
  );
  if (outcomesRls.rowCount) {
    const r = outcomesRls.rows[0];
    set("mig_0019_rls_enabled", r.relrowsecurity && r.relforcerowsecurity);
  } else {
    set("mig_0019_rls_enabled", false);
  }

  const prov = await client.query(
    `SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'bomi' AND p.proname = 'provision_tenant_login_membership'`,
  );
  set("mig_0020_provision_fn", prov.rowCount > 0);

  const actGrant = await client.query(
    `SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'bomi' AND p.proname = 'onboarding_activation_grant_allowed'`,
  );
  set("mig_0021_activation_grant_fn", actGrant.rowCount > 0);

  const grantWrite = await client.query(
    `SELECT pg_get_functiondef(p.oid) AS def
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi' AND p.proname = 'grant_write_allowed'
      ORDER BY p.oid DESC LIMIT 1`,
  );
  const def = grantWrite.rows[0]?.def ?? "";
  set(
    "mig_0021_grant_write_references_activation",
    def.includes("onboarding_activation_grant_allowed"),
  );

  const provDef = await client.query(
    `SELECT pg_get_functiondef(p.oid) AS def
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi' AND p.proname = 'provision_tenant_login_membership'
      ORDER BY p.oid DESC LIMIT 1`,
  );
  const provBody = provDef.rows[0]?.def ?? "";
  set(
    "mig_0022_provision_fix",
    provBody.includes("v_tenant_id") && !provBody.includes("VALUES (gen_random_uuid(), tenant_id,"),
    true,
  );

  const grantDef = await client.query(
    `SELECT pg_get_functiondef(p.oid) AS def
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi' AND p.proname = 'enforce_grant_administration'
      ORDER BY p.oid DESC LIMIT 1`,
  );
  const grantBody = grantDef.rows[0]?.def ?? "";
  set(
    "mig_0023_provisioned_by_fix",
    grantBody.includes("TG_OP = 'INSERT'") &&
      /IF CURRENT_USER = 'bomi_app' AND TG_OP = 'INSERT' THEN/.test(grantBody),
    true,
  );

  report.checks.apply_order = ["0019+019", "0020", "0021", "0022", "0023"];
  report.checks.idempotency =
    "apply-onboarding-activation-migration.mjs skips if outcomes table exists; " +
    "0020/0021 skip if target function exists";

  if (!report.checks.mig_0019_outcomes_table) {
    report.next_apply = "node scripts/database/apply-onboarding-activation-migration.mjs";
  } else if (!report.checks.mig_0020_provision_fn) {
    report.next_apply = "node scripts/database/apply-tenant-member-provision-migration.mjs";
  } else if (!report.checks.mig_0021_activation_grant_fn) {
    report.next_apply = "node scripts/database/apply-onboarding-activation-grants-migration.mjs";
  } else if (!report.checks.mig_0022_provision_fix) {
    report.next_apply = "pnpm db:apply-provision-0022";
  } else if (!report.checks.mig_0023_provisioned_by_fix) {
    report.next_apply = "pnpm db:apply-grant-update-0023";
  } else {
    report.next_apply = null;
    report.checks.impl_018_ddl_head = "COMPLETE";
  }

  console.log(JSON.stringify(report, null, 2));
  process.exit(report.ok ? 0 : 1);
} finally {
  await client.end();
}
