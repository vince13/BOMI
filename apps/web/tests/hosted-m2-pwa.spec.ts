/**
 * M2 disposable tenant — live Render API + local Next (operator JWT login).
 * Env: HOSTED_DSAMS_TENANT, HOSTED_DSAMS_OPERATOR_SUBJECT, SUPABASE_JWT_* (from .env.local).
 */
import { test, expect } from "@playwright/test";
import { createHmac } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "../..");
const statePath = path.join(root, ".local/d-sams-provision-state.json");

function loadState(): { tenantId: string; actorSubject: string; businessId?: string } {
  const tenantId = process.env.HOSTED_DSAMS_TENANT?.trim();
  const actorSubject =
    process.env.HOSTED_DSAMS_SUBMITTER_SUBJECT?.trim() ??
    process.env.HOSTED_DSAMS_OPERATOR_SUBJECT?.trim();
  if (tenantId && actorSubject) {
    return {
      tenantId,
      actorSubject,
      businessId: process.env.HOSTED_DSAMS_BUSINESS_ID?.trim(),
    };
  }
  if (!existsSync(statePath)) throw new Error("Missing .local/d-sams-provision-state.json — run m2:disposable-verify first");
  const s = JSON.parse(readFileSync(statePath, "utf8")) as {
    tenantId: string;
    submitterSubject: string;
    operatorSubject: string;
    businessId?: string;
  };
  return {
    tenantId: s.tenantId,
    actorSubject: s.submitterSubject ?? s.operatorSubject,
    businessId: s.businessId,
  };
}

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
  const { tenantId, actorSubject } = loadState();
  const token = mintJwt(actorSubject);
  await page.goto("/login?mode=operator");
  await page.getByLabel("Authorised tenant UUID").fill(tenantId);
  await page.getByLabel("Bearer access token").fill(token);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/", { timeout: 60_000 });
}

test.beforeEach(() => {
  test.skip(!process.env.SUPABASE_JWT_SECRET?.trim(), "SUPABASE_JWT_SECRET required");
  try {
    loadState();
  } catch (e) {
    test.skip(true, String(e));
  }
});

test.describe("M2 hosted — disposable D Sams-shaped tenant", () => {
  test("F&B hub loads with bootstrap admin", async ({ page }) => {
    await operatorSignIn(page);
    await page.goto("/food-and-beverage");
    await expect(page.getByRole("heading", { name: "Operational overview" })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByRole("main").first()).not.toContainText(/not authorised|failed to load/i);
  });

  test("access administration reflects activated business", async ({ page }) => {
    await operatorSignIn(page);
    await page.goto("/management/access");
    await expect(page.getByRole("heading", { name: "Access & permissions" })).toBeVisible({
      timeout: 60_000,
    });
  });

  test("catalogue page loads after master data apply", async ({ page }) => {
    await operatorSignIn(page);
    await page.goto("/food-and-beverage/catalogue");
    await expect(page.getByRole("main").first()).not.toContainText(/not authorised/i, {
      timeout: 60_000,
    });
  });
});