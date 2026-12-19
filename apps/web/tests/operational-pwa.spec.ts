import { test, expect } from "@playwright/test";
import http from "node:http";
const tenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const business = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const user = "44444444-4444-4444-8444-444444444444";
let backend: http.Server;
let captured: { body?: Record<string, unknown>; authorization?: string; tenant?: string };
test.beforeAll(async () => {
  backend = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:4499`);
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const body = chunks.length
      ? (JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>)
      : {};
    res.setHeader("content-type", "application/json");
    if (url.pathname === "/api/v1/tenants" && req.method === "GET") {
      res.end(JSON.stringify([{ tenantId: tenant }]));
      return;
    }
    if (url.pathname === "/api/v1/auth/session" && req.method === "GET") {
      res.end(JSON.stringify({ userAccountId: user, tenantId: tenant }));
      return;
    }
    if (url.pathname === "/api/v1/operational/effective-permissions") {
      res.end(
        JSON.stringify([
          {
            code: "workflow.submit",
            scope_type: "business",
            scope_id: business,
            source: "workflow_permission_grants",
          },
          {
            code: "workflow.delegate",
            scope_type: "business",
            scope_id: business,
            source: "workflow_permission_grants",
          },
          {
            code: "workflow.read",
            scope_type: "business",
            scope_id: business,
            source: "workflow_permission_grants",
          },
        ]),
      );
      return;
    }
    if (url.pathname === "/api/v1/organisation/businesses") {
      res.end(JSON.stringify([{ id: business, name: "Local business", status: "active" }]));
      return;
    }
    if (url.pathname === "/api/v1/workflow/tasks" && req.method === "GET") {
      res.end("[]");
      return;
    }
    if (url.pathname === "/api/v1/workflow/escalations") {
      res.end("[]");
      return;
    }
    if (url.pathname === "/api/v1/workflow/tasks" && req.method === "POST") {
      captured = {
        body,
        authorization: req.headers.authorization,
        tenant:
          typeof req.headers["x-tenant-id"] === "string" ? req.headers["x-tenant-id"] : undefined,
      };
      res.statusCode = 201;
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    if (url.pathname === "/api/v1/workforce/members") {
      res.end(
        JSON.stringify([
          { id: "22222222-2222-4222-8222-222222222222", legal_name: "Reviewer User" },
        ]),
      );
      return;
    }
    if (url.pathname === "/api/v1/operational/permissions/workflow-catalogue") {
      res.end(
        JSON.stringify([{ id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", code: "workflow.approve" }]),
      );
      return;
    }
    if (url.pathname === "/api/v1/operational/workflow/active-grants") {
      res.end(JSON.stringify([]));
      return;
    }
    if (url.pathname === "/api/bomi/workflow/delegations" && req.method === "POST") {
      res.statusCode = 201;
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    if (
      url.pathname === "/api/v1/operational/workflow/decisions" ||
      url.pathname === "/api/v1/workflow/delegations" ||
      url.pathname === "/api/v1/organisation/legal-entities" ||
      url.pathname === "/api/v1/organisation/brands" ||
      url.pathname === "/api/v1/organisation/branches" ||
      url.pathname === "/api/v1/organisation/locations"
    ) {
      res.end("[]");
      return;
    }
    res.statusCode = 403;
    res.end(JSON.stringify({ code: "permission_denied", message: "Permission is not granted." }));
  });
  await new Promise<void>((resolve) => backend.listen(4499, "127.0.0.1", resolve));
});
test.afterAll(async () => {
  await new Promise<void>((resolve) => backend.close(() => resolve()));
});
test("authorised PWA session + proxy + existing strict workflow contract; no client identity injection", async ({
  page,
  context,
}) => {
  await page.goto("/login?mode=operator");
  await expect(page.getByRole("heading", { name: "Operator assurance" })).toBeVisible();
  await page.getByLabel("Authorised tenant UUID").fill(tenant);
  await page.getByLabel("Bearer access token").fill("disposable-test-token");
  const sessionPromise = page.waitForResponse(
    (response) => response.url().endsWith("/api/session") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const sessionResponse = await sessionPromise;
  expect(sessionResponse.status()).toBe(201);
  await page.waitForURL((url) => url.pathname === "/");
  const cookies = await context.cookies();
  expect(cookies.find((cookie) => cookie.name === "bomi_access_token")?.httpOnly).toBe(true);
  expect(await page.locator("body").innerText()).not.toContain("disposable-test-token");
  await page.goto("/workflow");
  const form = page.getByTestId("form-Submit task");
  await expect(form).toBeVisible();
  await form.getByLabel("Task title").fill("Check daily service");
  await form.getByRole("button", { name: "Submit task", exact: true }).click();
  await expect(form.getByTestId("form-success")).toBeVisible();
  expect(captured?.body).toMatchObject({
    title: "Check daily service",
    scopeType: "business",
    scopeId: business,
  });
  expect(captured?.body).not.toHaveProperty("tenantId");
  expect(captured?.body).not.toHaveProperty("submittedBy");
  expect(captured?.body).not.toHaveProperty("ownerUserAccountId");
  expect(captured?.body).not.toHaveProperty("actor");
  expect(captured?.body).not.toHaveProperty("role");
  expect(captured?.authorization).toBe("Bearer disposable-test-token");
  expect(captured?.tenant).toBe(tenant);
});
test("workflow delegation form visible when workflow.delegate is granted", async ({ page }) => {
  await page.goto("/login?mode=operator");
  await expect(page.getByRole("heading", { name: "Operator assurance" })).toBeVisible();
  await page.getByLabel("Authorised tenant UUID").fill(tenant);
  await page.getByLabel("Bearer access token").fill("disposable-test-token");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await page.goto("/workflow");
  await page.getByTestId("create-delegations").click();
  await expect(page.getByRole("heading", { name: "Delegate workflow permission" })).toBeVisible();
  await expect(page.getByPlaceholder("Search by name…").nth(1)).toBeVisible();
});

test("unauthenticated workflow route redirects to sign-in without inventing forms", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workflow");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Sign in to BOMI" })).toBeVisible();
  await expect(page.getByTestId("form-Submit task")).toHaveCount(0);
});
