#!/usr/bin/env node
/**
 * Hosted BOMI recruitment browser review for mandate 63843.
 * Mints a short-lived operator session and never prints tokens or signed URLs.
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
const require = createRequire(path.join(root, "DSams Oven & Table/package.json"));
const { chromium } = require("playwright");

const pwa = "https://bomi-murex.vercel.app";
const tenantId = "b98b020f-3696-4309-bf8d-30870d0890fa";
const adminAccountId = "652180de-295c-4157-9c27-dcd343494a07";
const reference = "APP-CE757568B726";
const screenshotDir = path.join(root, ".local/63843-screenshots");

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

mkdirSync(screenshotDir, { recursive: true });
const client = new pg.Client(poolerPgClientOptions(process.env.DATABASE_ADMIN_URL));
await client.connect();
const subject = await client.query(
  `SELECT supabase_user_id::text AS sub FROM user_accounts WHERE id = $1::uuid`,
  [adminAccountId],
);
const application = await client.query(
  `SELECT id::text FROM recruitment_applications WHERE tenant_id = $1::uuid AND public_reference = $2`,
  [tenantId, reference],
);
await client.end();

const appId = application.rows[0]?.id;
if (!subject.rows[0]?.sub || !appId) {
  throw new Error("Admin subject or application is missing.");
}

const token = mint(subject.rows[0].sub);
const browser = await chromium.launch({
  headless: true,
  channel: process.env.PLAYWRIGHT_CHROME || "chrome",
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const checks = [];
try {
  const unauth = await page.goto(`${pwa}/management/recruitment/applications`, {
    waitUntil: "domcontentloaded",
    timeout: 90_000,
  });
  checks.push({
    name: "unauthenticated_management_redirects_to_login",
    ok: page.url().includes("/login"),
    status: unauth?.status() ?? null,
    urlPath: new URL(page.url()).pathname,
  });

  const session = await page.request.post(`${pwa}/api/session`, {
    data: { tenantId, token },
    headers: { "content-type": "application/json", origin: pwa },
  });
  checks.push({
    name: "admin_session_established",
    ok: session.status() === 201,
    status: session.status(),
  });

  await page.goto(`${pwa}/management/recruitment`, { waitUntil: "networkidle", timeout: 90_000 });
  await page.screenshot({ path: path.join(screenshotDir, "bomi-recruitment-overview.png"), fullPage: true });
  const overviewText = await page.locator("main").innerText();
  checks.push({
    name: "recruitment_overview_loads",
    ok: /Recruitment/i.test(overviewText) && !/could not be loaded/i.test(overviewText),
  });

  await page.goto(`${pwa}/management/recruitment/applications`, {
    waitUntil: "networkidle",
    timeout: 90_000,
  });
  await page.screenshot({ path: path.join(screenshotDir, "bomi-applications-register.png"), fullPage: true });
  const listText = await page.locator("main").innerText();
  checks.push({
    name: "admin_sees_test_application_in_register",
    ok: listText.includes("Owner Test Applicant 63843") && /Test/.test(listText),
  });

  await page.goto(`${pwa}/management/recruitment/applications/${appId}`, {
    waitUntil: "networkidle",
    timeout: 90_000,
  });
  await page.screenshot({ path: path.join(screenshotDir, "bomi-application-detail.png"), fullPage: true });
  const detailText = await page.locator("main").innerText();
  checks.push({
    name: "admin_sees_application_detail_consent_and_cv",
    ok:
      detailText.includes(reference) &&
      detailText.includes("draft-owner-review-63843-2026-12-21") &&
      /Controlled test application/.test(detailText) &&
      /dsams-owner-test-cv-63843\.pdf/.test(detailText) &&
      /under review/i.test(detailText),
  });
  checks.push({
    name: "detail_history_includes_submission_and_stage_change",
    ok: /submitted/.test(detailText) && /stage_changed/.test(detailText) && /cv_stored/.test(detailText),
  });

  const downloadButton = page.getByRole("button", { name: /Open private/i });
  const popupPromise = page.waitForEvent("popup", { timeout: 20_000 }).catch(() => null);
  await downloadButton.click();
  const popup = await popupPromise;
  if (popup) {
    await popup.waitForLoadState("domcontentloaded", { timeout: 20_000 }).catch(() => null);
    const popupUrl = popup.url();
    checks.push({
      name: "authorized_ui_download_opens_private_document",
      ok: popupUrl.startsWith("http") && !popupUrl.includes("dsamsovenandtable.com"),
      opened: true,
      publicHost: /r2\.cloudflarestorage|cloudflare/i.test(popupUrl),
    });
    await popup.close();
  } else {
    const errorText = await page.locator("main").innerText();
    checks.push({
      name: "authorized_ui_download_opens_private_document",
      ok: false,
      opened: false,
      errorVisible: /could not be opened/i.test(errorText),
    });
  }

  await page.goto(`${pwa}/management/recruitment/openings`, {
    waitUntil: "networkidle",
    timeout: 90_000,
  });
  await page.screenshot({ path: path.join(screenshotDir, "bomi-vacancies.png"), fullPage: true });
  const openingsText = await page.locator("main").innerText();
  checks.push({
    name: "vacancy_management_still_lists_published_roles",
    ok: openingsText.includes("Baker") && openingsText.includes("Waitress"),
  });
} finally {
  await browser.close();
}

const result = { checks, applicationId: appId, screenshots: screenshotDir };
writeFileSync(path.join(root, ".local/63843-bomi-browser.json"), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
if (checks.some((check) => !check.ok)) process.exit(1);
