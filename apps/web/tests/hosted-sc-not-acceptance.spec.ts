/**
 * SC-NOT H5b final acceptance — hosted Vercel operator Notifications workspace.
 * Requires: SUPABASE_JWT_SECRET, SUPABASE_JWT_ISSUER, SUPABASE_JWT_AUDIENCE (from .env.local via playwright env).
 * Env overrides: BOMI_WEB_URL, HOSTED_SC_NOT_TENANT, HOSTED_SC_NOT_OPERATOR_SUBJECT, HOSTED_SC_NOT_STOREFRONT_ID
 */
import { test, expect } from "@playwright/test";
import { createHmac } from "node:crypto";

const tenantId =
  process.env.HOSTED_SC_NOT_TENANT?.trim() ?? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const operatorSubject =
  process.env.HOSTED_SC_NOT_OPERATOR_SUBJECT?.trim() ?? "33333333-3333-4333-8333-333333333333";
const storefrontId =
  process.env.HOSTED_SC_NOT_STOREFRONT_ID?.trim() ?? "82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3";

function mintJwt(subject: string): string {
  const secret = process.env.SUPABASE_JWT_SECRET?.trim();
  const issuer = process.env.SUPABASE_JWT_ISSUER ?? "";
  const audience = process.env.SUPABASE_JWT_AUDIENCE ?? "authenticated";
  if (!secret) throw new Error("SUPABASE_JWT_SECRET required");
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({
      sub: subject,
      iss: issuer,
      aud: audience,
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

async function operatorSignIn(page: import("@playwright/test").Page) {
  const token = mintJwt(operatorSubject);
  const session = await page.request.post("/api/session", {
    data: { tenantId, token },
    headers: { "content-type": "application/json" },
  });
  expect(session.status()).toBe(201);
}

test.beforeEach(() => {
  const missing = !process.env.SUPABASE_JWT_SECRET?.trim();
  if (missing && process.env.HOSTED_SC_NOT_REQUIRE_JWT === "1") {
    throw new Error("SUPABASE_JWT_SECRET required for hosted sign-in");
  }
  test.skip(missing, "SUPABASE_JWT_SECRET required for hosted sign-in");
});

test("hosted Notifications workspace loads for staging operator", async ({ page }) => {
  await operatorSignIn(page);
  await page.goto(`/storefront/${storefrontId}/notifications`);
  await expect(page.getByTestId("notifications-settings-card")).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId("notifications-list-card")).toBeVisible();
  await expect(page.getByTestId("notifications-banner")).toContainText(/mock/i);
  const pageSource = await page.content();
  expect(pageSource).not.toMatch(/NOTIFICATION_RECIPIENT_HASH_SECRET|DATABASE_URL_NOTIFICATION/i);
});