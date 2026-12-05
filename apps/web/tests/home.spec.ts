import { expect, test } from "@playwright/test";

test("operational shell preserves the proposition and shows no fabricated operating figures", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Owner workspace" })).toBeVisible();
  await expect(
    page.getByText(
      "You own the business. BOMI provides the management infrastructure to operate it.",
    ),
  ).toBeVisible();
  await expect(page.getByText("₦")).toHaveCount(0);
  await expect(page.getByText(/revenue/i)).toHaveCount(0);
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
