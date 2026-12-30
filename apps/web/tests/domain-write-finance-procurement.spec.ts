/**
 * PWA UI contract tests (mock API). Integration truth: apps/server/test/c-ux-04-domain-write-http-database.spec.ts
 */
import { test, expect } from "@playwright/test";
import http from "node:http";

const tenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const business = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const accountA = "11111111-1111-4111-8111-111111111111";
const accountB = "22222222-2222-4222-8222-222222222222";

let backend: http.Server;
const captured: { supplier?: Record<string, unknown>; journal?: Record<string, unknown> } = {};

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
          { code: "finance.manage_accounts", scope_type: "business", scope_id: business, source: "g" },
          { code: "finance.post", scope_type: "business", scope_id: business, source: "g" },
          { code: "procurement.manage_suppliers", scope_type: "business", scope_id: business, source: "g" },
          { code: "finance.read", scope_type: "business", scope_id: business, source: "g" },
        ]),
      );
      return;
    }
    if (url.pathname === "/api/v1/organisation/businesses") {
      res.end(JSON.stringify([{ id: business, name: "Assurance Business", status: "active" }]));
      return;
    }
    const emptyLists = [
      "/api/v1/operational/finance/ledger-accounts",
      "/api/v1/operational/finance/journals",
      "/api/v1/operational/finance/journal-lines",
      "/api/v1/operational/finance/invoices",
      "/api/v1/operational/finance/payments",
      "/api/v1/operational/finance/budgets",
      "/api/v1/operational/finance/commitments",
      "/api/v1/evidence/objects",
      "/api/v1/operational/procurement/suppliers",
      "/api/v1/operational/procurement/requisitions",
      "/api/v1/operational/procurement/orders",
      "/api/v1/operational/procurement/receipts",
      "/api/v1/operational/procurement/invoice-matches",
      "/api/v1/operational/inventory/items",
      "/api/v1/operational/inventory/locations",
      "/api/v1/organisation/legal-entities",
      "/api/v1/organisation/brands",
      "/api/v1/organisation/branches",
      "/api/v1/organisation/locations",
    ];
    if (emptyLists.includes(url.pathname)) {
      if (url.pathname === "/api/v1/operational/finance/ledger-accounts") {
        res.end(
          JSON.stringify([
            { id: accountA, code: "CASH", name: "Cash", account_type: "asset" },
            { id: accountB, code: "REV", name: "Revenue", account_type: "income" },
          ]),
        );
        return;
      }
      res.end("[]");
      return;
    }
    if (
      url.pathname === "/api/v1/business-control/procurement/suppliers" &&
      req.method === "POST"
    ) {
      captured.supplier = body;
      res.statusCode = 201;
      res.end(JSON.stringify({ id: "supplier-1", ok: true }));
      return;
    }
    if (url.pathname === "/api/v1/business-control/finance/journals" && req.method === "POST") {
      captured.journal = body;
      res.statusCode = 201;
      res.end(JSON.stringify({ ok: true, journalId: "journal-1" }));
      return;
    }
    res.statusCode = 403;
    res.end(JSON.stringify({ code: "permission_denied", message: "Permission is not granted." }));
  });
  await new Promise<void>((resolve) => backend.listen(4503, "127.0.0.1", resolve));
});

test.afterAll(async () => {
  await new Promise<void>((resolve, reject) => backend.close((e) => (e ? reject(e) : resolve())));
});

async function operatorLogin(page: import("@playwright/test").Page) {
  await page.goto("/login?mode=operator");
  await page.getByLabel("Authorised tenant UUID").fill(tenant);
  await page.getByLabel("Bearer access token").fill("disposable-test-token");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((u) => u.pathname === "/", { timeout: 90_000 });
}

test("finance journal write through PWA proxy", async ({ page }) => {
  await operatorLogin(page);
  await page.goto("/finance");
  const form = page.getByTestId("form-Post balanced journal");
  await expect(form).toBeVisible();
  await form.getByLabel("Currency").fill("USD");
  await form.getByLabel("Amount").fill("10");
  const debitPicker = form.getByTestId("remote-picker-debitAccountId");
  await debitPicker.fill("Cash");
  await form
    .getByRole("listbox", { name: "Debit account options" })
    .getByRole("option", { name: /Cash/ })
    .click({ timeout: 90_000 });
  const creditPicker = form.getByTestId("remote-picker-creditAccountId");
  await creditPicker.fill("Revenue");
  await form
    .getByRole("listbox", { name: "Credit account options" })
    .getByRole("option", { name: /Revenue/ })
    .click({ timeout: 90_000 });
  await form.getByRole("button", { name: "Submit balanced entry", exact: true }).click();
  await expect(form.getByRole("button", { name: "Submit balanced entry", exact: true })).toBeEnabled({
    timeout: 90_000,
  });
  await expect(form.getByTestId("form-success")).toBeVisible();
  expect(captured.journal).toMatchObject({
    currencyCode: "USD",
    scopeType: "business",
    scopeId: business,
  });
});

test("procurement supplier write through PWA proxy", async ({ page }) => {
  await operatorLogin(page);
  await page.goto("/procurement");
  const form = page.getByTestId("form-Add supplier");
  await expect(form).toBeVisible();
  await form.getByLabel("Supplier name").fill("Pilot Mills Ltd");
  await form.getByLabel("Phone", { exact: true }).fill("08005556666");
  await form.getByLabel("Address", { exact: true }).fill("6 Mill Road");
  await form.getByLabel("Account number", { exact: true }).fill("6677889900");
  await form.getByLabel("Bank", { exact: true }).fill("Mill Bank");
  await form.getByRole("button", { name: "Add supplier", exact: true }).click();
  await expect(form.getByRole("button", { name: "Add supplier", exact: true })).toBeEnabled({
    timeout: 90_000,
  });
  await expect(form.getByTestId("form-success")).toBeVisible();
  expect(captured.supplier).toMatchObject({ name: "Pilot Mills Ltd", scopeType: "business" });
});