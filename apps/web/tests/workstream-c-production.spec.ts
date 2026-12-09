/**
 * Production PWA regression (real URLs). Requires BOMI_CUSTOMER_TEST_EMAIL/PASSWORD in env.
 * Not mock API — integration with live Vercel + Render.
 */
import { test, expect } from "@playwright/test";

const email = process.env.BOMI_CUSTOMER_TEST_EMAIL?.trim();
const password = process.env.BOMI_CUSTOMER_TEST_PASSWORD?.trim();

test.beforeEach(() => {
  test.skip(!email || !password, "BOMI_CUSTOMER_TEST_EMAIL/PASSWORD required");
});

async function customerLogin(page: import("@playwright/test").Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const tenantPicker = page.getByText("Choose the organisation for this session");
  if (await tenantPicker.isVisible({ timeout: 15_000 }).catch(() => false)) {
    await page
      .getByRole("button")
      .filter({ hasText: /Ltd|Tenant|Organisation|Assurance|BOMI/i })
      .first()
      .click();
  }
  await page.waitForURL((url) => url.pathname === "/", { timeout: 90_000 });
}

const journeys: { path: string; heading: string | RegExp }[] = [
  { path: "/workflow", heading: /Workforce and workflow/i },
  { path: "/onboarding", heading: "Business onboarding" },
  { path: "/procurement", heading: "Procurement" },
  { path: "/finance", heading: /Finance/i },
  { path: "/evidence", heading: "Evidence and audit" },
  { path: "/reporting", heading: "Reporting" },
  { path: "/finance/reconciliation", heading: "Finance reconciliation" },
  { path: "/food-and-beverage", heading: "Operational overview" },
  { path: "/food-and-beverage/catalogue", heading: "Catalogue" },
  { path: "/food-and-beverage/service", heading: /Service & orders/i },
  { path: "/food-and-beverage/kitchen", heading: /Kitchen/i },
  { path: "/hospitality", heading: "Operational overview" },
  { path: "/hospitality/accommodation", heading: "Rooms" },
  { path: "/hospitality/reservations", heading: "Reservations" },
  { path: "/hospitality/front-desk", heading: "Front desk" },
  { path: "/hospitality/housekeeping", heading: "Housekeeping" },
  { path: "/construction", heading: "Operational overview" },
  { path: "/construction/projects", heading: "Projects & sites" },
  { path: "/construction/field", heading: "Field progress" },
  { path: "/construction/commercial", heading: /Commercial/i },
  { path: "/intelligence", heading: "Recorded analyses" },
];

for (const { path, heading } of journeys) {
  test(`production journey loads ${path}`, async ({ page }) => {
    await customerLogin(page);
    const response = await page.goto(path, { waitUntil: "domcontentloaded", timeout: 90_000 });
    expect(response?.status(), `HTTP status for ${path}`).toBeLessThan(500);
    // Page title is h1; section/table titles often reuse the same wording as h2.
    await expect(
      page.getByRole("heading", {
        name: heading,
        level: 1,
        ...(typeof heading === "string" ? { exact: true } : {}),
      }),
    ).toBeVisible({ timeout: 60_000 });
    const body = await page.locator("body").innerText();
    expect(body).not.toMatch(/Internal Server Error|Application error/i);
  });
}

test("production F&B sub-navigation", async ({ page }) => {
  await customerLogin(page);
  await page.goto("/food-and-beverage", { waitUntil: "domcontentloaded", timeout: 90_000 });
  await expect(page.getByTestId("fb-subnav")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("fb-overview-orders")).toBeVisible();
});

test("production supplier search picker loads on procurement", async ({ page }) => {
  await customerLogin(page);
  await page.goto("/procurement", { waitUntil: "domcontentloaded", timeout: 90_000 });
  const orderForm = page.getByTestId("form-Create purchase order");
  if (await orderForm.isVisible({ timeout: 10_000 }).catch(() => false)) {
    const supplierSearch = orderForm.getByTestId("remote-picker-supplierId");
    await expect(supplierSearch).toBeVisible();
    await supplierSearch.fill("a");
    await expect(orderForm.getByText(/Searching|No matches/i).first()).toBeVisible({
      timeout: 30_000,
    });
  }
});