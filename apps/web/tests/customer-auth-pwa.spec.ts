import { test, expect } from "@playwright/test";

const tenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

test("customer sign-in lists business names, opens session, and proxy stays authenticated", async ({
  page,
  context,
}) => {
  await page.goto("/login");
  await expect(page.getByText(/Self-service registration is not available/i)).toBeVisible();
  await page.getByLabel("Email").fill("customer@example.com");
  await page.getByLabel("Password").fill("correct-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Choose the organisation for this session")).toBeVisible();
  await expect(page.getByRole("button", { name: "Assurance Legal Ltd" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Second Organisation Ltd" })).toBeVisible();
  await expect(page.getByText(tenant)).toHaveCount(0);
  await page.getByRole("button", { name: "Assurance Legal Ltd" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  const cookies = await context.cookies();
  expect(cookies.find((c) => c.name === "bomi_access_token")?.httpOnly).toBe(true);
  const proxy = await page.request.get("/api/bomi/operational/effective-permissions");
  expect(proxy.ok()).toBeTruthy();
});

test("unauthenticated proxy receives 401", async ({ request }) => {
  const response = await request.get("/api/bomi/organisation/legal-entities");
  expect(response.status()).toBe(401);
  expect((await response.json()) as { code: string }).toMatchObject({ code: "unauthenticated" });
});

test("customer login rejects tenant the API refuses to authorise", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("customer@example.com");
  await page.getByLabel("Password").fill("correct-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Second Organisation Ltd" })).toBeVisible();
  await page.getByRole("button", { name: "Second Organisation Ltd" }).click();
  await expect(page.getByText("Authorised session could not be established.")).toBeVisible();
});