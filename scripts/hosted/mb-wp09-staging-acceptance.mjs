#!/usr/bin/env node
/**
 * MB-WP09 staging acceptance: API diff for D Sams vs Acme operating context + PWA browser smoke.
 * Does not print tokens, credentials, or PII beyond aggregate counts.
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
const pwa = (process.env.BOMI_PRODUCTION_PWA_URL ?? "https://bomi-murex.vercel.app").replace(
  /\/+$/,
  "",
);
const tenantId = "b98b020f-3696-4309-bf8d-30870d0890fa";
const adminAccountId = "652180de-295c-4157-9c27-dcd343494a07";
const businessDsams = "4f7342ef-3379-48dc-94df-ec7c6329c752";
const businessAcme = "283da677-d491-4140-895e-de6eee730f46";
const evidencePath = path.join(root, ".local/mb-wp09-staging-acceptance.json");
const screenshotDir = path.join(root, ".local/mb-wp09-staging-screenshots");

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

async function apiGet(token, operatingBusinessId, pathname) {
  const res = await fetch(`${api}${pathname}`, {
    headers: {
      authorization: `Bearer ${token}`,
      "x-tenant-id": tenantId,
      "x-operating-business-id": operatingBusinessId,
      accept: "application/json",
    },
    signal: AbortSignal.timeout(60_000),
  });
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { parseError: true, length: text.length };
  }
  return { status: res.status, body };
}

function countArray(body) {
  if (Array.isArray(body)) return body.length;
  if (body && Array.isArray(body.items)) return body.items.length;
  if (body && Array.isArray(body.data)) return body.data.length;
  return null;
}

function businessIdsInRows(body) {
  const rows = Array.isArray(body) ? body : body?.items ?? body?.data ?? [];
  const ids = new Set();
  for (const row of rows) {
    if (row && typeof row === "object") {
      if (typeof row.business_id === "string") ids.add(row.business_id);
      if (typeof row.businessId === "string") ids.add(row.businessId);
      if (row.scope_type === "business" && typeof row.scope_id === "string") ids.add(row.scope_id);
    }
  }
  return [...ids];
}

const report = {
  at: new Date().toISOString(),
  mainShaExpected: "6a9c8984938bab771a7f0b9bc5c7e4c58600edd3",
  render: null,
  api: [],
  browser: [],
};

const health = await fetch(`${api}/health/grant-routing`, { signal: AbortSignal.timeout(30_000) });
report.render = { status: health.status, body: await health.json() };

const client = new pg.Client(poolerPgClientOptions(process.env.DATABASE_ADMIN_URL));
await client.connect();
const subjectRow = await client.query(
  `SELECT supabase_user_id::text AS sub FROM user_accounts WHERE id = $1::uuid`,
  [adminAccountId],
);
await client.end();
const sub = subjectRow.rows[0]?.sub;
if (!sub) throw new Error("Admin Supabase subject not found.");

const token = mint(sub);

const endpoints = [
  { name: "workflow_tasks", path: "/api/v1/workflow/tasks?status=submitted" },
  { name: "recruitment_applications", path: "/api/v1/recruitment/applications" },
  { name: "recruitment_openings", path: "/api/v1/recruitment/openings" },
  { name: "directory_users", path: "/api/v1/organisation/directory/user-accounts" },
  { name: "access_grants", path: "/api/v1/organisation/access-grants" },
  { name: "organisation_businesses", path: "/api/v1/organisation/businesses" },
];

for (const ep of endpoints) {
  const dsams = await apiGet(token, businessDsams, ep.path);
  const acme = await apiGet(token, businessAcme, ep.path);
  const entry = {
    name: ep.name,
    dsams: { status: dsams.status, count: countArray(dsams.body), businessIds: businessIdsInRows(dsams.body) },
    acme: { status: acme.status, count: countArray(acme.body), businessIds: businessIdsInRows(acme.body) },
  };
  report.api.push(entry);
}

const recruitmentOk =
  report.api.find((e) => e.name === "recruitment_applications")?.acme.count === 0 &&
  (report.api.find((e) => e.name === "recruitment_applications")?.dsams.count ?? 0) > 0;
const businessesScoped =
  report.api.find((e) => e.name === "organisation_businesses")?.acme.count === 1 &&
  report.api.find((e) => e.name === "organisation_businesses")?.dsams.count === 1;

report.apiSummary = {
  renderShaMatches: String(report.render.body?.buildCommit ?? "").startsWith("6a9c898"),
  recruitment_acme_empty_dsams_nonzero: recruitmentOk,
  organisation_businesses_single_per_context: businessesScoped,
};

const runBrowser = process.argv.includes("--browser");
if (runBrowser) {
  const require = createRequire(path.join(root, "DSams Oven & Table/package.json"));
  const { chromium } = require("playwright");
  mkdirSync(screenshotDir, { recursive: true });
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
    report.browser.push({ name: "session", ok: session.status() === 201, status: session.status() });

    for (const [label, businessId] of [
      ["acme", businessAcme],
      ["dsams", businessDsams],
    ]) {
      const ctx = await page.request.post(`${pwa}/api/session/operating-context`, {
        data: { operatingBusinessId: businessId },
        headers: { "content-type": "application/json", origin: pwa },
      });
      report.browser.push({
        name: `operating_context_${label}`,
        ok: ctx.status() === 200 || ctx.status() === 204,
        status: ctx.status(),
      });
      await page.goto(`${pwa}/management`, { waitUntil: "domcontentloaded", timeout: 90_000 });
      await page.goto(`${pwa}/management/recruitment/applications`, {
        waitUntil: "domcontentloaded",
        timeout: 90_000,
      });
      const mainText = await page.locator("main").innerText().catch(() => "");
      const hasOwnerTestApplicant = /Owner Test Applicant 63843/.test(mainText);
      report.browser.push({
        name: `recruitment_register_${label}`,
        ok: label === "dsams" ? hasOwnerTestApplicant : !hasOwnerTestApplicant,
        sawTestApplicant: hasOwnerTestApplicant,
      });
      await page.screenshot({
        path: path.join(screenshotDir, `recruitment-${label}.png`),
        fullPage: true,
      });
      await page.goto(`${pwa}/management/people`, { waitUntil: "domcontentloaded", timeout: 90_000 });
      await page.screenshot({ path: path.join(screenshotDir, `people-${label}.png`), fullPage: true });
      await page.goto(`${pwa}/management/access`, { waitUntil: "domcontentloaded", timeout: 90_000 });
      await page.screenshot({ path: path.join(screenshotDir, `access-${label}.png`), fullPage: true });
    }
  } finally {
    await browser.close();
  }
  report.browserSummary = {
    allOk: report.browser.every((c) => c.ok),
  };
}

mkdirSync(path.dirname(evidencePath), { recursive: true });
writeFileSync(evidencePath, `${JSON.stringify(report, null, 2)}\n`);
const failed =
  !report.apiSummary.renderShaMatches ||
  !report.apiSummary.recruitment_acme_empty_dsams_nonzero ||
  !report.apiSummary.organisation_businesses_single_per_context ||
  (report.browserSummary && !report.browserSummary.allOk);

console.log(failed ? "FAIL mb-wp09 staging acceptance" : "PASS mb-wp09 staging acceptance");
console.log(JSON.stringify(report.apiSummary, null, 2));
if (report.browserSummary) console.log(JSON.stringify(report.browserSummary, null, 2));
console.log(`Evidence: ${evidencePath}`);
process.exit(failed ? 1 : 0);