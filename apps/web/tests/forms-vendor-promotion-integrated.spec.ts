/**
 * Vendor → procurement promotion UI (real API on FORMS_VENDOR_PROMOTION_API_PORT).
 * Seeded by scripts/database/run-forms-canonical-posting-verification.mjs.
 */
import { createHmac } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { test, expect } from "@playwright/test";

const tenant = process.env.FORMS_SLICE4_TENANT ?? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const business = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const secret = process.env.SUPABASE_JWT_SECRET ?? "forms-slice4-disposable-secret";
const issuer = "https://project-ref.supabase.co/auth/v1";
const audience = "authenticated";
const submitterSubject = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01";
const apiBase = `http://127.0.0.1:${process.env.FORMS_VENDOR_PROMOTION_API_PORT ?? process.env.FORMS_SLICE4_API_PORT ?? "4524"}`;
const webBase = `http://127.0.0.1:${process.env.FORMS_VENDOR_PROMOTION_WEB_PORT ?? process.env.FORMS_SLICE4_WEB_PORT ?? "3124"}`;
const screenshotDir =
  process.env.FORMS_VENDOR_PROMOTION_SCREENSHOT_DIR ??
  path.resolve(process.cwd(), "../../docs/implementation/frontend-screenshots/forms-vendor-promotion");

function token(subject: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub: subject, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

async function apiJson(
  method: string,
  apiPath: string,
  authorization: string,
  body?: Record<string, unknown>,
) {
  const response = await fetch(`${apiBase}${apiPath}`, {
    method,
    headers: {
      authorization: authorization.startsWith("Bearer ") ? authorization : `Bearer ${authorization}`,
      "content-type": "application/json",
      "x-tenant-id": tenant,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await response.json()) as Record<string, unknown>;
  return { status: response.status, json };
}

function purchaseDateDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function projectDayOffset(projectName: string): number {
  if (projectName === "tablet") return 20;
  if (projectName === "mobile") return 40;
  return 0;
}

function dailyExpensePayload(
  vendorName: string,
  vendorMode: "single" | "per_line" = "single",
  daysAgo = 1,
  projectName = "desktop",
) {
  const purchaseDate = purchaseDateDaysAgo(daysAgo + projectDayOffset(projectName));
  const serial = `DE-${purchaseDate.replaceAll("-", "")}-PW${String(Date.now()).slice(-6)}`;
  return {
    templateCode: "daily_expense",
    scopeType: "business",
    scopeId: business,
    data: {
      serial,
      purchaseDate,
      vendorMode,
      currency: "NGN",
      shopName: vendorMode === "single" ? vendorName : "",
      items: [
        {
          id: crypto.randomUUID(),
          description: "Promotion test item",
          unitPrice: "10.00",
          quantity: "1",
          lineTotal: "10.00",
          paid: false,
          ...(vendorMode === "per_line"
            ? {
                vendorName,
                vendorAddress: "1 Market Road",
                vendorPhone: "08010000001",
              }
            : {}),
        },
      ],
      subtotal: "10.00",
      total: "10.00",
    },
    totals: { subtotal: 10, total: 10, currency: "NGN" },
  };
}

async function session(page: import("@playwright/test").Page, authToken: string) {
  const sessionRes = await page.request.post(`${webBase}/api/session`, {
    data: { token: authToken, tenantId: tenant },
    headers: { origin: webBase },
  });
  expect(sessionRes.status(), await sessionRes.text()).toBe(201);
}

test.beforeAll(async () => {
  await mkdir(screenshotDir, { recursive: true });
});

test.describe("Forms vendor procurement promotion UI", () => {
  test("saved vendor, compact entry, promotion flow, linked state, procurement picker", async ({
    page,
  }, testInfo) => {
    const suffix = testInfo.project.name;
    const auth = token(submitterSubject);
    const vendorName = `PW Promotion ${suffix} ${Date.now()}`;

    const vendorRes = await apiJson("POST", "/api/v1/forms/vendors", auth, {
      name: vendorName,
      address: "1 Market Road",
      phone: "08010000001",
    });
    expect(vendorRes.status).toBe(201);

    const created = await apiJson(
      "POST",
      "/api/v1/forms",
      auth,
      dailyExpensePayload(vendorName, "single", 3, suffix),
    );
    expect(created.status, JSON.stringify(created.json)).toBe(201);
    const formId = String(created.json.id);

    await session(page, auth);
    await page.goto(`/forms/${formId}`);
    await expect(page.getByText("Vendor for this form", { exact: false }).first()).toBeVisible();
    await page.locator("select").filter({ visible: true }).first().selectOption({ label: vendorName });
    await page.screenshot({
      path: path.join(screenshotDir, `daily-expense-vendor-single-${suffix}.png`),
      fullPage: true,
    });

    await page.getByRole("button", { name: "Register as a Procurement supplier" }).click();
    await expect(page.getByText("Procurement scope")).toBeVisible();
    await page.getByLabel("Procurement scope").selectOption({ index: 1 });
    await page
      .getByRole("checkbox", {
        name: "I want to register this vendor as a procurement supplier at the selected scope.",
      })
      .check();
    const promoteResponse = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        res.url().includes("promote-procurement-supplier") &&
        res.ok(),
      { timeout: 90_000 },
    );
    await page.getByRole("button", { name: "Confirm registration" }).click();
    await promoteResponse;
    await expect(page.getByText("Registered supplier").filter({ visible: true })).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotDir, `vendor-promoted-${suffix}.png`),
      fullPage: true,
    });

    const linkedVendorName = `PW Linked ${suffix} ${Date.now()}`;
    const linkedVendor = await apiJson("POST", "/api/v1/forms/vendors", auth, {
      name: linkedVendorName,
      address: "3 Linked Street",
      phone: "08010000003",
    });
    expect(linkedVendor.status).toBe(201);
    await apiJson(
      "POST",
      `/api/v1/forms/vendors/${linkedVendor.json.id}/promote-procurement-supplier`,
      auth,
      { scopeType: "business", scopeId: business, confirm: true },
    ).then((r) => expect(r.status).toBe(200));

    const linkedForm = await apiJson(
      "POST",
      "/api/v1/forms",
      auth,
      dailyExpensePayload(linkedVendorName, "single", 4, suffix),
    );
    await session(page, auth);
    await page.goto(`/forms/${linkedForm.json.id}`);
    await page
      .getByLabel(/Choose a saved vendor/i)
      .filter({ visible: true })
      .selectOption({ label: linkedVendorName });
    await expect(page.getByText("Registered supplier").filter({ visible: true })).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotDir, `vendor-already-linked-${suffix}.png`),
      fullPage: true,
    });

    await page.goto("/procurement");
    await expect(page.getByRole("heading", { level: 1, name: "Procurement" })).toBeVisible();
    await expect(page.getByText(linkedVendorName).first()).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotDir, `procurement-supplier-picker-${suffix}.png`),
      fullPage: true,
    });
  });

  test("compact per-line vendor entry shows new-name helper", async ({ page }, testInfo) => {
    const suffix = testInfo.project.name;
    const auth = token(submitterSubject);
    const vendorName = `PW PerLine ${suffix}`;
    const created = await apiJson(
      "POST",
      "/api/v1/forms",
      auth,
      dailyExpensePayload(vendorName, "per_line", 5, suffix),
    );
    expect(created.status).toBe(201);
    await session(page, auth);
    await page.goto(`/forms/${created.json.id}`);
    await expect(page.getByRole("heading", { name: "Daily purchase" })).toBeVisible({
      timeout: 60_000,
    });
    const perLineVendorHost =
      suffix === "mobile"
        ? page.locator("div.sm\\:hidden > div").filter({ hasText: "Item 1" }).first()
        : page.locator("div.hidden.sm\\:block table tbody tr").first();
    await expect(
      perLineVendorHost.getByText("Choose a saved vendor or enter a new vendor name below."),
    ).toBeVisible();
    await expect(perLineVendorHost.getByText("Vendor name", { exact: true })).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotDir, `vendor-compact-per-line-${suffix}.png`),
      fullPage: true,
    });
  });

  test("public daily expense hides promotion when vendor persistence is disabled", async ({
    page,
  }, testInfo) => {
    const suffix = testInfo.project.name;
    const auth = token(submitterSubject);
    const created = await apiJson(
      "POST",
      "/api/v1/forms",
      auth,
      dailyExpensePayload(`PW Public ${suffix}`, "single", 6, suffix),
    );
    expect(created.status, JSON.stringify(created.json)).toBe(201);
    const formId = String(created.json.id);
    const shared = await apiJson("POST", `/api/v1/forms/${formId}/share`, auth, {
      expiresInDays: 7,
    });
    expect(shared.status).toBe(201);
    const publicToken = String(shared.json.path ?? "")
      .split("/")
      .pop();
    expect(publicToken.length).toBeGreaterThan(8);
    await page.goto(`/f/${publicToken}`);
    await expect(page.getByText("Fill this in on your phone")).toBeVisible();
    await expect(page.getByRole("button", { name: "Register as a Procurement supplier" })).toHaveCount(
      0,
    );
    await page.screenshot({
      path: path.join(screenshotDir, `public-no-promotion-${suffix}.png`),
      fullPage: true,
    });
  });
});