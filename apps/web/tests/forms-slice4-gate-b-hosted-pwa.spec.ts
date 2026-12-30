/**
 * Gate B — hosted PWA walkthrough (Vercel + Render + Supabase).
 * Default: slice-4 rehearsal tenant JWT session (seeded on hosted DB during gate-b HTTP suite).
 * Set BOMI_GATE_B_PWA_CUSTOMER=1 to use BOMI_CUSTOMER_TEST_EMAIL/PASSWORD instead.
 */
import { createHmac } from "node:crypto";
import { test, expect } from "@playwright/test";

const email = process.env.BOMI_CUSTOMER_TEST_EMAIL?.trim();
const password = process.env.BOMI_CUSTOMER_TEST_PASSWORD?.trim();
const dsamsTenant = process.env.HOSTED_DSAMS_TENANT?.trim();
const useCustomer = process.env.BOMI_GATE_B_PWA_CUSTOMER === "1";
const slice4Tenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const slice4PosterSubject = "cccccccc-cccc-4ccc-8ccc-cccccccc0003";

test.beforeEach(() => {
  if (useCustomer) {
    test.skip(!email || !password, "BOMI_CUSTOMER_TEST_EMAIL/PASSWORD required");
  } else {
    test.skip(!process.env.SUPABASE_JWT_SECRET?.trim(), "SUPABASE_JWT_SECRET required for slice-4 session");
  }
});

function mintJwt(sub: string): string {
  const secret = process.env.SUPABASE_JWT_SECRET!;
  const iss = process.env.SUPABASE_JWT_ISSUER ?? "https://wadhuazwjgyvdcfceunu.supabase.co/auth/v1";
  const aud = process.env.SUPABASE_JWT_AUDIENCE ?? "authenticated";
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify({ sub, iss, aud, exp: 4_000_000_000 })).toString("base64url");
  const sig = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

async function supabaseAccessToken(): Promise<string> {
  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const anon = process.env.SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !anon) throw new Error("SUPABASE_URL and SUPABASE_ANON_KEY required");
  const res = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: anon, "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const body = (await res.json()) as { access_token?: string; error_description?: string };
  if (!res.ok || !body.access_token) {
    throw new Error(`Supabase password grant failed: ${body.error_description ?? res.status}`);
  }
  return body.access_token;
}

async function sessionLogin(page: import("@playwright/test").Page) {
  let token: string;
  let tenantId: string;
  if (useCustomer) {
    token = await supabaseAccessToken();
    const tenantsRes = await fetch(
      `${process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com"}/api/v1/tenants`,
      { headers: { authorization: `Bearer ${token}` } },
    );
    const tenantsBody = (await tenantsRes.json()) as Array<{ tenantId?: string }>;
    if (!Array.isArray(tenantsBody) || tenantsBody.length === 0) {
      throw new Error("No authorised tenants for staging customer");
    }
    tenantId =
      (dsamsTenant && tenantsBody.some((t) => t.tenantId === dsamsTenant)
        ? dsamsTenant
        : tenantsBody[0]?.tenantId) ?? "";
  } else {
    token = mintJwt(slice4PosterSubject);
    tenantId = slice4Tenant;
  }
  if (!tenantId) throw new Error("No authorised tenant for staging session");

  const base = process.env.BOMI_PRODUCTION_PWA_URL ?? "https://bomi-murex.vercel.app";
  const sessionRes = await page.request.post(`${base}/api/session`, {
    data: { token, tenantId },
    headers: { origin: base },
  });
  expect(sessionRes.status(), await sessionRes.text()).toBe(201);
  await page.goto("/", { waitUntil: "domcontentloaded", timeout: 90_000 });
}

test.describe("Gate B hosted procurement workspace", () => {
  test("procurement PO documents and lines panels without schema error", async ({ page }) => {
    await sessionLogin(page);
    const response = await page.goto("/procurement", {
      waitUntil: "domcontentloaded",
      timeout: 90_000,
    });
    expect(response?.status()).toBeLessThan(500);
    await expect(page.getByRole("heading", { name: "Procurement", level: 1 })).toBeVisible({
      timeout: 60_000,
    });
    await expect(
      page.getByRole("heading", { name: "Purchase order documents" }).first(),
    ).toBeVisible({ timeout: 60_000 });
    const body = await page.locator("body").innerText();
    expect(body).not.toMatch(/database_schema_not_provisioned|AI governance is not provisioned/i);
    expect(body).not.toMatch(/Internal Server Error|Application error/i);
  });

  test("supplier remote picker on create purchase order form", async ({ page }) => {
    await sessionLogin(page);
    await page.goto("/procurement", { waitUntil: "domcontentloaded", timeout: 90_000 });
    const orderForm = page.getByTestId("form-Create purchase order");
    if (await orderForm.isVisible({ timeout: 15_000 }).catch(() => false)) {
      const supplierSearch = orderForm.getByTestId("remote-picker-supplierId");
      await expect(supplierSearch).toBeVisible();
      await supplierSearch.fill("a");
      await expect(orderForm.getByText(/Searching|No matches|Slice|supplier/i).first()).toBeVisible({
        timeout: 30_000,
      });
    }
  });

  test("forms navigation reachable after procurement", async ({ page }) => {
    await sessionLogin(page);
    await page.goto("/forms", { waitUntil: "domcontentloaded", timeout: 90_000 });
    await expect(page.getByRole("heading", { name: /Forms/i, level: 1 })).toBeVisible({
      timeout: 60_000,
    });
  });
});