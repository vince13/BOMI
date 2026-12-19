/**
 * Hosted read-only pilot UAT — authenticated browser, no POST mutations.
 * Requires: SUPABASE_JWT_SECRET (via .env.local), BOMI_API_URL on Vercel → gtxf.
 */
import { test, expect } from "@playwright/test";
import { createHmac } from "node:crypto";
import path from "node:path";
import { mkdir } from "node:fs/promises";

const screenshotDir = path.resolve(
  process.cwd(),
  "../../docs/implementation/frontend-screenshots/hosted-pilot-uat",
);

const assuranceTenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const adminSubject = "66666666-6666-4666-8666-666666666666";
const limitedSubject = "33333333-3333-4333-8333-333333333333";
const apiBase = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");
const fallbackStorefrontId =
  process.env.HOSTED_PILOT_STOREFRONT_ID?.trim() ??
  process.env.HOSTED_SC_NOT_STOREFRONT_ID?.trim() ??
  "82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3";

async function listStorefronts(request: import("@playwright/test").APIRequestContext, token: string) {
  const sfRes = await request.get(`${apiBase}/api/v1/commerce/storefronts`, {
    headers: { authorization: `Bearer ${token}`, "x-tenant-id": assuranceTenant },
  });
  expect(sfRes.ok()).toBeTruthy();
  const raw: unknown = await sfRes.json();
  return Array.isArray(raw)
    ? (raw as Array<{ id: string; slug?: string; name?: string }>)
    : [];
}

function mintJwt(subject: string): string {
  const secret = process.env.SUPABASE_JWT_SECRET?.trim();
  const issuer = process.env.SUPABASE_JWT_ISSUER ?? "";
  const audience = process.env.SUPABASE_JWT_AUDIENCE ?? "authenticated";
  if (!secret) throw new Error("SUPABASE_JWT_SECRET required");
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({
      sub: subject,
      iss: issuer,
      aud: audience,
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

/** Production hides operator UI; session POST matches hosted-sc-not-acceptance pattern (read-only). */
async function operatorSignIn(
  page: import("@playwright/test").Page,
  tenant: string,
  subject: string,
) {
  const token = mintJwt(subject);
  const session = await page.request.post("/api/session", {
    data: { tenantId: tenant, token },
    headers: { "content-type": "application/json" },
  });
  expect(session.status()).toBe(201);
}

test.beforeAll(async () => {
  await mkdir(screenshotDir, { recursive: true });
  test.skip(!process.env.SUPABASE_JWT_SECRET?.trim(), "SUPABASE_JWT_SECRET required");
});

test("assurance admin: storefront list and setup (read-only)", async ({ page }) => {
  await operatorSignIn(page, assuranceTenant, adminSubject);
  await page.goto("/storefront", { waitUntil: "domcontentloaded", timeout: 90_000 });
  await expect(page.locator("main")).toBeVisible({ timeout: 90_000 });
  await page.screenshot({ path: path.join(screenshotDir, "01-storefront-list.png"), fullPage: true });
});

test("assurance admin: storefront preview and payments inspection", async ({ page, request }) => {
  const token = mintJwt(adminSubject);
  const storefronts = await listStorefronts(request, token);
  const sf =
    storefronts[0] ??
    ({ id: fallbackStorefrontId, slug: process.env.STOREFRONT_REGRESSION_SLUG?.trim() } as const);
  await operatorSignIn(page, assuranceTenant, adminSubject);
  await page.goto(`/storefront/${sf.id}/preview`);
  await expect(page.locator("main")).toBeVisible();
  await page.screenshot({
    path: path.join(screenshotDir, `02-preview-${sf.id.slice(0, 8)}.png`),
    fullPage: true,
  });
  await page.goto(`/storefront/${sf.id}/payments`);
  await expect(page.locator("main")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/sk_live|sk_test|whsec_/i);
  await page.screenshot({
    path: path.join(screenshotDir, `03-payments-${sf.id.slice(0, 8)}.png`),
    fullPage: true,
  });
});

test("public storefront slug renders (read-only)", async ({ page, request }) => {
  const token = mintJwt(adminSubject);
  const storefronts = await listStorefronts(request, token);
  const slug =
    process.env.STOREFRONT_REGRESSION_SLUG?.trim() ||
    storefronts.find((s) => s.slug)?.slug ||
    "staging-smoke-mxnoso8g";
  const context = await page.context().browser()!.newContext();
  const publicPage = await context.newPage();
  await publicPage.goto(`/store/${slug}`, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await publicPage.screenshot({
    path: path.join(screenshotDir, `04-public-store-${slug}.png`),
    fullPage: true,
  });
  await context.close();
});

test("pilot operator 3333: storefront workspace load (permission observe)", async ({ page }) => {
  await operatorSignIn(page, assuranceTenant, limitedSubject);
  await page.goto("/storefront");
  await expect(
    page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Storefront" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.screenshot({ path: path.join(screenshotDir, "05-limited-storefront.png"), fullPage: true });
  // Cross-tenant denial is covered by hosted API script; subject 3333 has commerce read in tenant A.
});

test("assurance admin: orders workspace read-only load", async ({ page }) => {
  await operatorSignIn(page, assuranceTenant, adminSubject);
  await page.goto("/orders");
  await expect(page.locator("main")).toBeVisible();
  await page.screenshot({ path: path.join(screenshotDir, "06-orders.png"), fullPage: true });
});