import { test, expect } from "@playwright/test";

const email = process.env.BOMI_CUSTOMER_TEST_EMAIL?.trim();
const password = process.env.BOMI_CUSTOMER_TEST_PASSWORD?.trim();
const wrongPassword = process.env.BOMI_CUSTOMER_TEST_WRONG_PASSWORD?.trim() ?? "wrong-password-not-used";
const unprovisionedEmail = process.env.BOMI_CUSTOMER_UNPROVISIONED_EMAIL?.trim();
const unprovisionedPassword = process.env.BOMI_CUSTOMER_UNPROVISIONED_PASSWORD?.trim();

test.beforeEach(() => {
  test.skip(!email || !password, "BOMI_CUSTOMER_TEST_EMAIL/PASSWORD required for production acceptance");
});

test("production login enables customer panel", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
  await expect(page.getByText(/Email sign-in not enabled/i)).toHaveCount(0);
});

test("provisioned customer: named tenants, session, authenticated proxy", async ({ page, context }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  const tenantPicker = page.getByText("Choose the organisation for this session");
  if (await tenantPicker.isVisible().catch(() => false)) {
    const firstTenant = page.getByRole("button").filter({ hasText: /Ltd|Tenant|Organisation/i }).first();
    await firstTenant.click();
  }
  await page.waitForURL((url) => url.pathname === "/", { timeout: 60_000 });
  const cookies = await context.cookies();
  expect(cookies.find((c) => c.name === "bomi_access_token")?.httpOnly).toBe(true);
  const proxy = await page.request.get("/api/bomi/operational/effective-permissions");
  expect(proxy.status()).toBeLessThan(500);
  expect(proxy.status()).not.toBe(401);
});

test("unauthenticated proxy receives 401", async ({ request }) => {
  const response = await request.get("/api/bomi/organisation/legal-entities");
  expect(response.status()).toBe(401);
});

test("registration remains disabled", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Register" })).toBeVisible();
  await expect(page.getByText("Registration is not enabled.")).toBeVisible();
});

test("unprovisioned account rejected when configured", async ({ page }) => {
  test.skip(!unprovisionedEmail || !unprovisionedPassword, "BOMI_CUSTOMER_UNPROVISIONED_* not set");
  await page.goto("/login");
  await page.getByLabel("Email").fill(unprovisionedEmail!);
  await page.getByLabel("Password").fill(unprovisionedPassword!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText(/not linked|provisioned|administrator/i)).toBeVisible();
});