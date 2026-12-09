/**
 * PWA UI contract tests (mock API). Integration truth: apps/server/test/c-pkg-06-reporting-http-database.spec.ts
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
          {
            code: "reporting.read",
            scope_type: "business",
            scope_id: business,
            source: "reporting_permission_grants",
          },
          {
            code: "finance.read",
            scope_type: "business",
            scope_id: business,
            source: "finance_permission_grants",
          },
        ]),
      );
      return;
    }
    if (url.pathname === "/api/v1/organisation/businesses") {
      res.end(JSON.stringify([{ id: business, name: "Local business", status: "active" }]));
      return;
    }
    if (url.pathname === "/api/v1/operational/reporting/operational-summary") {
      res.end(
        JSON.stringify({
          scope: { type: "business", id: business },
          period: { start: "2026-01-01", end: "2026-12-31" },
          metrics: {
            invoiceCount: { status: "ok", value: 2 },
            workflowSubmittedTasks: { status: "unavailable", reason: "permission_denied" },
          },
        }),
      );
      return;
    }
    if (url.pathname === "/api/v1/operational/reporting/finance-reconciliation") {
      res.end(
        JSON.stringify({
          scope: { type: "business", id: business },
          period: { start: "2026-01-01", end: "2026-12-31" },
          criteria: { invoiceSettlement: "finance_payments matched to invoices" },
          invoices: [],
          ledgerAccounts: [],
          journalActivity: { postedJournalCount: "0", journalLineCount: "0" },
        }),
      );
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ message: "not found" }));
  });
  await new Promise<void>((resolve) => backend.listen(4504, "127.0.0.1", resolve));
});

test.afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    backend.close((err) => (err ? reject(err) : resolve())),
  );
});

async function operatorLogin(page: import("@playwright/test").Page) {
  await page.goto("/login?mode=operator");
  await page.getByLabel("Authorised tenant UUID").fill(tenant);
  await page.getByLabel("Bearer access token").fill("disposable-test-token");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((u) => u.pathname === "/", { timeout: 90_000 });
}

test("reporting workspace shows KPI cards and unavailable labels", async ({ page }) => {
  await operatorLogin(page);
  await page.goto(`/reporting?scopeType=business&scopeId=${business}`);
  await expect(page.getByRole("heading", { name: "Reporting" })).toBeVisible();
  await expect(page.getByText("Invoices recorded")).toBeVisible();
  await expect(page.getByText("Submitted workflow tasks")).toBeVisible();
  await expect(page.getByText("Unavailable (permission_denied)")).toBeVisible();
});

test("finance reconciliation page loads read-only summary", async ({ page }) => {
  await operatorLogin(page);
  await page.goto(`/finance/reconciliation?scopeType=business&scopeId=${business}`);
  await expect(page.getByRole("heading", { name: "Finance reconciliation" })).toBeVisible();
  await expect(page.getByText("Invoice settlement")).toBeVisible();
});