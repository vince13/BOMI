/**
 * IMPL-018 hosted PWA checks — pilot tenant only (operator assurance login + live API).
 * Requires: BOMI_PRODUCTION_PWA_URL, BOMI_API_URL (via Vercel env), minted operator JWT in env.
 */
import { test, expect } from "@playwright/test";
import { createHmac } from "node:crypto";

const pilotTenant = "a0190180-0000-4000-8000-000000000001";
const operatorSubject = "a0190180-0000-4000-8000-000000000005";
const submitterSubject = "a0190180-0000-4000-8000-000000000003";
const assuranceTenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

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

test.beforeEach(() => {
  test.skip(pilotTenant === assuranceTenant, "pilot must not equal assurance tenant");
  test.skip(!process.env.SUPABASE_JWT_SECRET?.trim(), "SUPABASE_JWT_SECRET required");
});

async function operatorSignIn(page: import("@playwright/test").Page, subject = operatorSubject) {
  const token = mintJwt(subject);
  await page.goto("/login?mode=operator");
  await page.getByLabel("Authorised tenant UUID").fill(pilotTenant);
  await page.getByLabel("Bearer access token").fill(token);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/", { timeout: 60_000 });
}

test.describe("IMPL-018 hosted — pilot tenant PWA", () => {
  test("access administration page loads against hosted API", async ({ page }) => {
    await operatorSignIn(page, submitterSubject);
    await page.goto("/management/access");
    await expect(page.getByRole("heading", { name: "Access & permissions" })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByRole("main").first()).not.toContainText(/not authorised|failed to load/i);
  });

  test("people / staff page loads", async ({ page }) => {
    await operatorSignIn(page);
    await page.goto("/management/people");
    await expect(page.getByRole("heading", { name: /People|Workforce/i })).toBeVisible({
      timeout: 60_000,
    });
  });

  test("onboarding list reachable for pilot tenant", async ({ page }) => {
    await operatorSignIn(page);
    await page.goto("/onboarding");
    await expect(page.getByRole("heading", { name: "Business onboarding" })).toBeVisible({
      timeout: 60_000,
    });
  });
});