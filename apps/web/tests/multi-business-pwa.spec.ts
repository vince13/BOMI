import { createHmac } from "node:crypto";
import { test, expect } from "@playwright/test";
import http from "node:http";

const tenant = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c101";
const businessA = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1a1";
const businessB = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1b2";
const user = "c0c0c0c0-c0c0-4c0c-8c0c-c0c0c0c0c001";
const subject = "d0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d001";

function testJwt(): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub: subject, exp: Math.floor(Date.now() / 1000) + 86_400 }),
  ).toString("base64url");
  const signature = createHmac("sha256", "multi-business-pwa-mock-secret")
    .update(`${header}.${body}`)
    .digest("base64url");
  return `${header}.${body}.${signature}`;
}

const AUTH_TOKEN = testJwt();

let backend: http.Server;
let inventoryInsightCalls: string[] = [];

function operatingFromRequest(req: http.IncomingMessage): string | undefined {
  if (typeof req.headers["x-operating-business-id"] === "string") {
    return req.headers["x-operating-business-id"];
  }
  return undefined;
}

test.beforeAll(async () => {
  backend = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1:4499");
    res.setHeader("content-type", "application/json");
    const op = operatingFromRequest(req);

    if (url.pathname === "/api/v1/auth/session" && req.method === "GET") {
      res.end(
        JSON.stringify({
          userAccountId: user,
          tenantId: tenant,
          operatingBusinessId: op ?? null,
          displayName: "Owner",
        }),
      );
      return;
    }
    if (url.pathname === "/api/v1/auth/operating-contexts" && req.method === "GET") {
      res.end(
        JSON.stringify([
          {
            tenantId: tenant,
            tenantLegalName: "Group Co",
            businessId: businessA,
            businessName: "Business A",
            arrangement: "model_a",
          },
          {
            tenantId: tenant,
            tenantLegalName: "Group Co",
            businessId: businessB,
            businessName: "Business B",
            arrangement: "model_a",
          },
        ]),
      );
      return;
    }
    if (url.pathname === "/api/v1/tenants" && req.method === "GET") {
      res.end(JSON.stringify([{ tenantId: tenant, legalName: "Group Co" }]));
      return;
    }
    if (url.pathname === "/api/v1/operational/effective-permissions") {
      const scope = op === businessB ? businessB : businessA;
      res.end(
        JSON.stringify([
          { code: "inventory.read", scope_type: "business", scope_id: scope, source: "test" },
        ]),
      );
      return;
    }
    if (url.pathname === "/api/v1/operational/inventory/items") {
      const row =
        op === businessB
          ? { id: "b-item", name: "Item B", sku: "B-1", scope_type: "business", scope_id: businessB }
          : { id: "a-item", name: "Item A", sku: "A-1", scope_type: "business", scope_id: businessA };
      res.end(JSON.stringify([row]));
      return;
    }
    if (url.pathname === "/api/v1/operational/inventory/item-insights" && req.method === "GET") {
      inventoryInsightCalls.push(op ?? "none");
      const row =
        op === businessB
          ? { item_id: "b-item", item_name: "Item B", name: "Item B" }
          : { item_id: "a-item", item_name: "Item A", name: "Item A" };
      res.end(JSON.stringify([row]));
      return;
    }
    if (url.pathname.startsWith("/api/v1/organisation/")) {
      if (url.pathname === "/api/v1/organisation/businesses") {
        res.end(
          JSON.stringify([
            { id: businessA, name: "Business A", status: "active" },
            { id: businessB, name: "Business B", status: "active" },
          ]),
        );
        return;
      }
      res.end("[]");
      return;
    }
    if (
      url.pathname.startsWith("/api/v1/operational/inventory/") ||
      url.pathname.startsWith("/api/v1/forms") ||
      url.pathname.startsWith("/api/v1/workflow")
    ) {
      if (url.pathname.endsWith("/operational-summary")) {
        res.end("{}");
        return;
      }
      res.end("[]");
      return;
    }
    res.end("[]");
  });
  await new Promise<void>((resolve) => backend.listen(4499, "127.0.0.1", resolve));
});

test.afterAll(async () => {
  await new Promise<void>((resolve) => backend.close(() => resolve()));
});

async function signIn(page: import("@playwright/test").Page) {
  await page.goto("/login?mode=operator");
  await page.getByLabel("Authorised tenant UUID").fill(tenant);
  await page.getByLabel("Bearer access token").fill(AUTH_TOKEN);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/", { timeout: 60_000 });
}

test("owner sees business switcher and inventory reflects selected business", async ({ page }) => {
  inventoryInsightCalls = [];
  await signIn(page);

  const switcher = page.getByTestId("business-context-switcher");
  await expect(switcher).toBeVisible();
  const select = page.getByTestId("business-context-select");
  await expect(select).toBeVisible();
  await expect(select.locator("option")).toHaveCount(2);

  await Promise.all([
    page.waitForResponse(
      (res) => res.url().includes("/api/session/operating-context") && res.status() === 200,
    ),
    select.selectOption(`${tenant}:${businessB}`),
  ]);
  await expect(select).toHaveValue(`${tenant}:${businessB}`, { timeout: 15_000 });

  await page.goto("/inventory");
  await expect(page.getByText("Item B")).toBeVisible({ timeout: 30_000 });
  expect(inventoryInsightCalls.at(-1)).toBe(businessB);
});

test("mobile viewport — switcher remains usable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await expect(page.getByTestId("business-context-switcher")).toBeVisible();
});