/**
 * Integrated Forms slice 4 UI (real API required on BOMI_API_URL / FORMS_SLICE4_API_PORT).
 * Started by scripts/database/run-forms-canonical-posting-verification.mjs — not a mock-API test.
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
const screenshotDir =
  process.env.FORMS_SLICE4_SCREENSHOT_DIR ??
  path.resolve(process.cwd(), "../../docs/implementation/frontend-screenshots/forms-slice4");
const apiBase = `http://127.0.0.1:${process.env.FORMS_SLICE4_API_PORT ?? "4524"}`;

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

test.beforeAll(async () => {
  await mkdir(screenshotDir, { recursive: true });
});

test.describe("slice 4 integrated purchase order UX", () => {
  test("captures PO workbench and procurement linkage screens", async ({ page }, testInfo) => {
    const suffix = testInfo.project.name;
    const submitter = token("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01");
    const created = await apiJson("POST", "/api/v1/forms", submitter, {
      templateCode: "purchase_order",
      scopeType: "business",
      scopeId: business,
      data: {
        supplierId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaa101",
        orderDate: "2026-12-20",
        items: [
          {
            itemId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaa102",
            description: "Rice",
            qty: "5",
            unitCost: "100",
            lineTotal: "500",
          },
          {
            itemId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaa103",
            description: "Beans",
            qty: "3",
            unitCost: "100",
            lineTotal: "300",
          },
        ],
        subtotal: "800",
        total: "800",
        currency: "NGN",
      },
      totals: { subtotal: 800, total: 800, currency: "NGN" },
    });
    expect(created.status).toBe(201);
    const formId = String(created.json.id);

    const webBase = `http://127.0.0.1:${process.env.FORMS_SLICE4_WEB_PORT ?? "3124"}`;
    const sessionRes = await page.request.post(`${webBase}/api/session`, {
      data: { token: submitter, tenantId: tenant },
      headers: { origin: webBase },
    });
    expect(sessionRes.status(), await sessionRes.text()).toBe(201);
    await page.goto(`/forms/${formId}`);
    await expect(page.getByLabel(/^Supplier/).first()).toBeVisible();
    await page.screenshot({ path: path.join(screenshotDir, `po-workbench-${suffix}.png`), fullPage: true });

    await page.goto("/procurement");
    await expect(page.getByRole("heading", { name: "Purchase order documents" }).first()).toBeVisible();
    await page.screenshot({ path: path.join(screenshotDir, `procurement-documents-${suffix}.png`), fullPage: true });

    const posted = await apiJson("GET", `/api/v1/forms/${formId}`, submitter);
    expect(posted.status).toBe(200);
    await page.goto(`/forms/${formId}`);
    await page.screenshot({ path: path.join(screenshotDir, `form-detail-${suffix}.png`), fullPage: true });
  });
});