#!/usr/bin/env node
/**
 * Apply / verify BOMI App Hub + BOMI Moments migrations 0099–0103 and associated
 * functions 010–014 and policies 040–043 on the hosted Supabase database.
 *
 * Read-only preflight: APP_HUB_PREFLIGHT_ONLY=1
 * Read-only verify:    APP_HUB_VERIFY_ONLY=1
 * Apply (single txn):  HOSTED_EXECUTION_APPROVED=1 APP_HUB_BACKUP_PATH=<verified backup>
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, poolerPgClientOptions } from "./load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const projectExpected = process.env.SUPABASE_PROJECT_REF?.trim() ?? "wadhuazwjgyvdcfceunu";
const url = process.env.DATABASE_ADMIN_URL?.trim();
const preflightOnly = process.env.APP_HUB_PREFLIGHT_ONLY === "1";
const verifyOnly = process.env.APP_HUB_VERIFY_ONLY === "1";
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";

if (!url) {
  console.error(JSON.stringify({ event: "app_hub_apply_refused", reason: "DATABASE_ADMIN_URL missing" }));
  process.exit(2);
}
const parsedUrl = new URL(url);
const projectFromUrl = parsedUrl.username.split(".")[1] ?? null;
if (projectFromUrl !== projectExpected) {
  console.error(
    JSON.stringify({
      event: "app_hub_apply_refused",
      reason: "project_ref_mismatch",
      projectFromUrl,
      projectExpected,
    }),
  );
  process.exit(2);
}
if (!preflightOnly && !verifyOnly && !approved) {
  console.error(
    JSON.stringify({ event: "app_hub_apply_refused", reason: "HOSTED_EXECUTION_APPROVED=1 required" }),
  );
  process.exit(2);
}

const files = [
  "database/migrations/0099_app_hub_foundation.sql",
  "database/functions/010_app_hub.sql",
  "database/policies/040_app_hub_rls.sql",
  "database/migrations/0100_app_placements.sql",
  "database/functions/011_app_placements.sql",
  "database/policies/041_app_placements_rls.sql",
  "database/migrations/0101_moments.sql",
  "database/functions/012_moments.sql",
  "database/policies/042_moments_rls.sql",
  "database/migrations/0102_moments_storefront_api.sql",
  "database/functions/013_moments_storefront.sql",
  "database/migrations/0103_moments_governance.sql",
  "database/functions/014_moments_governance.sql",
  "database/policies/043_moments_governance_rls.sql",
  "database/migrations/0104_moments_consent_session_fk_fix.sql",
];

const expectedTables = [
  "app_catalogue",
  "app_versions",
  "apps_permission_grants",
  "app_installations",
  "app_installation_config_versions",
  "app_installation_events",
  "app_channel_adapters",
  "app_channels",
  "app_channel_placement_capabilities",
  "app_placements",
  "app_placement_versions",
  "app_placement_events",
  "moments_permission_grants",
  "moments_event_categories",
  "moments_events",
  "moments_upload_grants",
  "moments_upload_sessions",
  "moments_media",
  "moments_media_derivatives",
  "moments_rate_limit_counters",
  "moments_share_grants",
  "moments_consent_records",
  "moments_removal_requests",
  "moments_download_events",
];

const maintenanceFunctions = [
  "moments_purge_media_candidate_ids",
  "moments_lock_media_for_purge",
  "moments_finalize_media_purge",
  "moments_purge_session_candidate_ids",
  "moments_lock_session_for_purge",
  "moments_finalize_session_purge",
  "moments_purge_expired_credentials",
];

const expectedPermissions = [
  "apps.catalogue.read",
  "apps.install",
  "apps.manage",
  "apps.configure",
  "apps.placements.manage",
  "apps.publish",
  "apps.uninstall",
  "moments.events.manage",
  "moments.media.moderate",
  "moments.gallery.manage",
  "moments.media.download",
];

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

const fileManifest = files.map((file) => {
  const full = path.join(root, file);
  const content = readFileSync(full);
  return {
    file,
    bytes: statSync(full).size,
    sha256: sha256(content),
  };
});

// Extract expected bomi.* function names from the 14 files.
const functionNames = new Set();
for (const file of files) {
  const sql = readFileSync(path.join(root, file), "utf8");
  const regex = /CREATE OR REPLACE FUNCTION bomi\.([a-z0-9_]+)\s*\(/gi;
  let match;
  while ((match = regex.exec(sql))) functionNames.add(match[1]);
}
const expectedFunctions = [...functionNames].filter((name) => !maintenanceFunctions.includes(name)).sort();

const client = new pg.Client(poolerPgClientOptions(url));
await client.connect();

async function tableState() {
  const result = await client.query(
    `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity,
            has_table_privilege('bomi_app', c.oid, 'DELETE') AS bomi_app_delete
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname = ANY($1::text[])
      ORDER BY c.relname`,
    [expectedTables],
  );
  return result.rows;
}

async function baselineCounts() {
  const result = await client.query(`SELECT
    (SELECT count(*)::int FROM tenants) AS tenants,
    (SELECT count(*)::int FROM businesses) AS businesses,
    (SELECT count(*)::int FROM user_accounts) AS user_accounts,
    (SELECT count(*)::int FROM tenant_memberships) AS tenant_memberships,
    (SELECT count(*)::int FROM legal_entities) AS legal_entities,
    (SELECT count(*)::int FROM permissions) AS permissions,
    (SELECT count(*)::int FROM audit_events) AS audit_events,
    (SELECT count(*)::int FROM commerce_storefronts) AS commerce_storefronts,
    (SELECT count(*)::int FROM commerce_storefront_credentials) AS commerce_storefront_credentials`);
  return result.rows[0];
}

async function state() {
  const host = await client.query(
    `SELECT current_database() AS db, current_user AS usr, current_setting('server_version') AS version`,
  );
  const tables = await tableState();
  const tableNames = tables.map((row) => row.relname);
  const missingTables = expectedTables.filter((name) => !tableNames.includes(name));
  const presentTables = expectedTables.filter((name) => tableNames.includes(name));

  const functions = await client.query(
    `SELECT p.proname, pg_get_userbyid(p.proowner) AS owner, p.prosecdef,
            has_function_privilege('bomi_app', p.oid, 'EXECUTE') AS app_exec,
            has_function_privilege('bomi_login', p.oid, 'EXECUTE') AS login_exec,
            EXISTS (
              SELECT 1
                FROM pg_catalog.aclexplode(
                  COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))
                ) AS acl
               WHERE acl.grantee = 0 AND acl.privilege_type = 'EXECUTE'
            ) AS public_exec,
            has_function_privilege('bomi_media_maintenance', p.oid, 'EXECUTE') AS maintenance_exec
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'bomi' AND p.proname = ANY($1::text[])
      ORDER BY p.proname`,
    [[...expectedFunctions, ...maintenanceFunctions]],
  );
  const functionMap = new Map(functions.rows.map((row) => [row.proname, row]));
  const missingFunctions = [...expectedFunctions, ...maintenanceFunctions].filter(
    (name) => !functionMap.has(name),
  );
  const functionProblems = [];
  for (const name of expectedFunctions) {
    const row = functionMap.get(name);
    if (!row) continue;
    if (row.owner !== "postgres") functionProblems.push(`${name}:owner=${row.owner}`);
    if (row.public_exec !== false) functionProblems.push(`${name}:public_exec`);
    if (row.app_exec !== true) functionProblems.push(`${name}:app_exec_false`);
    if (row.login_exec !== false) functionProblems.push(`${name}:login_exec`);
  }
  for (const name of maintenanceFunctions) {
    const row = functionMap.get(name);
    if (!row) continue;
    if (row.owner !== "bomi_media_maintenance_owner") functionProblems.push(`${name}:owner=${row.owner}`);
    if (row.public_exec !== false) functionProblems.push(`${name}:public_exec`);
    if (row.app_exec !== false) functionProblems.push(`${name}:app_exec`);
    if (row.login_exec !== false) functionProblems.push(`${name}:login_exec`);
    if (row.maintenance_exec !== true) functionProblems.push(`${name}:maintenance_exec_false`);
  }

  const roles = await client.query(
    `SELECT rolname, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolinherit, rolbypassrls
       FROM pg_roles
      WHERE rolname IN ('bomi_media_maintenance','bomi_media_maintenance_owner','bomi_app','bomi_login')
      ORDER BY rolname`,
  );
  const memberships = await client.query(`SELECT
    pg_has_role('bomi_app', 'bomi_media_maintenance', 'MEMBER') AS app_maintenance,
    pg_has_role('bomi_login', 'bomi_media_maintenance', 'MEMBER') AS login_maintenance,
    pg_has_role('bomi_app', 'bomi_media_maintenance_owner', 'MEMBER') AS app_owner,
    pg_has_role('bomi_login', 'bomi_media_maintenance_owner', 'MEMBER') AS login_owner,
    pg_has_role('bomi_media_maintenance', 'bomi_media_maintenance_owner', 'MEMBER') AS maintenance_owner,
    has_schema_privilege('bomi_media_maintenance_owner', 'bomi', 'CREATE') AS owner_bomi_create,
    has_schema_privilege('bomi_media_maintenance_owner', 'bomi', 'USAGE') AS owner_bomi_usage`);

  const permissions = await client.query(
    `SELECT code FROM permissions WHERE code = ANY($1::text[]) ORDER BY code`,
    [expectedPermissions],
  );
  const appCatalogue = presentTables.includes("app_catalogue")
    ? (
        await client.query(
          `SELECT a.app_key, a.lifecycle_status, a.availability_status,
                  v.version, v.lifecycle_status AS version_status, v.contract_version,
                  v.supported_placement_types, v.required_permissions
             FROM app_catalogue a
             JOIN app_versions v ON v.app_id = a.id
            WHERE a.app_key = 'bomi.moments' AND v.version = '1.0.0'`,
        )
      ).rows[0] ?? null
    : null;
  const adapters = presentTables.includes("app_channel_adapters")
    ? (await client.query(`SELECT code, lifecycle_status FROM app_channel_adapters ORDER BY code`)).rows
    : [];
  const rlsProblems = tables
    .filter((row) => row.relrowsecurity !== true || row.relforcerowsecurity !== true)
    .map((row) => `${row.relname}:rls=${row.relrowsecurity}/force=${row.relforcerowsecurity}`);
  const deleteGrants = tables.filter((row) => row.bomi_app_delete === true).map((row) => row.relname);
  const policies = await client.query(
    `SELECT count(*)::int AS count FROM pg_policies WHERE schemaname='public' AND tablename = ANY($1::text[])`,
    [expectedTables],
  );
  const authEvents = await client.query(
    `SELECT count(*)::int AS count FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='bomi' AND p.proname='current_actor_holds_moments_permission'`,
  );

  const complete =
    missingTables.length === 0 &&
    missingFunctions.length === 0 &&
    functionProblems.length === 0 &&
    rlsProblems.length === 0 &&
    deleteGrants.length === 0 &&
    permissions.rows.length === expectedPermissions.length &&
    appCatalogue?.app_key === "bomi.moments" &&
    appCatalogue?.version_status === "published" &&
    appCatalogue?.contract_version === "v1" &&
    Array.isArray(appCatalogue?.supported_placement_types) &&
    appCatalogue.supported_placement_types.includes("page_section") &&
    appCatalogue.supported_placement_types.includes("embedded_component") &&
    Array.isArray(appCatalogue?.required_permissions) &&
    expectedPermissions.filter((code) => code.startsWith("moments.")).every((code) => appCatalogue.required_permissions.includes(code)) &&
    adapters.some((row) => row.code === "dsams_nextjs" && row.lifecycle_status === "active") &&
    authEvents.rows[0]?.count === 1 &&
    memberships.rows[0]?.app_maintenance === false &&
    memberships.rows[0]?.login_maintenance === false &&
    memberships.rows[0]?.app_owner === false &&
    memberships.rows[0]?.login_owner === false &&
    memberships.rows[0]?.maintenance_owner === false &&
    memberships.rows[0]?.owner_bomi_create === false &&
    memberships.rows[0]?.owner_bomi_usage === true &&
    roles.rows.find((r) => r.rolname === "bomi_media_maintenance_owner")?.rolbypassrls === true &&
    roles.rows.find((r) => r.rolname === "bomi_media_maintenance_owner")?.rolcanlogin === false &&
    roles.rows.find((r) => r.rolname === "bomi_media_maintenance")?.rolbypassrls === false &&
    roles.rows.find((r) => r.rolname === "bomi_media_maintenance")?.rolcanlogin === false &&
    policies.rows[0]?.count > 20;

  return {
    host: host.rows[0],
    tables: { expected: expectedTables.length, present: presentTables.length, missing: missingTables },
    functions: {
      expected: expectedFunctions.length,
      maintenance: maintenanceFunctions.length,
      missing: missingFunctions,
      problems: functionProblems,
    },
    rls: { force_problems: rlsProblems, delete_grants_to_bomi_app: deleteGrants, policy_count: policies.rows[0]?.count ?? 0 },
    roles: roles.rows,
    memberships: memberships.rows[0],
    permissions: permissions.rows.map((row) => row.code),
    appCatalogue,
    adapters,
    complete,
  };
}

async function prerequisiteState() {
  const result = await client.query(`SELECT
    to_regclass('public.tenants') IS NOT NULL AS tenants,
    to_regclass('public.businesses') IS NOT NULL AS businesses,
    to_regclass('public.user_accounts') IS NOT NULL AS user_accounts,
    to_regclass('public.tenant_memberships') IS NOT NULL AS tenant_memberships,
    to_regclass('public.legal_entities') IS NOT NULL AS legal_entities,
    to_regclass('public.permissions') IS NOT NULL AS permissions,
    to_regclass('public.audit_events') IS NOT NULL AS audit_events,
    to_regclass('public.commerce_storefronts') IS NOT NULL AS commerce_storefronts,
    to_regclass('public.commerce_storefront_credentials') IS NOT NULL AS commerce_storefront_credentials,
    to_regprocedure('bomi.transition_business_lifecycle_status(uuid,text,text)') IS NOT NULL AS bl03_business_lifecycle_fn,
    to_regprocedure('bomi.storefront_hierarchy_active(uuid)') IS NOT NULL AS bl03_storefront_gate_fn,
    to_regprocedure('bomi.storefront_media_quarantine_candidates(integer)') IS NOT NULL AS sc_int_pre_01_fn,
    (SELECT count(*)::int FROM permissions) AS permission_count,
    (SELECT count(*)::int FROM audit_events) AS audit_event_count`);
  return result.rows[0];
}

async function runVerify() {
  const current = await state();
  const base = await baselineCounts();
  return { ...current, baseline: base };
}

try {
  const prereq = await prerequisiteState();
  const preState = await state();
  const beforeCounts = await baselineCounts();
  const preflight = {
    event: "app_hub_wp05_preflight",
    ts: new Date().toISOString(),
    project_ref: projectFromUrl,
    files: fileManifest,
    prerequisites: prereq,
    before: { ...preState, counts: beforeCounts },
  };

  const prereqOk =
    prereq.tenants === true &&
    prereq.businesses === true &&
    prereq.user_accounts === true &&
    prereq.tenant_memberships === true &&
    prereq.legal_entities === true &&
    prereq.permissions === true &&
    prereq.audit_events === true &&
    prereq.commerce_storefronts === true &&
    prereq.commerce_storefront_credentials === true &&
    prereq.bl03_business_lifecycle_fn === true &&
    prereq.bl03_storefront_gate_fn === true &&
    prereq.sc_int_pre_01_fn === true;

  if (!prereqOk) {
    console.error(JSON.stringify({ ...preflight, error: "prerequisites_failed" }, null, 2));
    process.exit(1);
  }

  if (preflightOnly) {
    console.log(JSON.stringify(preflight, null, 2));
    process.exit(0);
  }

  if (verifyOnly) {
    const verified = await runVerify();
    const ok = verified.complete;
    console.log(JSON.stringify({ event: ok ? "app_hub_wp05_verify_ok" : "app_hub_wp05_verify_fail", ts: new Date().toISOString(), ...verified }, null, 2));
    process.exit(ok ? 0 : 1);
  }

  const backupPath = process.env.APP_HUB_BACKUP_PATH?.trim() ?? "";
  if (!backupPath || !existsSync(backupPath)) {
    console.error(JSON.stringify({ event: "app_hub_apply_refused", reason: "verified APP_HUB_BACKUP_PATH required" }));
    process.exit(2);
  }
  const backupStat = statSync(backupPath);
  const backupSha = sha256(readFileSync(backupPath));

  if (preState.complete) {
    console.log(JSON.stringify({ event: "app_hub_apply_skip", reason: "already_complete", ts: new Date().toISOString(), ...preState }, null, 2));
    process.exit(0);
  }
  const preexistingFunctionNames = new Set([
    "actor_has_operational_grant_for_business",
    "authorised_operating_contexts",
  ]);
  const existingNewFunctions = [...expectedFunctions, ...maintenanceFunctions].filter(
    (name) => !preexistingFunctionNames.has(name) && !preState.functions.missing.includes(name),
  );
  if (preState.tables.present > 0 || existingNewFunctions.length > 0) {
    console.error(
      JSON.stringify(
        {
          event: "app_hub_apply_refused",
          reason: "partial_or_existing_app_hub_state",
          present_tables: preState.tables,
          existing_new_functions: existingNewFunctions,
        },
        null,
        2,
      ),
    );
    process.exit(1);
  }

  await client.query("BEGIN");
  let applyError = null;
  try {
    for (const file of files) {
      const sql = readFileSync(path.join(root, file), "utf8");
      const entry = fileManifest.find((item) => item.file === file);
      process.stderr.write(`apply ${path.basename(file)} sha256_${entry.sha256.slice(0, 12)}...\n`);
      await client.query(sql);
    }
    const inTxn = await runVerify();
    if (!inTxn.complete) {
      const error = new Error("in-transaction verification failed");
      error.verify = inTxn;
      throw error;
    }
    await client.query("COMMIT");
    applyError = null;
  } catch (error) {
    applyError = error;
    await client.query("ROLLBACK").catch(() => undefined);
  }

  if (applyError) {
    console.error(
      JSON.stringify(
        {
          event: "app_hub_wp05_apply_failed",
          ok: false,
          transaction: "rolled_back",
          error: applyError instanceof Error ? applyError.message : String(applyError),
          verify: applyError?.verify ?? null,
        },
        null,
        2,
      ),
    );
    process.exit(1);
  }

  const post = await runVerify();
  const evidence = {
    event: "app_hub_wp05_migrations_applied",
    ok: post.complete,
    ts: new Date().toISOString(),
    project_ref: projectFromUrl,
    database_version: post.host.version,
    backup: { path: backupPath, bytes: backupStat.size, sha256: backupSha },
    files: fileManifest,
    before_counts: beforeCounts,
    after_counts: post.baseline,
    pre_state: { tables: preState.tables, permissions: preState.permissions, complete: preState.complete },
    post_state: {
      tables: post.tables,
      functions: post.functions,
      rls: post.rls,
      roles: post.roles,
      memberships: post.memberships,
      permissions: post.permissions,
      appCatalogue: post.appCatalogue,
      adapters: post.adapters,
      complete: post.complete,
    },
  };
  const evidenceDir = path.join(root, ".local");
  mkdirSync(evidenceDir, { recursive: true });
  const evidenceFile = path.join(evidenceDir, `app-hub-wp05-hosted-apply-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  writeFileSync(evidenceFile, JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify({ ...evidence, evidence_file: evidenceFile }, null, 2));
  process.exit(post.complete ? 0 : 1);
} catch (error) {
  console.error(
    JSON.stringify({
      event: "app_hub_wp05_apply_error",
      ok: false,
      project_ref: projectFromUrl,
      error: error instanceof Error ? error.message : String(error),
      code: error?.code ?? null,
      verify: error?.verify ?? null,
    }),
  );
  process.exit(1);
} finally {
  await client.end().catch(() => undefined);
}
