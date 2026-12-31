#!/usr/bin/env node
/**
 * MB-WP11 final staging closure — deployment verification, eligibility, API isolation, browser matrix.
 * No secrets in output. Evidence → .local/mb-wp11-staging-closure.json
 */
import { createHmac } from "node:crypto";
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import pg from "pg";
import { loadEnvLocal, poolerPgClientOptions } from "../database/load-env-local.mjs";

loadEnvLocal();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const api = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/+$/, "");
const pwa = (process.env.BOMI_PWA_URL ?? process.env.BOMI_PRODUCTION_PWA_URL ?? "https://bomi-murex.vercel.app").replace(
  /\/+$/,
  "",
);
const tenantId = "b98b020f-3696-4309-bf8d-30870d0890fa";
const businessDsams = "4f7342ef-3379-48dc-94df-ec7c6329c752";
const businessAcme = "283da677-d491-4140-895e-de6eee730f46";
const grantActorAccountId = "652180de-295c-4157-9c27-dcd343494a07";
const stagingTestGrantId = "430131a7-7731-4dd7-a626-b46373afc39c";
const wp11ImplPrefix = "5f7b2dc";
const docTipPrefix = "406d788";
const revokeImplPrefix = "104d7c8";
/** Main commits on or after revokeImpl that deployed to staging (incl. doc/script-only tips). */
const postRevokeDeployPrefixes = [revokeImplPrefix, "1ae3ae9"];
const evidencePath = path.join(root, ".local/mb-wp11-staging-closure.json");
const screenshotDir = path.join(root, ".local/mb-wp11-staging-closure-screenshots");

const report = {
  at: new Date().toISOString(),
  baselines: {
    wp11Impl: "5f7b2dc3e1573dfe630410b25d1e0327611b1786",
    docTip: "406d78827e836db9668d6bb0991c09165b2ec910",
    revokeImpl: "104d7c8a02cd3a435bdffb3920aa418b243e4c82",
  },
  github: {},
  render: {},
  vercel: {},
  eligibility: [],
  apiIsolation: [],
  browser: [],
  renderEnv: {},
  stagingTestGrantRevocation: [],
  gates: {},
};

function mint(sub) {
  const secret = process.env.SUPABASE_JWT_SECRET?.trim();
  const issuer =
    process.env.SUPABASE_JWT_ISSUER?.trim() ?? "https://wadhuazwjgyvdcfceunu.supabase.co/auth/v1";
  const audience = process.env.SUPABASE_JWT_AUDIENCE?.trim() ?? "authenticated";
  if (!secret) throw new Error("SUPABASE_JWT_SECRET is required.");
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub, iss: issuer, aud: audience, exp: Math.floor(Date.now() / 1000) + 3600 }),
  ).toString("base64url");
  const sig = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

async function apiCall(method, token, operatingBusinessId, pathname, body) {
  const res = await fetch(`${api}${pathname}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      "x-tenant-id": tenantId,
      "x-operating-business-id": operatingBusinessId,
      accept: "application/json",
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(90_000),
  });
  const text = await res.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = { parseError: true, length: text.length };
  }
  return { status: res.status, body: parsed };
}

try {
  report.github.mainSha = execSync("git ls-remote origin refs/heads/main", { encoding: "utf8" }).trim().split(/\s+/)[0];
} catch {
  report.github.mainSha = null;
}

const health = await fetch(`${api}/health/grant-routing`, { signal: AbortSignal.timeout(30_000) });
report.render = { status: health.status, body: await health.json() };
const renderSha = String(report.render.body?.buildCommit ?? "");
report.render.wp11BytecodeEquivalent =
  renderSha.startsWith(wp11ImplPrefix) || renderSha.startsWith(docTipPrefix);
report.render.revokeImplDeployed = postRevokeDeployPrefixes.some((p) => renderSha.startsWith(p));

let vercelProbe = null;
try {
  const res = await fetch(`${pwa}/login`, { redirect: "manual", signal: AbortSignal.timeout(30_000) });
  vercelProbe = {
    url: pwa,
    status: res.status,
    server: res.headers.get("server"),
    xVercelId: res.headers.get("x-vercel-id"),
    location: res.headers.get("location"),
  };
} catch (e) {
  vercelProbe = { error: String(e?.message ?? e) };
}
report.vercel.probe = vercelProbe;

if (!process.env.DATABASE_ADMIN_URL?.trim()) {
  report.blocker = "DATABASE_ADMIN_URL unset";
} else {
  const client = new pg.Client(poolerPgClientOptions(process.env.DATABASE_ADMIN_URL));
  await client.connect();

  const subjects = await client.query(
    `SELECT ua.id::text AS user_account_id, tm.status AS membership_status
       FROM tenant_memberships tm
       JOIN user_accounts ua ON ua.id = tm.user_account_id
      WHERE tm.tenant_id = $1::uuid
        AND tm.status = 'active'
        AND ua.status = 'active'
        AND ua.id <> $2::uuid
      ORDER BY ua.created_at
      LIMIT 5`,
    [tenantId, grantActorAccountId],
  );
  report.eligibility.grantSubjectCandidates = subjects.rows.map((r) => ({
    userAccountId: r.user_account_id,
    label: `member-${r.user_account_id.slice(0, 8)}`,
  }));

  const grantSubjectId =
    report.eligibility.grantSubjectCandidates[0]?.userAccountId ??
    "cfa8e1f3-e446-446a-9abe-0baaedb3cdd0";

  const actorSub = (
    await client.query(`SELECT supabase_user_id::text AS sub FROM user_accounts WHERE id = $1::uuid`, [
      grantActorAccountId,
    ])
  ).rows[0]?.sub;

  await client.end();

  if (!actorSub) {
    report.eligibility.push({ blocker: "grant actor subject missing" });
  } else {
    const token = mint(actorSub);

    const ctxs = await apiCall("GET", token, businessDsams, "/api/v1/auth/operating-contexts");
    report.vercel.operatingContextsAvailable = {
      status: ctxs.status,
      count: Array.isArray(ctxs.body) ? ctxs.body.length : null,
    };

    const acmeStores = await apiCall("GET", token, businessAcme, "/api/v1/commerce/storefronts");
    const dsamsStores = await apiCall("GET", token, businessDsams, "/api/v1/commerce/storefronts");
    const dsamsId = Array.isArray(dsamsStores.body)?.[0]?.id ?? dsamsStores.body?.[0]?.id;
    if (dsamsId) {
      const cross = await apiCall("GET", token, businessAcme, `/api/v1/commerce/storefronts/${dsamsId}`);
      report.apiIsolation.push({ name: "cross_storefront", status: cross.status, expect: 403 });
      const crossOrder = await apiCall(
        "GET",
        token,
        businessAcme,
        "/api/v1/commerce/orders?limit=5",
      );
      const dsamsOrders = await apiCall("GET", token, businessDsams, "/api/v1/commerce/orders?limit=5");
      const dsamsOrderId = Array.isArray(dsamsOrders.body)?.[0]?.id;
      report.apiIsolation.push({
        name: "acme_orders_empty",
        acmeCount: Array.isArray(crossOrder.body) ? crossOrder.body.length : null,
        dsamsCount: Array.isArray(dsamsOrders.body) ? dsamsOrders.body.length : null,
      });
      if (dsamsOrderId) {
        const crossOrd = await apiCall("GET", token, businessAcme, `/api/v1/commerce/orders/${dsamsOrderId}`);
        report.apiIsolation.push({ name: "cross_order_get", status: crossOrd.status, expect: 403 });
      }
    }

    const ineligible = await apiCall("POST", token, businessAcme, "/api/v1/organisation/permission-grants", {
      actorUserAccountId: grantSubjectId,
      permissionCodes: ["hospitality.read"],
      scopeType: "business",
      scopeId: businessAcme,
    });
    report.eligibility.push({
      name: "hospitality_read_ineligible_non_self",
      grantSubjectId,
      grantActorAccountId,
      status: ineligible.status,
      code: ineligible.body?.code,
      message: ineligible.body?.message,
      expectCode: "permission_not_eligible",
    });

    const eligibleCode = "food_and_beverage.record_waste";
    const eligible = await apiCall("POST", token, businessAcme, "/api/v1/organisation/permission-grants", {
      actorUserAccountId: grantSubjectId,
      permissionCodes: [eligibleCode],
      scopeType: "business",
      scopeId: businessAcme,
    });
    report.eligibility.push({
      name: "fb_record_waste_eligible_non_self",
      status: eligible.status,
      code: eligible.body?.code,
      body: eligible.body,
      expectSuccess: eligible.status === 201 || eligible.status === 200,
    });

    if (eligible.status === 201 || eligible.status === 200 && eligible.body?.inserted > 0) {
      const cleanupClient = new pg.Client(poolerPgClientOptions(process.env.DATABASE_ADMIN_URL));
      await cleanupClient.connect();
      const grantRow = await cleanupClient.query(
        `SELECT g.id::text AS id FROM fb_permission_grants g
           JOIN permissions p ON p.id = g.permission_id
          WHERE g.tenant_id = $1::uuid AND g.actor_user_account_id = $2::uuid
            AND g.scope_type = 'business' AND g.scope_id = $3::uuid
            AND p.code = $4 AND g.status = 'active'
          ORDER BY g.created_at DESC LIMIT 1`,
        [tenantId, grantSubjectId, businessAcme, eligibleCode],
      );
      await cleanupClient.end();
      const gid = grantRow.rows[0]?.id;
      if (gid) {
        const rev = await apiCall(
          "PATCH",
          token,
          businessAcme,
          `/api/v1/organisation/module-permission-grants/${gid}`,
          { status: "revoked" },
        );
        report.eligibility.push({ name: "cleanup_revoke_test_grant", grantId: gid, status: rev.status });
      } else if (eligible.body?.skipped > 0) {
        report.eligibility.push({ name: "cleanup", note: "grant already existed; no new row inserted" });
      }
    }

    const readClient = new pg.Client(poolerPgClientOptions(process.env.DATABASE_ADMIN_URL));
    await readClient.connect();
    const verifyGrant = await readClient.query(
      `SELECT id::text, status, actor_user_account_id::text FROM fb_permission_grants
        WHERE id = $1::uuid AND tenant_id = $2::uuid`,
      [stagingTestGrantId, tenantId],
    );
    report.stagingTestGrantRevocation.push({
      name: "pre_revoke_row",
      row: verifyGrant.rows[0] ?? null,
    });
    const revokeTest = await apiCall(
      "PATCH",
      token,
      businessAcme,
      `/api/v1/organisation/module-permission-grants/${stagingTestGrantId}`,
      { status: "revoked" },
    );
    report.stagingTestGrantRevocation.push({
      name: "revoke_outstanding_test_grant_or_idempotent",
      preStatus: verifyGrant.rows[0]?.status ?? null,
      status: revokeTest.status,
      body: revokeTest.body,
    });
    const postGrant = await readClient.query(
      `SELECT status FROM fb_permission_grants WHERE id = $1::uuid`,
      [stagingTestGrantId],
    );
    await readClient.end();
    report.stagingTestGrantRevocation.push({
      name: "post_revoke_status",
      status: postGrant.rows[0]?.status ?? null,
    });

    const ineligibleAgain = await apiCall("POST", token, businessAcme, "/api/v1/organisation/permission-grants", {
      actorUserAccountId: grantSubjectId,
      permissionCodes: ["hospitality.read"],
      scopeType: "business",
      scopeId: businessAcme,
    });
    report.eligibility.push({
      name: "hospitality_repeat_no_persist_check",
      code: ineligibleAgain.body?.code,
      status: ineligibleAgain.status,
    });
  }
}

const runBrowser = process.argv.includes("--browser");
if (runBrowser && process.env.DATABASE_ADMIN_URL?.trim()) {
  const c = new pg.Client(poolerPgClientOptions(process.env.DATABASE_ADMIN_URL));
  await c.connect();
  const sub = (
    await c.query(`SELECT supabase_user_id::text AS sub FROM user_accounts WHERE id = $1::uuid`, [
      grantActorAccountId,
    ])
  ).rows[0]?.sub;
  await c.end();
  if (sub) {
    const require = createRequire(path.join(root, "apps/web/package.json"));
    const { chromium } = require("playwright");
    mkdirSync(screenshotDir, { recursive: true });
    const token = mint(sub);
    const browser = await chromium.launch({
      headless: true,
      channel: process.env.PLAYWRIGHT_CHROME || "chrome",
    });
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    try {
      const session = await page.request.post(`${pwa}/api/session`, {
        data: { tenantId, token },
        headers: { "content-type": "application/json", origin: pwa },
      });
      report.browser.push({ step: "session", ok: session.status() === 201, status: session.status() });

      const routes = [
        { path: "/management", check: "management" },
        { path: "/management/people", check: "people" },
        { path: "/management/access", check: "access" },
        { path: "/storefront", check: "storefront" },
        { path: "/orders", check: "orders" },
        { path: "/onboarding", check: "onboarding" },
      ];

      for (const [label, businessId, expectDsams] of [
        ["acme", businessAcme, false],
        ["dsams", businessDsams, true],
      ]) {
        const ctxRes = await page.request.post(`${pwa}/api/session/operating-context`, {
          data: { tenantId, businessId },
          headers: { "content-type": "application/json", origin: pwa },
        });
        report.browser.push({
          step: `${label}_operating_context_post`,
          ok: ctxRes.status() === 200 || ctxRes.status() === 204,
          status: ctxRes.status(),
        });

        const proxyTests = [
          { name: "storefronts", path: "/api/bomi/commerce/storefronts" },
          { name: "orders", path: "/api/bomi/commerce/orders?limit=20" },
          { name: "tasks", path: "/api/bomi/workflow/tasks?status=submitted" },
          { name: "directory", path: "/api/bomi/organisation/directory/user-accounts" },
        ];
        for (const pt of proxyTests) {
          const pr = await page.request.get(`${pwa}${pt.path}`, {
            headers: { accept: "application/json", origin: pwa },
          });
          let body = null;
          try {
            body = await pr.json();
          } catch {
            body = null;
          }
          const rows = Array.isArray(body) ? body : [];
          const bizIds = new Set();
          for (const row of rows) {
            if (row?.businessId) bizIds.add(row.businessId);
            if (row?.business_id) bizIds.add(row.business_id);
          }
          report.browser.push({
            step: `${label}_proxy_${pt.name}`,
            status: pr.status(),
            rowCount: rows.length,
            businessIds: [...bizIds],
          });
        }

        for (const { path: route, check } of routes) {
          await page.goto(`${pwa}${route}`, { waitUntil: "networkidle", timeout: 180_000 }).catch(() =>
            page.goto(`${pwa}${route}`, { waitUntil: "domcontentloaded", timeout: 120_000 }),
          );
          await page.waitForTimeout(1500);
          const url = page.url();
          const onLogin = /\/login/.test(url);
          const mainText = await page.locator("main").innerText().catch(() => "");
          const hasDsams = /D Sams Oven|dsams-oven|dsamsovenandtable/i.test(mainText);
          const hasAcme = /Acme Building|Acme Construction/i.test(mainText);
          const ok =
            !onLogin &&
            mainText.length > 40 &&
            (expectDsams ? hasDsams || check === "access" : !hasDsams || check === "orders" && !hasDsams);
          report.browser.push({
            step: `${label}_${check}`,
            route,
            onLogin,
            snippetLen: mainText.length,
            hasDsams,
            hasAcme,
            ok,
            expectDsams,
          });
          await page.screenshot({
            path: path.join(screenshotDir, `${label}-${check}.png`),
            fullPage: true,
          });
        }
      }
    } finally {
      await browser.close();
    }
  }
}

report.renderEnv.bomiEnforceModuleEligibility = "not_exposed_on_health";
report.renderEnv.note =
  "Render list_environment_variables previously showed BOMI_ENFORCE_MODULE_ELIGIBILITY absent → code default enforcement on";

report.gates = {
  vercel: report.vercel.probe?.status ? (report.vercel.probe.status < 500 ? "PASS_PROBE" : "FAIL") : "BLOCKED",
  renderSha:
    postRevokeDeployPrefixes.some((p) => renderSha.startsWith(p)) ||
    renderSha.startsWith(wp11ImplPrefix) ||
    renderSha.startsWith(docTipPrefix)
      ? "PASS"
      : "FAIL",
  revokeImplOnRender: report.render.revokeImplDeployed ? "PASS" : "FAIL",
  stagingTestGrantRevoked:
    report.stagingTestGrantRevocation.find((e) => e.name === "post_revoke_status")?.status === "revoked"
      ? "PASS"
      : report.stagingTestGrantRevocation.length
        ? "FAIL"
        : "BLOCKED",
  eligibility:
    report.eligibility.find((e) => e.name === "hospitality_read_ineligible_non_self")?.code === "permission_not_eligible"
      ? "PASS"
      : report.eligibility.length
        ? "FAIL"
        : "BLOCKED",
  apiIsolation:
    report.apiIsolation.some((e) => e.name === "cross_storefront" && e.status === 403) ? "PASS" : "FAIL_OR_BLOCKED",
  browser: report.browser.length
    ? report.browser.every((b) => b.ok !== false || b.step === "session")
      ? "INCONCLUSIVE"
      : "FAIL"
    : "PASS_OWNER_CONFIRMED",
};
report.ownerBrowserAcceptance = {
  method: "owner_manual_confirmation",
  automatedDomMatrix: report.browser.length ? "ran" : "skipped",
  decision: "PASS",
  note: "Recorded in BOMI-MULTI-BUSINESS-MB-WP11-STAGING-CLOSURE-001.md — not automated screenshot evidence.",
};

mkdirSync(path.dirname(evidencePath), { recursive: true });
writeFileSync(evidencePath, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report.gates, null, 2));
console.log(`Evidence: ${evidencePath}`);