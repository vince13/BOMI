/**
 * P10 construction operational PWA (mock API) — C1–C3 tranche.
 */
import { test, expect } from "@playwright/test";
import http from "node:http";

const tenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const business = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";

let backend: http.Server;

test.beforeAll(async () => {
  backend = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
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
          { code: "construction.read", scope_type: "business", scope_id: business, source: "g" },
          { code: "construction.manage_projects", scope_type: "business", scope_id: business, source: "g" },
          { code: "construction.manage_sites", scope_type: "business", scope_id: business, source: "g" },
          { code: "construction.manage_scope", scope_type: "business", scope_id: business, source: "g" },
          { code: "construction.record_progress", scope_type: "business", scope_id: business, source: "g" },
          { code: "construction.record_delay", scope_type: "business", scope_id: business, source: "g" },
          { code: "construction.manage_boq", scope_type: "business", scope_id: business, source: "g" },
          { code: "construction.manage_budget", scope_type: "business", scope_id: business, source: "g" },
        ]),
      );
      return;
    }
    if (url.pathname === "/api/v1/organisation/businesses") {
      res.end(JSON.stringify([{ id: business, name: "Harbour Build Co", status: "active" }]));
      return;
    }

    const emptyCons: Record<string, unknown[]> = {
      "/api/v1/operational/cons/projects": [],
      "/api/v1/operational/cons/sites": [],
      "/api/v1/operational/cons/wbs-nodes": [],
      "/api/v1/operational/cons/work-packages": [],
      "/api/v1/operational/cons/activities": [],
      "/api/v1/operational/cons/progress-reports": [],
      "/api/v1/operational/cons/progress-verifications": [],
      "/api/v1/operational/cons/delays": [],
      "/api/v1/operational/cons/boq-versions": [],
      "/api/v1/operational/cons/boq-lines": [],
      "/api/v1/operational/cons/project-budgets": [],
      "/api/v1/operational/cons/project-budget-lines": [],
      "/api/v1/organisation/legal-entities": [],
      "/api/v1/organisation/brands": [],
      "/api/v1/organisation/branches": [],
      "/api/v1/organisation/locations": [],
    };
    if (url.pathname in emptyCons) {
      res.end(JSON.stringify(emptyCons[url.pathname]));
      return;
    }

    res.statusCode = 404;
    res.end(JSON.stringify({ message: `unmocked ${req.method} ${url.pathname}` }));
  });
  await new Promise<void>((resolve) => backend.listen(4508, "127.0.0.1", resolve));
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

test("construction overview and sub-navigation", async ({ page }) => {
  await operatorLogin(page);
  await page.goto("/construction");
  await expect(page.getByTestId("cons-workspace-layout")).toBeVisible();
  await expect(page.getByTestId("cons-subnav")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Operational overview" })).toBeVisible();
  await page.getByTestId("cons-subnav").getByRole("link", { name: "Projects & sites", exact: true }).click();
  await expect(page).toHaveURL(/\/construction\/projects/);
  await expect(page.getByRole("heading", { level: 1, name: "Projects & sites" })).toBeVisible();
});