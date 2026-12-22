/**
 * M6.07 – Production PWA: M6 write forms visible after customer login.
 * Requires BOMI_CUSTOMER_TEST_EMAIL/PASSWORD (provisioned D Sams member).
 */
import { test, expect } from "@playwright/test";

const email = process.env.BOMI_CUSTOMER_TEST_EMAIL?.trim();
const password = process.env.BOMI_CUSTOMER_TEST_PASSWORD?.trim();
const dsamsTenant = process.env.HOSTED_DSAMS_TENANT?.trim();

test.beforeEach(() => {
  test.skip(!email || !password, "BOMI_CUSTOMER_TEST_EMAIL/PASSWORD required");
});

async function customerLogin(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  const notProvisioned = page.getByText(
    /no BOMI membership|not linked|provisioned by your organisation/i,
  );
  if (await notProvisioned.isVisible({ timeout: 8_000 }).catch(() => false)) {
    throw new Error(
      "Customer has Supabase login but no D Sams membership – run: pnpm m6:provision-customer-dsams (and set BOMI_DSAMS_CUSTOMER_TEST_* in .env.local)",
    );
  }

  const tenantPicker = page.getByText("Choose the organisation for this session");
  if (await tenantPicker.isVisible({ timeout: 20_000 }).catch(() => false)) {
    if (dsamsTenant) {
      const byId = page.getByTestId(`tenant-choice-${dsamsTenant}`);
      if (await byId.isVisible({ timeout: 3_000 }).catch(() => false)) {
        await byId.click();
      } else {
        const named = page.getByRole("button").filter({ hasText: /Oven|Sams|Table/i });
        if ((await named.count()) === 0) {
          throw new Error(
            `D Sams tenant ${dsamsTenant} not in picker – set BOMI_CUSTOMER_TEST_* to a user with D Sams membership`,
          );
        }
        await named.first().click();
      }
    } else {
      await page
        .getByRole("button")
        .filter({ hasText: /Oven|Sams|Table/i })
        .first()
        .click();
    }
  }

  await page.waitForURL((url) => url.pathname === "/", { timeout: 90_000 });

  if (dsamsTenant) {
    const tenantLabel = page.getByTestId("session-tenant-label");
    if (await tenantLabel.isVisible({ timeout: 5_000 }).catch(() => false)) {
      await expect(tenantLabel).not.toHaveText(/Hosted Assurance/i);
    } else {
      await expect(page.getByRole("banner")).not.toContainText(/Hosted Assurance Legal/i);
    }
  }
}

const m6Forms: { path: string; testId: string }[] = [
  { path: "/finance", testId: "form-record-payment" },
  { path: "/inventory", testId: "form-inventory-count" },
  { path: "/procurement", testId: "form-procurement-invoice-match" },
  { path: "/reporting", testId: "form-record-exception" },
];

for (const { path, testId } of m6Forms) {
  test(`M6 form visible ${testId} on ${path}`, async ({ page }) => {
    await customerLogin(page);
    await page.goto(path, { waitUntil: "domcontentloaded", timeout: 90_000 });
    if (path === "/reporting") {
      await page.getByRole("button", { name: "Add exception" }).click();
    }
    if (path === "/finance") {
      await page.getByLabel("Payments").getByRole("button", { name: "Record payment" }).click();
    }
    await expect(page.getByTestId(testId)).toBeVisible({ timeout: 60_000 });
  });
}

test("M6 finance reconciliation panels load", async ({ page }) => {
  await customerLogin(page);
  const businessId =
    process.env.HOSTED_DSAMS_BUSINESS_ID?.trim() ?? "4f7342ef-3379-48dc-94df-ec7c6329c752";
  await page.goto(
    `/finance/reconciliation?scopeType=business&scopeId=${businessId}&periodStart=2020-01-01&periodEnd=2035-12-31`,
    { waitUntil: "domcontentloaded", timeout: 90_000 },
  );
  await expect(
    page.getByRole("heading", { name: "Finance reconciliation", level: 1 }),
  ).toBeVisible();
  await expect(page.getByTestId("reconciliation-invoices")).toBeVisible({ timeout: 60_000 });
});
