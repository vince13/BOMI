import { test, expect } from "@playwright/test";
import http from "node:http";

const tenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const business = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const evidenceId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const deniedId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeef";
const webOrigin = "http://127.0.0.1:3104";

let backend: http.Server;
let downloadIntentCalls = 0;

function fixtureUrl(scenario: string): string {
  return `${webOrigin}/api/test/evidence-download-fixture?scenario=${scenario}`;
}

test.beforeAll(async () => {
  backend = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    res.setHeader("content-type", "application/json");
    if (url.pathname === "/api/v1/tenants" && req.method === "GET") {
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
            code: "evidence.read",
            scope_type: "business",
            scope_id: business,
            source: "evidence_permission_grants",
          },
          {
            code: "evidence.download",
            scope_type: "business",
            scope_id: business,
            source: "evidence_permission_grants",
          },
        ]),
      );
      return;
    }
    if (url.pathname === "/api/v1/evidence/capabilities") {
      res.end(JSON.stringify({ r2Configured: true, uploadSupported: true }));
      return;
    }
    if (url.pathname === "/api/v1/evidence/objects" && req.method === "GET") {
      res.end(
        JSON.stringify([
          {
            id: evidenceId,
            object_key: `${tenant}/evidence/${evidenceId}/pilot-receipt.pdf`,
            content_type: "application/pdf",
            byte_size: 32,
            checksum_sha256: "abc",
            scope_type: "business",
            scope_id: business,
            created_at: "2026-12-09T00:00:00.000Z",
            storage_provider: "cloudflare_r2",
            bucket: "private",
          },
        ]),
      );
      return;
    }
    if (
      url.pathname === `/api/v1/evidence/objects/${evidenceId}` ||
      url.pathname === `/api/v1/evidence/objects/${deniedId}`
    ) {
      const id = url.pathname.split("/")[4];
      res.end(
        JSON.stringify({
          id,
          object_key: `${tenant}/evidence/${id}/pilot-receipt.pdf`,
          content_type: "application/pdf",
          byte_size: 32,
          checksum_sha256: "abc",
          scope_type: "business",
          scope_id: business,
          created_at: "2026-12-09T00:00:00.000Z",
          storage_provider: "cloudflare_r2",
          bucket: "private",
        }),
      );
      return;
    }
    if (
      url.pathname === `/api/v1/evidence/objects/${evidenceId}/annotations` ||
      url.pathname === `/api/v1/evidence/objects/${deniedId}/annotations`
    ) {
      res.end(JSON.stringify([]));
      return;
    }
    if (url.pathname.endsWith("/download-intent")) {
      const id = url.pathname.split("/")[4];
      if (id === deniedId) {
        res.statusCode = 403;
        res.end(JSON.stringify({ code: "evidence_access_not_granted", message: "Permission is not granted." }));
        return;
      }
      downloadIntentCalls += 1;
      const mode = req.headers["x-mock-r2-mode"];
      let scenario = "ok";
      if (mode === "missing") scenario = "missing";
      if (mode === "expired-once") scenario = downloadIntentCalls === 1 ? "expired-once" : "ok";
      res.end(JSON.stringify({ url: fixtureUrl(scenario), expiresInSeconds: 120 }));
      return;
    }
    if (
      url.pathname === "/api/v1/audit/events" ||
      url.pathname === "/api/v1/workforce/members" ||
      url.pathname === "/api/v1/organisation/brands" ||
      url.pathname === "/api/v1/organisation/branches" ||
      url.pathname === "/api/v1/organisation/locations" ||
      url.pathname === "/api/v1/organisation/legal-entities"
    ) {
      res.end("[]");
      return;
    }
    if (url.pathname === "/api/v1/organisation/businesses") {
      res.end(JSON.stringify([{ id: business, name: "Assurance Legal Ltd" }]));
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ message: "not mocked" }));
  });
  await new Promise<void>((resolve) => backend.listen(4502, "127.0.0.1", resolve));
});

test.afterAll(async () => {
  await new Promise<void>((resolve, reject) => backend.close((e) => (e ? reject(e) : resolve())));
});

async function operatorLogin(page: import("@playwright/test").Page) {
  await page.goto("/login?mode=operator");
  await page.getByLabel("Authorised tenant UUID").fill(tenant);
  await page.getByLabel("Bearer access token").fill("disposable-test-token");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((u) => u.pathname === "/");
}

test("successful evidence download via presigned intent", async ({ page }) => {
  downloadIntentCalls = 0;
  await operatorLogin(page);
  await page.goto("/evidence");
  await expect(page.getByTestId("evidence-record-list")).toBeVisible();
  await page.getByTestId(`evidence-download-${evidenceId}`).click();
  await expect(page.getByTestId("evidence-download-success")).toBeVisible({ timeout: 15_000 });
});

test("permission denial on download intent", async ({ page }) => {
  await operatorLogin(page);
  await page.goto(`/evidence/${deniedId}`);
  await page.getByTestId(`evidence-download-${deniedId}`).click();
  await expect(page.getByTestId("evidence-download-error")).toBeVisible();
  await expect(page.getByTestId("evidence-download-error")).toContainText("evidence.read");
});

test("expired presigned URL retries with a fresh intent", async ({ page, context }) => {
  downloadIntentCalls = 0;
  await context.setExtraHTTPHeaders({ "x-mock-r2-mode": "expired-once" });
  await operatorLogin(page);
  await page.goto("/evidence");
  await page.getByTestId(`evidence-download-${evidenceId}`).click();
  await expect(page.getByTestId("evidence-download-success")).toBeVisible({ timeout: 15_000 });
  expect(downloadIntentCalls).toBeGreaterThanOrEqual(2);
});

test("missing object shows unavailable message", async ({ page, context }) => {
  await context.setExtraHTTPHeaders({ "x-mock-r2-mode": "missing" });
  await operatorLogin(page);
  await page.goto("/evidence");
  await page.getByTestId(`evidence-download-${evidenceId}`).click();
  await expect(page.getByTestId("evidence-download-error")).toContainText("missing");
});

test("unauthenticated evidence route redirects to sign-in", async ({ page }) => {
  await page.goto("/evidence");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Sign in to BOMI" })).toBeVisible();
});