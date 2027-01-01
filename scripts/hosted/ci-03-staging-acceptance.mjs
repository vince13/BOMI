#!/usr/bin/env node
/**
 * CI-03 Hosted Staging Acceptance Suite.
 *
 * Exercises the live Render staging API, live Vercel staging PWA, and read-only
 * DB verification on hosted staging (wadhuazwjgyvdcfceunu).
 *
 * Uses the disposable staging tenant (`IMPL-018 Pilot Activation Tenant (disposable)`)
 * for CI-03 write lifecycle probes and restores it to its original active set
 * (`food_and_beverage:active`, `hospitality:withdrawn`, test grant explicitly revoked).
 *
 * Performs strictly read-only / non-mutating assertions on D Sams Oven & Table and
 * Acme Building And Construction Nig Ltd and verifies zero mutation via before/after snapshots.
 *
 * Evidence → .local/ci-03-staging-acceptance.json (gitignored, no secrets).
 */
import { createHmac } from "node:crypto";
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "../database/load-env-local.mjs";

loadEnvLocal();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const api = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/+$/, "");
const pwa = (process.env.BOMI_PWA_URL ?? "https://bomi-murex.vercel.app").replace(/\/+$/, "");
const expectedSha = process.env.CI03_EXPECTED_SHA ?? "49b9466a2bbe8317bdffa5ba7f0ded9724609e47";

// Disposable staging tenant: IMPL-018 Pilot Activation Tenant (disposable)
const PILOT_TENANT = "a0190180-0000-4000-8000-000000000001";
const PILOT_ADMIN_USER = "a0190180-0000-4000-8000-000000000002";
const PILOT_ADMIN_SUB = "a0190180-0000-4000-8000-000000000003";
const PILOT_OPERATOR_USER = "a0190180-0000-4000-8000-000000000006";
const PILOT_OPERATOR_SUB = "a0190180-0000-4000-8000-000000000007";
const PILOT_BIZ = "25aec17c-314a-4fbc-af08-ac812461a21b";
const PILOT_LEGAL = "2ec7ed74-32ba-4c27-9906-d98942aa6830";
const PILOT_BRANCH = "9008c1db-c4b8-4caf-b305-e9afd559ae01";
const PILOT_LOCATION = "ca4854eb-53f0-42a8-a6c0-1db20fa96db6";

// Cross-tenant staging actor: Hosted Assurance Tenant B
const TENANT_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const TENANT_B_SUB = "dddddddd-dddd-4ddd-8ddd-dddddddd0004";

// D Sams / Acme tenant (strictly READ-ONLY / negative assertions — ZERO mutations!)
const DSAMS_TENANT = "b98b020f-3696-4309-bf8d-30870d0890fa";
const BIZ_DSAMS = "4f7342ef-3379-48dc-94df-ec7c6329c752";
const BIZ_ACME = "283da677-d491-4140-895e-de6eee730f46";
const DSAMS_ONLY_ADMIN_SUB = "8f5008a2-8fb6-4187-97eb-4c4fb06eecce"; // access.manage_grants@D Sams ONLY
const MULTI_BIZ_ADMIN_SUB = "75cb560e-b03e-42bc-8bbe-4f7974eb516a"; // 652180de-... (D Sams + Acme)
const DSAMS_SUBJECT_USER = "e48e002e-fa0d-4111-a27d-98fce7a89d6f";

const evidencePath = path.join(root, ".local/ci-03-staging-acceptance.json");

const checks = [];
function record(id, ok, detail = {}) {
  checks.push({ id, ok: Boolean(ok), detail });
  const tag = ok ? "PASS" : "FAIL";
  console.log(`[${tag}] ${id}`, Object.keys(detail).length ? JSON.stringify(detail) : "");
}

function mint(sub) {
  const secret = process.env.SUPABASE_JWT_SECRET?.trim();
  const issuer =
    process.env.SUPABASE_JWT_ISSUER?.trim() ?? "https://wadhuazwjgyvdcfceunu.supabase.co/auth/v1";
  const audience = process.env.SUPABASE_JWT_AUDIENCE?.trim() ?? "authenticated";
  if (!secret) throw new Error("SUPABASE_JWT_SECRET required");
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub, iss: issuer, aud: audience, exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).toString("base64url");
  const sig = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

async function apiCall(method, token, tenantId, operatingBusinessId, pathname, body) {
  const headers = {
    authorization: `Bearer ${token}`,
    "x-tenant-id": tenantId,
    accept: "application/json",
    ...(operatingBusinessId ? { "x-operating-business-id": operatingBusinessId } : {}),
    ...(body ? { "content-type": "application/json" } : {}),
  };
  const res = await fetch(`${api}${pathname}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(90_000),
  });
  const text = await res.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = { parseError: true, sample: text.slice(0, 200) };
  }
  return { status: res.status, body: parsed };
}

async function snapshotDsamsAcme(db) {
  const acts = await db.query(
    `SELECT id, module_code, scope_type, scope_id, status
       FROM industry_module_activations
      WHERE tenant_id = $1
      ORDER BY id`,
    [DSAMS_TENANT],
  );
  const grants = await db.query(
    `SELECT 'fb' AS tbl, status, count(*)::int AS n FROM fb_permission_grants WHERE tenant_id = $1 GROUP BY 1,2
     UNION ALL
     SELECT 'hosp', status, count(*)::int FROM hospitality_permission_grants WHERE tenant_id = $1 GROUP BY 1,2
     UNION ALL
     SELECT 'const', status, count(*)::int FROM construction_permission_grants WHERE tenant_id = $1 GROUP BY 1,2
     UNION ALL
     SELECT 'access', status, count(*)::int FROM access_permission_grants WHERE tenant_id = $1 GROUP BY 1,2
     ORDER BY 1,2`,
    [DSAMS_TENANT],
  );
  return { activations: acts.rows, grantSummary: grants.rows };
}

const db = new pg.Client({
  connectionString: process.env.DATABASE_ADMIN_URL,
  ssl: pgSslOption(),
});
await db.connect();

const summary = {
  executedAt: new Date().toISOString(),
  expectedSha,
  api,
  pwa,
  checks,
};

try {
  // ---------------------------------------------------------------------------
  // 1. Deployment & Health verification
  // ---------------------------------------------------------------------------
  const githubMainSha = execSync("git ls-remote origin refs/heads/main", { encoding: "utf8" })
    .trim()
    .split(/\s+/)[0];
  record("deploy.github_main_sha", githubMainSha === expectedSha, { githubMainSha });

  const apiHealth = await fetch(`${api}/health`, { signal: AbortSignal.timeout(30_000) });
  const apiHealthBody = await apiHealth.json();
  record("deploy.render_health", apiHealth.status === 200 && apiHealthBody.status === "ok", {
    status: apiHealth.status,
    body: apiHealthBody,
  });

  const grantProbe = await fetch(`${api}/health/grant-routing`, { signal: AbortSignal.timeout(30_000) });
  const grantProbeBody = await grantProbe.json();
  record(
    "deploy.render_build_commit",
    grantProbe.status === 200 && grantProbeBody.buildCommit === expectedSha,
    { status: grantProbe.status, buildCommit: grantProbeBody.buildCommit },
  );

  const webHealth = await fetch(`${pwa}/api/health`, { signal: AbortSignal.timeout(30_000) });
  const webHealthBody = await webHealth.json();
  record("deploy.vercel_api_health", webHealth.status === 200 && webHealthBody.status === "ok", {
    status: webHealth.status,
    xVercelId: webHealth.headers.get("x-vercel-id"),
    body: webHealthBody,
  });

  const webLogin = await fetch(`${pwa}/login`, { redirect: "manual", signal: AbortSignal.timeout(30_000) });
  record("deploy.vercel_login_200", webLogin.status === 200, {
    status: webLogin.status,
    xVercelId: webLogin.headers.get("x-vercel-id"),
  });

  const webAccessRedirect = await fetch(`${pwa}/management/access`, {
    redirect: "manual",
    signal: AbortSignal.timeout(30_000),
  });
  record(
    "deploy.vercel_management_access_auth_redirect",
    [302, 307, 308].includes(webAccessRedirect.status) &&
      String(webAccessRedirect.headers.get("location") ?? "").includes("/login"),
    { status: webAccessRedirect.status, location: webAccessRedirect.headers.get("location") },
  );

  // Snapshot D Sams & Acme BEFORE any test activity
  const dsamsAcmeBefore = await snapshotDsamsAcme(db);

  // ---------------------------------------------------------------------------
  // 2. CI-03 Lifecycle on disposable Pilot Hosted business
  // ---------------------------------------------------------------------------
  const pilotAdminToken = mint(PILOT_ADMIN_SUB);
  const pilotOpToken = mint(PILOT_OPERATOR_SUB);
  const tenantBToken = mint(TENANT_B_SUB);

  // Check if hospitality already exists on Pilot Hosted (from any prior run)
  const existingActs = await apiCall(
    "GET",
    pilotAdminToken,
    PILOT_TENANT,
    PILOT_BIZ,
    "/api/v1/organisation/module-activations",
  );
  record("ci03.list_activations_200", existingActs.status === 200 && Array.isArray(existingActs.body), {
    status: existingActs.status,
    count: Array.isArray(existingActs.body) ? existingActs.body.length : null,
  });

  let hospRow = Array.isArray(existingActs.body)
    ? existingActs.body.find(
        (r) =>
          r.module_code === "hospitality" && r.scope_type === "business" && r.scope_id === PILOT_BIZ,
      )
    : null;

  let hospActivationId;
  if (!hospRow) {
    const registered = await apiCall(
      "POST",
      pilotAdminToken,
      PILOT_TENANT,
      PILOT_BIZ,
      "/api/v1/organisation/module-activations",
      { moduleCode: "hospitality", scopeType: "business", scopeId: PILOT_BIZ },
    );
    record(
      "ci03.register_hospitality_201",
      registered.status === 201 &&
        registered.body?.status === "active" &&
        registered.body?.alreadyApplied === false &&
        registered.body?.actorUserAccountId === PILOT_ADMIN_USER,
      { status: registered.status, body: registered.body },
    );
    hospActivationId = registered.body?.id;
  } else if (hospRow.status === "withdrawn") {
    const reactivatedInit = await apiCall(
      "PATCH",
      pilotAdminToken,
      PILOT_TENANT,
      PILOT_BIZ,
      `/api/v1/organisation/module-activations/${hospRow.id}`,
      { status: "active" },
    );
    record(
      "ci03.register_hospitality_201",
      reactivatedInit.status === 200 && reactivatedInit.body?.status === "active",
      { note: "existing withdrawn row reactivated", status: reactivatedInit.status, body: reactivatedInit.body },
    );
    hospActivationId = hospRow.id;
  } else {
    hospActivationId = hospRow.id;
    record("ci03.register_hospitality_201", true, { note: "already active", id: hospActivationId });
  }

  // Idempotent repeat register
  const registerRepeat = await apiCall(
    "POST",
    pilotAdminToken,
    PILOT_TENANT,
    PILOT_BIZ,
    "/api/v1/organisation/module-activations",
    { moduleCode: "hospitality", scopeType: "business", scopeId: PILOT_BIZ },
  );
  record(
    "ci03.register_idempotent_201",
    registerRepeat.status === 201 &&
      registerRepeat.body?.id === hospActivationId &&
      registerRepeat.body?.alreadyApplied === true,
    { status: registerRepeat.status, body: registerRepeat.body },
  );

  // Grant hospitality.manage_rooms to Pilot Operator (non-self) while hospitality is active
  const grantHosp = await apiCall(
    "POST",
    pilotAdminToken,
    PILOT_TENANT,
    PILOT_BIZ,
    "/api/v1/organisation/permission-grants",
    {
      actorUserAccountId: PILOT_OPERATOR_USER,
      scopeType: "business",
      scopeId: PILOT_BIZ,
      permissionCodes: ["hospitality.manage_rooms"],
    },
  );
  record(
    "ci03.grant_hospitality_while_active_201",
    grantHosp.status === 201,
    { status: grantHosp.status, body: grantHosp.body },
  );

  // Resolve exact grant row ID via GET /api/v1/organisation/module-permission-grants
  const modGrantsBefore = await apiCall(
    "GET",
    pilotAdminToken,
    PILOT_TENANT,
    PILOT_BIZ,
    "/api/v1/organisation/module-permission-grants",
  );
  const hospGrant = Array.isArray(modGrantsBefore.body)
    ? modGrantsBefore.body.find(
        (g) =>
          g.actor_user_account_id === PILOT_OPERATOR_USER &&
          g.permission_code === "hospitality.manage_rooms" &&
          g.scope_id === PILOT_BIZ &&
          g.status === "active",
      )
    : null;
  record("ci03.grant_visible_in_module_permission_grants", Boolean(hospGrant?.id), {
    grantId: hospGrant?.id ?? null,
  });

  // Verify operator effective-permissions includes hospitality.manage_rooms BEFORE withdrawal
  const effBefore = await apiCall(
    "GET",
    pilotOpToken,
    PILOT_TENANT,
    PILOT_BIZ,
    "/api/v1/operational/effective-permissions",
  );
  const effBeforeCodes = Array.isArray(effBefore.body) ? effBefore.body.map((r) => r.code) : [];
  record(
    "ci03.effective_permissions_before_withdraw_includes_hosp",
    effBefore.status === 200 && effBeforeCodes.includes("hospitality.manage_rooms"),
    { status: effBefore.status, hasHosp: effBeforeCodes.includes("hospitality.manage_rooms") },
  );

  // Verify operational action succeeds BEFORE withdrawal (disposable tenant)
  const roomCatBefore = await apiCall(
    "POST",
    pilotOpToken,
    PILOT_TENANT,
    PILOT_BIZ,
    "/api/v1/hospitality/room-categories",
    {
      name: `CI-03 Staging Probe ${Date.now()}`,
      scopeType: "business",
      scopeId: PILOT_BIZ,
    },
  );
  record(
    "ci03.operational_action_before_withdraw_201",
    roomCatBefore.status === 201,
    { status: roomCatBefore.status, body: roomCatBefore.body },
  );

  // ---------------------------------------------------------------------------
  // 3. Exact-scope Impact Preview (business, legal_entity, branch, location)
  // ---------------------------------------------------------------------------
  const previewBiz = await apiCall(
    "GET",
    pilotAdminToken,
    PILOT_TENANT,
    PILOT_BIZ,
    `/api/v1/organisation/module-activations/impact-preview?scopeType=business&scopeId=${PILOT_BIZ}&withdrawModuleCode=hospitality`,
  );
  const indCount = previewBiz.body?.ineligibleActiveGrants?.industryModulePermissionGrants?.count ?? 0;
  record(
    "ci03.impact_preview_business_accurate",
    previewBiz.status === 200 &&
      previewBiz.body?.currentActiveModules?.includes("hospitality") &&
      !previewBiz.body?.proposedActiveModules?.includes("hospitality") &&
      indCount >= 1,
    {
      status: previewBiz.status,
      current: previewBiz.body?.currentActiveModules,
      proposed: previewBiz.body?.proposedActiveModules,
      industryCount: indCount,
    },
  );

  const previewBranchInherited = await apiCall(
    "GET",
    pilotAdminToken,
    PILOT_TENANT,
    PILOT_BIZ,
    `/api/v1/organisation/module-activations/impact-preview?scopeType=branch&scopeId=${PILOT_BRANCH}&withdrawModuleCode=hospitality`,
  );
  record(
    "ci03.impact_preview_branch_inherited_400_module_not_active",
    previewBranchInherited.status === 400 &&
      previewBranchInherited.body?.code === "module_not_active",
    { status: previewBranchInherited.status, body: previewBranchInherited.body },
  );

  const previewLocationInherited = await apiCall(
    "GET",
    pilotAdminToken,
    PILOT_TENANT,
    PILOT_BIZ,
    `/api/v1/organisation/module-activations/impact-preview?scopeType=location&scopeId=${PILOT_LOCATION}&withdrawModuleCode=hospitality`,
  );
  record(
    "ci03.impact_preview_location_inherited_400_module_not_active",
    previewLocationInherited.status === 400 &&
      previewLocationInherited.body?.code === "module_not_active",
    { status: previewLocationInherited.status, body: previewLocationInherited.body },
  );

  const previewLegalMissing = await apiCall(
    "GET",
    pilotAdminToken,
    PILOT_TENANT,
    null,
    `/api/v1/organisation/module-activations/impact-preview?scopeType=legal_entity&scopeId=${PILOT_LEGAL}&withdrawModuleCode=hospitality`,
  );
  record(
    "ci03.impact_preview_legal_entity_400_module_not_active",
    previewLegalMissing.status === 400 && previewLegalMissing.body?.code === "module_not_active",
    { status: previewLegalMissing.status, body: previewLegalMissing.body },
  );

  // ---------------------------------------------------------------------------
  // 4. Withdraw, Idempotency, Duplicate Registration Conflict & Malformed ID
  // ---------------------------------------------------------------------------
  const withdrawn = await apiCall(
    "PATCH",
    pilotAdminToken,
    PILOT_TENANT,
    PILOT_BIZ,
    `/api/v1/organisation/module-activations/${hospActivationId}`,
    { status: "withdrawn" },
  );
  record(
    "ci03.withdraw_200",
    withdrawn.status === 200 &&
      withdrawn.body?.status === "withdrawn" &&
      withdrawn.body?.previousStatus === "active" &&
      withdrawn.body?.alreadyApplied === false &&
      withdrawn.body?.actorUserAccountId === PILOT_ADMIN_USER,
    { status: withdrawn.status, body: withdrawn.body },
  );

  const withdrawRepeat = await apiCall(
    "PATCH",
    pilotAdminToken,
    PILOT_TENANT,
    PILOT_BIZ,
    `/api/v1/organisation/module-activations/${hospActivationId}`,
    { status: "withdrawn" },
  );
  record(
    "ci03.withdraw_idempotent_200",
    withdrawRepeat.status === 200 &&
      withdrawRepeat.body?.status === "withdrawn" &&
      withdrawRepeat.body?.alreadyApplied === true &&
      withdrawRepeat.body?.previousStatus === null,
    { status: withdrawRepeat.status, body: withdrawRepeat.body },
  );

  const dupPostWithdrawn = await apiCall(
    "POST",
    pilotAdminToken,
    PILOT_TENANT,
    PILOT_BIZ,
    "/api/v1/organisation/module-activations",
    { moduleCode: "hospitality", scopeType: "business", scopeId: PILOT_BIZ },
  );
  record(
    "ci03.duplicate_post_when_withdrawn_409",
    dupPostWithdrawn.status === 409 &&
      dupPostWithdrawn.body?.code === "module_activation_withdrawn_exists",
    { status: dupPostWithdrawn.status, body: dupPostWithdrawn.body },
  );

  const malformedPatch = await apiCall(
    "PATCH",
    pilotAdminToken,
    PILOT_TENANT,
    PILOT_BIZ,
    "/api/v1/organisation/module-activations/not-a-uuid",
    { status: "withdrawn" },
  );
  record("ci03.malformed_activation_id_400", malformedPatch.status === 400, {
    status: malformedPatch.status,
    body: malformedPatch.body,
  });

  // ---------------------------------------------------------------------------
  // 5. P-1 Verification: Grants Preserved, Operational Actions & New Grants Denied
  // ---------------------------------------------------------------------------
  const dbGrantAfterWithdraw = await db.query(
    `SELECT id, status FROM hospitality_permission_grants WHERE id = $1::uuid`,
    [hospGrant.id],
  );
  record(
    "ci03.p1_grant_row_preserved_active_in_db",
    dbGrantAfterWithdraw.rows[0]?.status === "active",
    { row: dbGrantAfterWithdraw.rows[0] ?? null },
  );

  const effAfterWithdraw = await apiCall(
    "GET",
    pilotOpToken,
    PILOT_TENANT,
    PILOT_BIZ,
    "/api/v1/operational/effective-permissions",
  );
  const effAfterCodes = Array.isArray(effAfterWithdraw.body)
    ? effAfterWithdraw.body.map((r) => r.code)
    : [];
  record(
    "ci03.p1_effective_permissions_omits_withdrawn_hosp",
    effAfterWithdraw.status === 200 &&
      !effAfterCodes.includes("hospitality.manage_rooms") &&
      effAfterCodes.includes("food_and_beverage.read"),
    {
      status: effAfterWithdraw.status,
      hasHosp: effAfterCodes.includes("hospitality.manage_rooms"),
      hasFb: effAfterCodes.includes("food_and_beverage.read"),
    },
  );

  const roomCatDenied = await apiCall(
    "POST",
    pilotOpToken,
    PILOT_TENANT,
    PILOT_BIZ,
    "/api/v1/hospitality/room-categories",
    {
      name: `CI-03 Should Be Denied ${Date.now()}`,
      scopeType: "business",
      scopeId: PILOT_BIZ,
    },
  );
  record("ci03.p1_operational_action_denied_403", roomCatDenied.status === 403, {
    status: roomCatDenied.status,
    body: roomCatDenied.body,
  });

  const newGrantDenied = await apiCall(
    "POST",
    pilotAdminToken,
    PILOT_TENANT,
    PILOT_BIZ,
    "/api/v1/organisation/permission-grants",
    {
      actorUserAccountId: PILOT_OPERATOR_USER,
      scopeType: "business",
      scopeId: PILOT_BIZ,
      permissionCodes: ["hospitality.read"],
    },
  );
  record(
    "ci03.p1_new_grant_denied_400_permission_not_eligible",
    newGrantDenied.status === 400 && newGrantDenied.body?.code === "permission_not_eligible",
    { status: newGrantDenied.status, body: newGrantDenied.body },
  );

  const templateDenied = await apiCall(
    "POST",
    pilotAdminToken,
    PILOT_TENANT,
    PILOT_BIZ,
    "/api/v1/organisation/role-templates/business_hospitality_read/apply",
    {
      actorUserAccountId: PILOT_OPERATOR_USER,
      scopeType: "business",
      scopeId: PILOT_BIZ,
    },
  );
  record(
    "ci03.p1_role_template_denied_400_permission_not_eligible",
    templateDenied.status === 400 && templateDenied.body?.code === "permission_not_eligible",
    { status: templateDenied.status, body: templateDenied.body },
  );

  // ---------------------------------------------------------------------------
  // 6. Audit History & Actor Attribution
  // ---------------------------------------------------------------------------
  const history = await apiCall(
    "GET",
    pilotAdminToken,
    PILOT_TENANT,
    PILOT_BIZ,
    "/api/v1/organisation/module-activations/history",
  );
  const withdrawAudit = Array.isArray(history.body)
    ? history.body.find(
        (e) =>
          e.object_id === hospActivationId &&
          e.actor_user_account_id === PILOT_ADMIN_USER &&
          e.payload?.status === "withdrawn" &&
          e.payload?.previous_status === "active",
      )
    : null;
  record(
    "ci03.audit_history_withdraw_with_actor_and_previous_status",
    history.status === 200 && Boolean(withdrawAudit),
    {
      status: history.status,
      totalEvents: Array.isArray(history.body) ? history.body.length : null,
      matchedEventId: withdrawAudit?.id ?? null,
      payload: withdrawAudit?.payload ?? null,
    },
  );

  // ---------------------------------------------------------------------------
  // 7. Reactivation Restores Eligibility Without Recreating Grants
  // ---------------------------------------------------------------------------
  const grantCountBeforeReactivate = (
    await db.query(
      `SELECT count(*)::int AS n FROM hospitality_permission_grants
        WHERE tenant_id = $1 AND actor_user_account_id = $2 AND scope_id = $3`,
      [PILOT_TENANT, PILOT_OPERATOR_USER, PILOT_BIZ],
    )
  ).rows[0].n;

  const reactivated = await apiCall(
    "PATCH",
    pilotAdminToken,
    PILOT_TENANT,
    PILOT_BIZ,
    `/api/v1/organisation/module-activations/${hospActivationId}`,
    { status: "active" },
  );
  record(
    "ci03.reactivate_200",
    reactivated.status === 200 &&
      reactivated.body?.status === "active" &&
      reactivated.body?.previousStatus === "withdrawn" &&
      reactivated.body?.alreadyApplied === false,
    { status: reactivated.status, body: reactivated.body },
  );

  const reactivateRepeat = await apiCall(
    "PATCH",
    pilotAdminToken,
    PILOT_TENANT,
    PILOT_BIZ,
    `/api/v1/organisation/module-activations/${hospActivationId}`,
    { status: "active" },
  );
  record(
    "ci03.reactivate_idempotent_200",
    reactivateRepeat.status === 200 &&
      reactivateRepeat.body?.status === "active" &&
      reactivateRepeat.body?.alreadyApplied === true,
    { status: reactivateRepeat.status, body: reactivateRepeat.body },
  );

  const grantCountAfterReactivate = (
    await db.query(
      `SELECT count(*)::int AS n FROM hospitality_permission_grants
        WHERE tenant_id = $1 AND actor_user_account_id = $2 AND scope_id = $3`,
      [PILOT_TENANT, PILOT_OPERATOR_USER, PILOT_BIZ],
    )
  ).rows[0].n;

  const effAfterReactivate = await apiCall(
    "GET",
    pilotOpToken,
    PILOT_TENANT,
    PILOT_BIZ,
    "/api/v1/operational/effective-permissions",
  );
  const effReactivatedCodes = Array.isArray(effAfterReactivate.body)
    ? effAfterReactivate.body.map((r) => r.code)
    : [];
  record(
    "ci03.reactivate_restores_eligibility_without_recreating_grants",
    effAfterReactivate.status === 200 &&
      effReactivatedCodes.includes("hospitality.manage_rooms") &&
      grantCountBeforeReactivate === grantCountAfterReactivate,
    {
      hasHosp: effReactivatedCodes.includes("hospitality.manage_rooms"),
      grantCountBefore: grantCountBeforeReactivate,
      grantCountAfter: grantCountAfterReactivate,
    },
  );

  // ---------------------------------------------------------------------------
  // 8. P-2 Explicit Audited Revocation + Restore Pilot Hosted to Original Active Set
  // ---------------------------------------------------------------------------
  const withdrawRestore = await apiCall(
    "PATCH",
    pilotAdminToken,
    PILOT_TENANT,
    PILOT_BIZ,
    `/api/v1/organisation/module-activations/${hospActivationId}`,
    { status: "withdrawn" },
  );
  record("ci03.restore_pilot_hospitality_withdrawn", withdrawRestore.status === 200, {
    status: withdrawRestore.status,
  });

  const revoked = await apiCall(
    "PATCH",
    pilotAdminToken,
    PILOT_TENANT,
    PILOT_BIZ,
    `/api/v1/organisation/module-permission-grants/${hospGrant.id}`,
    { status: "revoked" },
  );
  record(
    "ci03.p2_explicit_revoke_200",
    revoked.status === 200 &&
      revoked.body?.status === "revoked" &&
      revoked.body?.alreadyRevoked === false &&
      revoked.body?.grantTable === "hospitality_permission_grants",
    { status: revoked.status, body: revoked.body },
  );

  const revokeRepeat = await apiCall(
    "PATCH",
    pilotAdminToken,
    PILOT_TENANT,
    PILOT_BIZ,
    `/api/v1/organisation/module-permission-grants/${hospGrant.id}`,
    { status: "revoked" },
  );
  record(
    "ci03.p2_explicit_revoke_idempotent_200",
    revokeRepeat.status === 200 && revokeRepeat.body?.alreadyRevoked === true,
    { status: revokeRepeat.status, body: revokeRepeat.body },
  );

  const dbRevoked = await db.query(
    `SELECT id, status FROM hospitality_permission_grants WHERE id = $1::uuid`,
    [hospGrant.id],
  );
  const dbRevokeAudit = await db.query(
    `SELECT id, actor_user_account_id, action FROM audit_events
      WHERE tenant_id = $1 AND object_type = 'hospitality_permission_grants' AND object_id = $2::uuid
      ORDER BY occurred_at DESC LIMIT 1`,
    [PILOT_TENANT, hospGrant.id],
  );
  record(
    "ci03.p2_revoked_row_and_audit_preserved",
    dbRevoked.rows[0]?.status === "revoked" && Boolean(dbRevokeAudit.rows[0]?.id),
    { row: dbRevoked.rows[0] ?? null, audit: dbRevokeAudit.rows[0] ?? null },
  );

  // ---------------------------------------------------------------------------
  // 9. Authorization, Business vs Tenant Admin & Cross-Tenant Isolation
  // ---------------------------------------------------------------------------
  const unauthPatch = await apiCall(
    "PATCH",
    pilotOpToken,
    PILOT_TENANT,
    PILOT_BIZ,
    `/api/v1/organisation/module-activations/${hospActivationId}`,
    { status: "active" },
  );
  const unauthPreview = await apiCall(
    "GET",
    pilotOpToken,
    PILOT_TENANT,
    PILOT_BIZ,
    `/api/v1/organisation/module-activations/impact-preview?scopeType=business&scopeId=${PILOT_BIZ}&withdrawModuleCode=food_and_beverage`,
  );
  const unauthHistory = await apiCall(
    "GET",
    pilotOpToken,
    PILOT_TENANT,
    PILOT_BIZ,
    "/api/v1/organisation/module-activations/history",
  );
  record(
    "ci03.auth_unauthorized_operator_denied_403",
    unauthPatch.status === 403 && unauthPreview.status === 403 && unauthHistory.status === 403,
    {
      patch: unauthPatch.status,
      preview: unauthPreview.status,
      history: unauthHistory.status,
    },
  );

  const crossTenantPatch = await apiCall(
    "PATCH",
    tenantBToken,
    TENANT_B,
    null,
    `/api/v1/organisation/module-activations/${hospActivationId}`,
    { status: "active" },
  );
  record(
    "ci03.auth_cross_tenant_non_disclosing_404",
    crossTenantPatch.status === 404 && crossTenantPatch.body?.code === "module_activation_not_found",
    { status: crossTenantPatch.status, body: crossTenantPatch.body },
  );

  // Business-only admin (D Sams only) vs Acme & Tenant scope (100% READ-ONLY / negative assertions!)
  const dsamsOnlyAdminToken = mint(DSAMS_ONLY_ADMIN_SUB);
  const dsamsOwnPreview = await apiCall(
    "GET",
    dsamsOnlyAdminToken,
    DSAMS_TENANT,
    BIZ_DSAMS,
    `/api/v1/organisation/module-activations/impact-preview?scopeType=business&scopeId=${BIZ_DSAMS}&withdrawModuleCode=food_and_beverage`,
  );
  const dsamsOtherBizPreview = await apiCall(
    "GET",
    dsamsOnlyAdminToken,
    DSAMS_TENANT,
    BIZ_DSAMS,
    `/api/v1/organisation/module-activations/impact-preview?scopeType=business&scopeId=${BIZ_ACME}&withdrawModuleCode=food_and_beverage`,
  );
  const dsamsTenantTemplateDenied = await apiCall(
    "POST",
    dsamsOnlyAdminToken,
    DSAMS_TENANT,
    BIZ_DSAMS,
    "/api/v1/organisation/role-templates/tenant_bootstrap_admin/apply",
    {
      actorUserAccountId: DSAMS_SUBJECT_USER,
      scopeType: "tenant",
      scopeId: null,
    },
  );
  const dsamsWrongBizContext = await apiCall(
    "GET",
    dsamsOnlyAdminToken,
    DSAMS_TENANT,
    BIZ_ACME,
    "/api/v1/organisation/module-activations",
  );
  record(
    "ci03.auth_business_only_admin_scoped_controls",
    dsamsOwnPreview.status === 200 &&
      dsamsOtherBizPreview.status === 403 &&
      dsamsTenantTemplateDenied.status === 403 &&
      dsamsWrongBizContext.status === 403,
    {
      ownPreview: dsamsOwnPreview.status,
      otherBizPreview: dsamsOtherBizPreview.status,
      tenantTemplateDenied: dsamsTenantTemplateDenied.status,
      wrongBizContext: dsamsWrongBizContext.status,
      wrongBizCode: dsamsWrongBizContext.body?.code ?? null,
    },
  );

  // ---------------------------------------------------------------------------
  // 10. MB-WP11 Commerce Isolation & Eligibility Re-verification (Zero Mutations on Acme/D Sams)
  // ---------------------------------------------------------------------------
  const multiAdminToken = mint(MULTI_BIZ_ADMIN_SUB);

  // Eligibility gate on Acme (hospitality is NOT active on Acme -> 400 permission_not_eligible, zero writes)
  const acmeIneligible = await apiCall(
    "POST",
    multiAdminToken,
    DSAMS_TENANT,
    BIZ_ACME,
    "/api/v1/organisation/permission-grants",
    {
      actorUserAccountId: DSAMS_SUBJECT_USER,
      scopeType: "business",
      scopeId: BIZ_ACME,
      permissionCodes: ["hospitality.read"],
    },
  );
  record(
    "mb_wp11.acme_hospitality_ineligible_400",
    acmeIneligible.status === 400 && acmeIneligible.body?.code === "permission_not_eligible",
    { status: acmeIneligible.status, body: acmeIneligible.body },
  );

  // Storefront & order isolation between D Sams and Acme
  const dsamsStorefronts = await apiCall(
    "GET",
    multiAdminToken,
    DSAMS_TENANT,
    BIZ_DSAMS,
    "/api/v1/commerce/storefronts",
  );
  const acmeStorefronts = await apiCall(
    "GET",
    multiAdminToken,
    DSAMS_TENANT,
    BIZ_ACME,
    "/api/v1/commerce/storefronts",
  );
  const dsamsSfId = Array.isArray(dsamsStorefronts.body) ? dsamsStorefronts.body[0]?.id : null;
  const crossSfRead = dsamsSfId
    ? await apiCall(
        "GET",
        multiAdminToken,
        DSAMS_TENANT,
        BIZ_ACME,
        `/api/v1/commerce/storefronts/${dsamsSfId}`,
      )
    : { status: 0, body: null };

  const dsamsOrders = await apiCall(
    "GET",
    multiAdminToken,
    DSAMS_TENANT,
    BIZ_DSAMS,
    "/api/v1/commerce/orders",
  );
  const acmeOrders = await apiCall(
    "GET",
    multiAdminToken,
    DSAMS_TENANT,
    BIZ_ACME,
    "/api/v1/commerce/orders",
  );
  const dsamsOrdersCount = Array.isArray(dsamsOrders.body) ? dsamsOrders.body.length : -1;
  const acmeOrdersCount = Array.isArray(acmeOrders.body) ? acmeOrders.body.length : -1;

  record(
    "mb_wp11.commerce_storefront_and_order_isolation",
    dsamsStorefronts.status === 200 &&
      Boolean(dsamsSfId) &&
      acmeStorefronts.status === 200 &&
      Array.isArray(acmeStorefronts.body) &&
      acmeStorefronts.body.length === 0 &&
      crossSfRead.status === 403 &&
      dsamsOrders.status === 200 &&
      dsamsOrdersCount >= 1 &&
      acmeOrders.status === 200 &&
      acmeOrdersCount === 0,
    {
      dsamsSfCount: Array.isArray(dsamsStorefronts.body) ? dsamsStorefronts.body.length : null,
      acmeSfCount: Array.isArray(acmeStorefronts.body) ? acmeStorefronts.body.length : null,
      crossSfStatus: crossSfRead.status,
      dsamsOrdersCount,
      acmeOrdersCount,
    },
  );

  // Confirm Acme & D Sams DB rows are 100% unchanged before vs after
  const dsamsAcmeAfter = await snapshotDsamsAcme(db);
  const unchanged = JSON.stringify(dsamsAcmeBefore) === JSON.stringify(dsamsAcmeAfter);
  record("boundary.dsams_and_acme_100pct_unchanged", unchanged, {
    activationsBefore: dsamsAcmeBefore.activations.length,
    activationsAfter: dsamsAcmeAfter.activations.length,
  });
} finally {
  await db.end();
}

const failed = checks.filter((c) => !c.ok);
summary.total = checks.length;
summary.passed = checks.length - failed.length;
summary.failed = failed.length;
summary.decision = failed.length === 0 ? "PASS" : "FAIL";

mkdirSync(path.dirname(evidencePath), { recursive: true });
writeFileSync(evidencePath, `${JSON.stringify(summary, null, 2)}\n`);
console.log(`\nSUMMARY: ${summary.passed}/${summary.total} passed, ${summary.failed} failed -> ${summary.decision}`);
console.log(`Evidence written to ${evidencePath}`);
process.exitCode = failed.length === 0 ? 0 : 1;
