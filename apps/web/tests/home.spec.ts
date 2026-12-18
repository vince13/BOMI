import { expect, test } from "@playwright/test";

test("unauthenticated visitors are sent to login (no silent app access)", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
});

test("web health route is not a business report", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBeTruthy();
  expect(await response.json()).toEqual({
    status: "ok",
    service: "bomi-web",
    packageId: "BOMI-IMPL-001",
  });
});
