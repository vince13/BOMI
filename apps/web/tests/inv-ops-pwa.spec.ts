/**
 * INV-OPS-01 inventory & procurement PWA (mock API). Complements pilot HTTP DB tests.
 */
import { test, expect } from "@playwright/test";
import http from "node:http";
import path from "node:path";
import { mkdir } from "node:fs/promises";

const screenshotDir = path.resolve(process.cwd(), "../../docs/implementation/frontend-screenshots/inv-ops-01");

const tenant = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a10101";
const business = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a10202";

/** Middleware requires a JWT-shaped cookie with future `exp`; API mock does not verify the signature. */
function mockOperatorAccessToken(subject = "11111111-1111-4111-8111-111111111111"): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + 7200;
  const body = Buffer.from(JSON.stringify({ sub: subject, exp })).toString("base64url");
  return `${header}.${body}.inv-ops-mock-signature`;
}

const operatorToken = mockOperatorAccessToken();

let backend: http.Server;

test.beforeAll(async () => {
  await mkdir(screenshotDir, { recursive: true });
  backend = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    res.setHeader("content-type", "application/json");

    if (url.pathname === "/api/v1/tenants") {
      res.end(JSON.stringify([{ tenantId: tenant }]));
      return;
    }
    if (url.pathname === "/api/v1/auth/session") {
      res.end(JSON.stringify({ userAccountId: "11111111-1111-4111-8111-111111111111", tenantId: tenant }));
      return;
    }
    if (url.pathname === "/api/v1/operational/effective-permissions") {
      res.end(
        JSON.stringify([
          { code: "inventory.read", scope_type: "business", scope_id: business, source: "g" },
          { code: "inventory.manage", scope_type: "business", scope_id: business, source: "g" },
          { code: "inventory.adjust", scope_type: "business", scope_id: business, source: "g" },
          { code: "inventory.move", scope_type: "business", scope_id: business, source: "g" },
          { code: "inventory.count", scope_type: "business", scope_id: business, source: "g" },
          { code: "procurement.read", scope_type: "business", scope_id: business, source: "g" },
          { code: "procurement.receive", scope_type: "business", scope_id: business, source: "g" },
          { code: "procurement.order", scope_type: "business", scope_id: business, source: "g" },
          { code: "finance.read", scope_type: "business", scope_id: business, source: "g" },
        ]),
      );
      return;
    }
    if (url.pathname === "/api/v1/organisation/businesses") {
      res.end(JSON.stringify([{ id: business, name: "Pilot Supply Co", status: "active" }]));
      return;
    }

    const staticData: Record<string, unknown> = {
      "/api/v1/operational/inventory/items": [
        { id: "i1", name: "Pilot flour", scope_type: "business", created_at: "2026-12-18T12:00:00Z" },
      ],
      "/api/v1/operational/inventory/locations": [
        { id: "l1", name: "Main store", scope_type: "business", created_at: "2026-12-18T12:00:00Z" },
      ],
      "/api/v1/operational/inventory/stock-levels": [
        {
          item_id: "i1",
          item_name: "Pilot flour",
          location_id: "l1",
          location_name: "Main store",
          on_hand_quantity: "50",
          scope_type: "business",
        },
      ],
      "/api/v1/operational/inventory/movements": [
        {
          created_at: "2026-12-18T12:00:00Z",
          movement_kind: "adjustment",
          quantity: "50",
          reason: "Opening stock",
        },
      ],
      "/api/v1/operational/inventory/counts": [],
      "/api/v1/operational/inventory/operational-summary": {
        stockItemCount: 1,
        locationCount: 1,
        openOrderCount: 1,
        zeroStockRows: 0,
        reorderThresholdSupported: false,
      },
      "/api/v1/operational/inventory/count-variances": [
        {
          item_name: "Pilot spice",
          location_name: "Spice rack",
          counted_quantity: "6",
          on_hand_quantity: "8",
          variance_quantity: "-2",
          reason: "Cycle count",
        },
      ],
      "/api/v1/operational/procurement/suppliers": [{ id: "s1", name: "Pilot supplier" }],
      "/api/v1/operational/procurement/requisitions": [],
      "/api/v1/operational/procurement/orders": [],
      "/api/v1/operational/procurement/receipts": [],
      "/api/v1/operational/procurement/invoice-matches": [],
      "/api/v1/operational/procurement/purchase-order-status": [
        {
          order_id: "o1",
          item_name: "Pilot oil",
          supplier_name: "Pilot supplier",
          quantity: "10",
          fulfillment_status: "awaiting_receipt",
        },
      ],
      "/api/v1/operational/finance/invoices": [],
    };

    if (url.pathname in staticData) {
      res.end(JSON.stringify(staticData[url.pathname]));
      return;
    }

    res.statusCode = 404;
    res.end(JSON.stringify({ message: "not mocked" }));
  });
  await new Promise<void>((resolve) => backend.listen(4515, "127.0.0.1", resolve));
});

test.afterAll(async () => {
  await new Promise<void>((resolve, reject) => backend.close((e) => (e ? reject(e) : resolve())));
});

async function operatorLogin(page: import("@playwright/test").Page) {
  await expect(async () => {
    await page.goto("/login?mode=operator");
    await expect(page.getByLabel("Authorised tenant UUID")).toBeVisible();
  }).toPass({ timeout: 180_000 });
  await page.getByLabel("Authorised tenant UUID").fill(tenant);
  await page.getByLabel("Bearer access token").fill(operatorToken);
  const sessionPromise = page.waitForResponse(
    (response) => response.url().endsWith("/api/session") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const sessionResponse = await sessionPromise;
  expect(sessionResponse.status()).toBe(201);
  await page.waitForURL((u) => u.pathname === "/", { timeout: 90_000 });
}

test("inventory workspace shows names, metrics, and reorder callout", async ({ page }) => {
  await operatorLogin(page);
  await page.goto("/inventory", { waitUntil: "domcontentloaded", timeout: 90_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Inventory" })).toBeVisible();
  await expect(page.getByTestId("table-Stock items").getByText("Pilot flour")).toBeVisible();
  await expect(page.getByTestId("table-Stock levels").getByText("Main store")).toBeVisible();
  await expect(page.getByText(/Low-stock thresholds are not configured|Usage at a glance/i)).toBeVisible();
  await page.screenshot({ path: path.join(screenshotDir, "inventory-desktop.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(screenshotDir, "inventory-mobile.png"), fullPage: true });
});

test("procurement workspace shows purchase-order status and partial-receipt callout", async ({ page }) => {
  await operatorLogin(page);
  await page.goto("/procurement", { waitUntil: "domcontentloaded", timeout: 90_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Procurement" })).toBeVisible();
  await expect(page.getByText("Pilot oil").first()).toBeVisible();
  await expect(page.getByText(/partial receipts need a future schema change/i)).toBeVisible();
  await page.screenshot({ path: path.join(screenshotDir, "procurement-desktop.png"), fullPage: true });
});