#!/usr/bin/env node
/** Apply 0095 CI-03 module activation authorization. MULTI_BUSINESS_0095_VERIFY_ONLY=1 for read-only check. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const verifyOnly = process.env.MULTI_BUSINESS_0095_VERIFY_ONLY === "1";
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();

if (!url || (!verifyOnly && !approved)) {
  console.error(JSON.stringify({ event: "multi_business_0095_refused" }));
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const sqlPath = path.join(
  root,
  "database/migrations/0095_ci_03_module_activation_authorization.sql",
);

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

async function functionDef(name) {
  const result = await client.query(
    `SELECT pg_get_functiondef(p.oid) AS def
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi' AND p.proname = $1
      ORDER BY p.oid DESC LIMIT 1`,
    [name],
  );
  return result.rows[0]?.def ?? "";
}

async function functionExists(signature) {
  const result = await client.query(
    `SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi' AND p.oid = to_regprocedure($1)`,
    [signature],
  );
  return result.rowCount > 0;
}

async function verify() {
  const requiredSignatures = [
    "bomi.permission_industry_module(text,text)",
    "bomi.module_active_for_grant_scope_in_tenant(uuid,text,text,uuid)",
    "bomi.module_active_for_grant_scope(text,text,uuid)",
    "bomi.permission_grant_eligible_at_scope_in_tenant(uuid,text,text,text,uuid)",
    "bomi.permission_grant_eligible_at_scope(text,text,text,uuid)",
    "bomi.actor_has_operational_grant_for_business(uuid)",
    "bomi.authorised_operating_contexts(uuid)",
    "bomi.current_actor_may_cross_module(text,text,text,text,uuid)",
    "bomi.current_actor_holds_grant_administration(text,uuid)",
    "bomi.current_actor_holds_fb_permission(text,text,uuid)",
    "bomi.reject_inactive_owner()",
    "bomi.record_organisation_change()",
  ];
  const functionsPresent = [];
  for (const signature of requiredSignatures) {
    if (!(await functionExists(signature))) functionsPresent.push(signature);
  }

  const crossModule = await functionDef("current_actor_may_cross_module");
  const crossModuleChecksBoth =
    (crossModule.match(/module_active_for_grant_scope/g) ?? []).length >= 2;

  const grantAdmin = await functionDef("current_actor_holds_grant_administration");
  const grantAdminChecksEligibility = grantAdmin.includes("permission_grant_eligible_at_scope");

  const inactiveOwner = await functionDef("reject_inactive_owner");
  const preservesUnchangedOwner = inactiveOwner.includes("IS NOT DISTINCT FROM");

  const auditTrigger = await functionDef("record_organisation_change");
  const auditPreviousStatus = auditTrigger.includes("previous_status");

  const policy = await client.query(
    `SELECT 1
       FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = 'audit_events'
        AND policyname = 'audit_events_activity_grant_admin_select'`,
  );
  const policyPresent = policy.rowCount > 0;

  const appExecute = await client.query(
    `SELECT has_function_privilege(
       'bomi_app',
       'bomi.record_organisation_change()',
       'EXECUTE'
     ) AS allowed`,
  );
  const auditTriggerNotAppExecutable = appExecute.rows[0]?.allowed === false;

  const ok =
    functionsPresent.length === 0 &&
    crossModuleChecksBoth &&
    grantAdminChecksEligibility &&
    preservesUnchangedOwner &&
    auditPreviousStatus &&
    policyPresent &&
    auditTriggerNotAppExecutable;

  return {
    ok,
    missing_functions: functionsPresent,
    cross_module_checks_both: crossModuleChecksBoth,
    grant_admin_eligibility: grantAdminChecksEligibility,
    inactive_owner_update_preserved: preservesUnchangedOwner,
    audit_previous_status: auditPreviousStatus,
    activity_history_policy: policyPresent,
    audit_trigger_not_app_executable: auditTriggerNotAppExecutable,
  };
}

try {
  const before = await verify();
  if (verifyOnly) {
    console.log(
      JSON.stringify({
        event: before.ok
          ? "multi_business_0095_verify_ok"
          : "multi_business_0095_verify_fail",
        ...before,
      }),
    );
    process.exit(before.ok ? 0 : 1);
  }
  if (before.ok) {
    console.log(
      JSON.stringify({ event: "multi_business_0095_already_applied", ...before }),
    );
    process.exit(0);
  }
  await client.query("BEGIN");
  try {
    await client.query(readFileSync(sqlPath, "utf8"));
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
  const after = await verify();
  if (!after.ok) {
    console.error(JSON.stringify({ event: "multi_business_0095_apply_failed", after }));
    process.exit(1);
  }
  console.log(JSON.stringify({ event: "multi_business_0095_applied", after }));
} finally {
  await client.end();
}
