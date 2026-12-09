/**
 * P11 F&B operational PWA journeys (mock API). API truth: apps/server/test/business-control-food-api.spec.ts
 */
import { test, expect } from "@playwright/test";
import http from "node:http";
import path from "node:path";
import { mkdir } from "node:fs/promises";

const screenshotDir = path.resolve(
  process.cwd(),
  "../../docs/implementation/frontend-screenshots/workstream-d",
);

const tenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const business = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const productId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const orderId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

let backend: http.Server;
const captured: { product?: Record<string, unknown>; order?: Record<string, unknown> } = {};

test.beforeAll(async () => {
  backend = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const body = chunks.length
      ? (JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>)
      : {};
    res.setHeader("content-type", "application/json");

    if (url.pathname === "/api/v1/tenants") {
      res.end(JSON.stringify([{ tenantId: tenant }]));
      return;
    }
    if (url.pathname === "/api/v1/auth/session") {
      res.end(JSON.stringify({ userAccountId: "44444444-4444-4444-8444-444444444444", tenantId: tenant }));
      return;
    }
    if (url.pathname === "/api/v1/operational/effective-permissions") {
      res.end(
        JSON.stringify([
          { code: "food_and_beverage.read", scope_type: "business", scope_id: business, source: "g" },
          {
            code: "food_and_beverage.manage_catalogue",
            scope_type: "business",
            scope_id: business,
            source: "g",
          },
          { code: "food_and_beverage.record_service", scope_type: "business", scope_id: business, source: "g" },
          {
            code: "food_and_beverage.manage_production",
            scope_type: "business",
            scope_id: business,
            source: "g",
          },
          { code: "food_and_beverage.record_waste", scope_type: "business", scope_id: business, source: "g" },
          { code: "food_and_beverage.record_dispatch", scope_type: "business", scope_id: business, source: "g" },
          { code: "food_and_beverage.record_return", scope_type: "business", scope_id: business, source: "g" },
          { code: "inventory.move", scope_type: "business", scope_id: business, source: "g" },
          { code: "inventory.adjust", scope_type: "business", scope_id: business, source: "g" },
          { code: "inventory.read", scope_type: "business", scope_id: business, source: "g" },
          { code: "finance.post", scope_type: "business", scope_id: business, source: "g" },
          { code: "finance.read", scope_type: "business", scope_id: business, source: "g" },
        ]),
      );
      return;
    }
    if (url.pathname === "/api/v1/organisation/businesses") {
      res.end(JSON.stringify([{ id: business, name: "Pilot Kitchen Co", status: "active" }]));
      return;
    }
  const staticFb = {
      "/api/v1/operational/fb/products": [
        { id: productId, name: "Sourdough loaf", scope_type: "business", scope_id: business },
      ],
      "/api/v1/operational/fb/recipe-lines": [],
      "/api/v1/operational/fb/menus": [{ id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", name: "Counter menu" }],
      "/api/v1/operational/fb/menu-products": [],
      "/api/v1/operational/fb/service-orders": [
        {
          id: orderId,
          description: "Table 4 breakfast",
          amount: "24.50",
          currency_code: "USD",
          scope_type: "business",
          created_at: "2026-12-01T09:00:00Z",
        },
      ],
      "/api/v1/operational/fb/service-lines": [],
      "/api/v1/operational/fb/production": [],
      "/api/v1/operational/fb/production-consumptions": [],
      "/api/v1/operational/fb/waste": [],
      "/api/v1/operational/fb/settlements": [],
      "/api/v1/operational/fb/dispatches": [],
      "/api/v1/operational/fb/returns": [],
      "/api/v1/operational/inventory/items": [
        { id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", name: "Strong flour", sku: "FLR-01" },
      ],
      "/api/v1/operational/inventory/locations": [
        { id: "ffffffff-ffff-4fff-8fff-ffffffffffff", name: "Main kitchen" },
      ],
      "/api/v1/operational/finance/ledger-accounts": [
        { id: "11111111-1111-4111-8111-111111111111", code: "CASH", name: "Cash" },
        { id: "22222222-2222-4222-8222-222222222222", code: "REV", name: "Revenue" },
      ],
      "/api/v1/evidence/objects": [],
      "/api/v1/organisation/legal-entities": [],
      "/api/v1/organisation/brands": [],
      "/api/v1/organisation/branches": [],
      "/api/v1/organisation/locations": [],
    } as Record<string, unknown[]>;

    if (url.pathname in staticFb) {
      res.end(JSON.stringify(staticFb[url.pathname]));
      return;
    }

    if (url.pathname === "/api/v1/food-and-beverage/products" && req.method === "POST") {
      captured.product = body;
      res.statusCode = 201;
      res.end(JSON.stringify({ id: productId, ok: true }));
      return;
    }
    if (url.pathname === "/api/v1/food-and-beverage/service-orders" && req.method === "POST") {
      captured.order = body;
      res.statusCode = 201;
      res.end(JSON.stringify({ id: orderId, ok: true }));
      return;
    }
    if (url.pathname === "/api/v1/food-and-beverage/dispatches" && req.method === "POST") {
      res.statusCode = 201;
      res.end(JSON.stringify({ id: "99999999-9999-4999-8999-999999999999", ok: true }));
      return;
    }

    res.statusCode = 404;
    res.end(JSON.stringify({ message: `unmocked ${req.method} ${url.pathname}` }));
  });
  await new Promise<void>((resolve) => backend.listen(4506, "127.0.0.1", resolve));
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
  await page.getByLabel("Bearer access token").fill("disposable-test-token");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((u) => u.pathname === "/", { timeout: 90_000 });
}

test("F&B overview and sub-navigation", async ({ page }) => {
  await operatorLogin(page);
  await page.goto("/food-and-beverage");
  await expect(page.getByTestId("fb-workspace-layout")).toBeVisible();
  await expect(page.getByTestId("fb-subnav")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Operational overview" })).toBeVisible();
  await expect(page.getByTestId("fb-overview-orders")).toContainText("Table 4 breakfast");
  await page.getByTestId("fb-subnav").getByRole("link", { name: "Catalogue", exact: true }).click();
  await expect(page).toHaveURL(/\/food-and-beverage\/catalogue/);
  await expect(page.getByRole("heading", { name: "Catalogue" })).toBeVisible();
});

test("F&B catalogue product create", async ({ page }) => {
  await operatorLogin(page);
  await page.goto("/food-and-beverage/catalogue");
  const form = page.getByTestId("form-fb-add-product");
  await expect(form).toBeVisible();
  await form.getByLabel("Product name").fill("Rye batard");
  await form.getByRole("button", { name: "Add product", exact: true }).click();
  await expect(form.getByTestId("form-success")).toBeVisible({ timeout: 90_000 });
  expect(captured.product).toMatchObject({ name: "Rye batard", scopeType: "business" });
});

test("F&B service order create", async ({ page }) => {
  await operatorLogin(page);
  await page.goto("/food-and-beverage/service");
  const form = page.getByTestId("form-fb-create-order");
  await expect(form).toBeVisible();
  await form.getByLabel("Order description").fill("Walk-in lunch");
  await form.getByLabel("Amount").fill("18");
  await form.getByLabel("Currency").fill("USD");
  await form.getByRole("button", { name: "Create order", exact: true }).click();
  await expect(form.getByTestId("form-success")).toBeVisible({ timeout: 90_000 });
  expect(captured.order).toMatchObject({ description: "Walk-in lunch", currencyCode: "USD" });
});

test("capture F&B workspace screenshots (mock API)", async ({ page }) => {
  await mkdir(screenshotDir, { recursive: true });
  await operatorLogin(page);
  const routes: { name: string; path: string; width: number; height: number }[] = [
    { name: "dashboard-desktop", path: "/", width: 1280, height: 900 },
    { name: "fb-overview-desktop", path: "/food-and-beverage", width: 1280, height: 900 },
    { name: "fb-catalogue-desktop", path: "/food-and-beverage/catalogue", width: 1280, height: 900 },
    { name: "fb-service-desktop", path: "/food-and-beverage/service", width: 1280, height: 900 },
    { name: "fb-kitchen-desktop", path: "/food-and-beverage/kitchen", width: 1280, height: 900 },
    { name: "fb-overview-mobile", path: "/food-and-beverage", width: 390, height: 844 },
    { name: "fb-service-mobile", path: "/food-and-beverage/service", width: 390, height: 844 },
  ];
  for (const route of routes) {
    await page.setViewportSize({ width: route.width, height: route.height });
    await page.goto(route.path);
    if (route.path.startsWith("/food-and-beverage")) {
      await expect(page.getByTestId("fb-workspace-layout")).toBeVisible();
    } else {
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
    await page.screenshot({
      path: path.join(screenshotDir, `${route.name}.png`),
      fullPage: true,
    });
  }
});