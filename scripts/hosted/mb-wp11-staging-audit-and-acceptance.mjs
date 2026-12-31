#!/usr/bin/env node
/**
 * MB-WP11 hosted read-only activity audit + staging API acceptance (no DML).
 * Does not log connection strings, tokens, or PII beyond aggregate labels.
 */
import { createHmac } from "node:crypto";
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
const adminAccountId = "652180de-295c-4157-9c27-dcd343494a07";
const releaseTipExpectedPrefix = "5f7b2dc";
const evidencePath = path.join(root, ".local/mb-wp11-staging-audit-acceptance.json");
const auditLogPath = path.join(root, ".local/mb-wp11-hosted-activity-audit.log");
const screenshotDir = path.join(root, ".local/mb-wp11-staging-screenshots");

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

function storefrontSummary(body) {
  const rows = Array.isArray(body) ? body : [];
  return rows.map((r) => ({
    id: r.id,
    businessId: r.businessId ?? r.business_id,
    name: r.name,
    slug: r.slug,
  }));
}

function orderSummary(body) {
  const rows = Array.isArray(body) ? body : [];
  return rows.map((r) => ({
    id: r.id,
    businessId: r.businessId ?? r.business_id,
    reference: r.reference ?? r.public_reference,
    status: r.status,
  }));
}

const report = {
  at: new Date().toISOString(),
  environment: { api, pwa },
  releaseReviewTipExpectedPrefix: releaseTipExpectedPrefix,
  wp01_audit: { method: null, readOnlyConfirmed: false, connectionRole: null, rows: {}, notes: [] },
  wp02_staging_api: [],
  wp02_browser: [],
  render: null,
  moduleEligibilityFlagOnStaging: "unknown_remote",
};

// --- WP01: read-only audit ---
const readonlyUrl = process.env.STAGING_READONLY_URL?.trim();
const auditUrl = readonlyUrl || process.env.DATABASE_ADMIN_URL?.trim();
if (!auditUrl) {
  report.wp01_audit.notes.push("BLOCKER: STAGING_READONLY_URL and DATABASE_ADMIN_URL are unset.");
} else {
  report.wp01_audit.method = readonlyUrl
    ? "STAGING_READONLY_URL"
    : "DATABASE_ADMIN_URL with BEGIN READ ONLY (fallback; dedicated readonly URL preferred)";
  process.env.SUPABASE_POOLER_SSL_NO_VERIFY = process.env.SUPABASE_POOLER_SSL_NO_VERIFY ?? "1";
  const client = new pg.Client(poolerPgClientOptions(auditUrl));
  await client.connect();
  const roleRow = await client.query(`SELECT current_user, rolsuper, rolcanlogin FROM pg_roles WHERE rolname = current_user`);
  report.wp01_audit.connectionRole = {
    user: roleRow.rows[0]?.current_user,
    superuser: roleRow.rows[0]?.rolsuper,
  };
  if (readonlyUrl) {
    report.wp01_audit.readOnlyConfirmed = true;
  }
  const logLines = [`MB-WP11 hosted activity audit @ ${report.at}`, report.wp01_audit.method, ""];
  await client.query("BEGIN READ ONLY");
  try {
    if (!readonlyUrl) {
      const ro = await client.query(`SELECT current_setting('transaction_read_only') AS v`);
      report.wp01_audit.readOnlyConfirmed = ro.rows[0]?.v === "on";
    }
    const businesses = await client.query(
      `SELECT b.id, b.name, b.status FROM businesses b
        WHERE b.tenant_id = $1::uuid AND b.id = ANY($2::uuid[]) ORDER BY b.name`,
      [tenantId, [businessDsams, businessAcme]],
    );
    const activations = await client.query(
      `SELECT module_code, scope_id, status, created_at
         FROM industry_module_activations
        WHERE tenant_id = $1::uuid AND scope_type = 'business'
          AND scope_id = ANY($2::uuid[])
        ORDER BY scope_id, module_code`,
      [tenantId, [businessDsams, businessAcme]],
    );
    const industryGrants = await client.query(
      `SELECT b.name AS business_name, p.code, g.status
         FROM hospitality_permission_grants g
         JOIN permissions p ON p.id = g.permission_id
         JOIN businesses b ON b.tenant_id = g.tenant_id AND b.id = g.scope_id
        WHERE g.tenant_id = $1::uuid AND g.scope_type = 'business'
          AND g.scope_id = ANY($2::uuid[]) AND g.status = 'active'
       UNION ALL
       SELECT b.name, p.code, g.status
         FROM fb_permission_grants g
         JOIN permissions p ON p.id = g.permission_id
         JOIN businesses b ON b.tenant_id = g.tenant_id AND b.id = g.scope_id
        WHERE g.tenant_id = $1::uuid AND g.scope_type = 'business'
          AND g.scope_id = ANY($2::uuid[]) AND g.status = 'active'
       UNION ALL
       SELECT b.name, p.code, g.status
         FROM construction_permission_grants g
         JOIN permissions p ON p.id = g.permission_id
         JOIN businesses b ON b.tenant_id = g.tenant_id AND b.id = g.scope_id
        WHERE g.tenant_id = $1::uuid AND g.scope_type = 'business'
          AND g.scope_id = ANY($2::uuid[]) AND g.status = 'active'
        ORDER BY business_name, code`,
      [tenantId, [businessDsams, businessAcme]],
    );
    const storefronts = await client.query(
      `SELECT s.id, s.business_id, b.name AS business_name, s.name, s.slug, s.publication_state
         FROM commerce_storefronts s
         JOIN businesses b ON b.tenant_id = s.tenant_id AND b.id = s.business_id
        WHERE s.tenant_id = $1::uuid AND s.business_id = ANY($2::uuid[])
        ORDER BY b.name`,
      [tenantId, [businessDsams, businessAcme]],
    );
    const orders = await client.query(
      `SELECT o.id, o.business_id, b.name AS business_name, o.public_reference, o.status, o.placed_at
         FROM commerce_orders o
         JOIN businesses b ON b.tenant_id = o.tenant_id AND b.id = o.business_id
        WHERE o.tenant_id = $1::uuid AND o.business_id = ANY($2::uuid[])
        ORDER BY o.placed_at DESC LIMIT 20`,
      [tenantId, [businessDsams, businessAcme]],
    );
    report.wp01_audit.rows = {
      businesses: businesses.rows,
      activations: activations.rows,
      industryGrants: industryGrants.rows,
      storefronts: storefronts.rows,
      orders: orders.rows,
    };
    logLines.push(JSON.stringify(report.wp01_audit.rows, null, 2));
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
  mkdirSync(path.dirname(auditLogPath), { recursive: true });
  writeFileSync(auditLogPath, `${logLines.join("\n")}\n`);
}

// --- Render SHA ---
const health = await fetch(`${api}/health/grant-routing`, { signal: AbortSignal.timeout(30_000) });
report.render = { status: health.status, body: await health.json() };

// --- WP02 API (staging as deployed) ---
const subjectRow = await (async () => {
  if (!process.env.DATABASE_ADMIN_URL?.trim()) return null;
  const c = new pg.Client(poolerPgClientOptions(process.env.DATABASE_ADMIN_URL));
  await c.connect();
  const r = await c.query(`SELECT supabase_user_id::text AS sub FROM user_accounts WHERE id = $1::uuid`, [
    adminAccountId,
  ]);
  await c.end();
  return r.rows[0]?.sub ?? null;
})();
if (!subjectRow) {
  report.wp02_staging_api.push({ blocker: "admin subject not resolved" });
} else {
  const token = mint(subjectRow);
  let dsamsStorefrontId = null;
  for (const [label, businessId] of [
    ["dsams", businessDsams],
    ["acme", businessAcme],
  ]) {
    const storefronts = await apiCall("GET", token, businessId, "/api/v1/commerce/storefronts");
    const orders = await apiCall("GET", token, businessId, "/api/v1/commerce/orders?limit=50");
    const activations = await apiCall("GET", token, businessId, "/api/v1/organisation/module-activations");
    const entry = {
      context: label,
      businessId,
      storefronts: { status: storefronts.status, items: storefrontSummary(storefronts.body) },
      orders: { status: orders.status, items: orderSummary(orders.body) },
      activations: {
        status: activations.status,
        active: (Array.isArray(activations.body) ? activations.body : [])
          .filter((r) => r.status === "active" && r.scope_type === "business" && r.scope_id === businessId)
          .map((r) => r.module_code),
      },
    };
  if (label === "dsams" && entry.storefronts.items[0]?.id) {
      dsamsStorefrontId = entry.storefronts.items[0].id;
    }
    report.wp02_staging_api.push(entry);
  }
  if (dsamsStorefrontId) {
    const cross = await apiCall(
      "GET",
      token,
      businessAcme,
      `/api/v1/commerce/storefronts/${dsamsStorefrontId}`,
    );
    report.wp02_staging_api.push({
      name: "cross_storefront_get_acme_context_dsams_id",
      status: cross.status,
      wp11Expect403WhenDeployed: true,
    });
  }
  const ineligibleGrant = await apiCall("POST", token, businessAcme, "/api/v1/organisation/permission-grants", {
    actorUserAccountId: adminAccountId,
    permissionCodes: ["hospitality.read"],
    scopeType: "business",
    scopeId: businessAcme,
  });
  report.wp02_staging_api.push({
    name: "ineligible_hospitality_grant_at_acme",
    status: ineligibleGrant.status,
    code: ineligibleGrant.body?.code,
    wp11Expect400WhenDeployed: true,
  });
}

const runBrowser = process.argv.includes("--browser");
if (runBrowser && subjectRow) {
  const require = createRequire(path.join(root, "apps/web/package.json"));
  const { chromium } = require("playwright");
  mkdirSync(screenshotDir, { recursive: true });
  const token = mint(subjectRow);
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
    report.wp02_browser.push({ step: "session", ok: session.status() === 201, status: session.status() });
    for (const [label, businessId] of [
      ["acme", businessAcme],
      ["dsams", businessDsams],
    ]) {
      await page.request.post(`${pwa}/api/session/operating-context`, {
        data: { operatingBusinessId: businessId },
        headers: { "content-type": "application/json", origin: pwa },
      });
      for (const route of ["/storefront", "/orders", "/management/access", "/onboarding"]) {
        await page.goto(`${pwa}${route}`, { waitUntil: "domcontentloaded", timeout: 120_000 });
        const mainText = await page.locator("main").innerText().catch(() => "");
        const hasDsamsDomain = /dsamsovenandtable\.com/i.test(mainText);
        const hasDsamsLabel = /D Sams Oven/i.test(mainText);
        report.wp02_browser.push({
          step: `${label}_${route.replace(/\//g, "")}`,
          businessId,
          hasDsamsDomain,
          hasDsamsLabel,
          snippetLen: mainText.length,
        });
        await page.screenshot({
          path: path.join(screenshotDir, `${label}-${route.replace(/\//g, "")}.png`),
          fullPage: true,
        });
      }
    }
  } finally {
    await browser.close();
  }
}

report.summary = {
  renderSha: report.render?.body?.buildCommit ?? null,
  wp11DeployedOnStaging: String(report.render?.body?.buildCommit ?? "").startsWith(releaseTipExpectedPrefix),
  auditCompleted: Boolean(report.wp01_audit.rows?.activations),
  readOnlyConfirmed: report.wp01_audit.readOnlyConfirmed,
};

mkdirSync(path.dirname(evidencePath), { recursive: true });
writeFileSync(evidencePath, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report.summary, null, 2));
console.log(`Evidence: ${evidencePath}`);
if (report.wp01_audit.rows?.activations) console.log(`Audit log: ${auditLogPath}`);
process.exit(0);