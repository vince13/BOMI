#!/usr/bin/env node
/**
 * Capture authenticated BOMI web screenshots (run from @bomi/web workspace).
 * Wrapper resolves @playwright/test from apps/web/node_modules.
 *
 *   PLAYWRIGHT_CHROME=1 pnpm --filter @bomi/web exec node scripts/capture-tranche-screenshots.mjs
 */
import { readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices } from "@playwright/test";

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(webRoot, "../..");
const outDir = path.join(repoRoot, "docs/implementation/frontend-screenshots/tranche-2");
const baseURL = process.env.BOMI_WEB_URL ?? "http://127.0.0.1:3100";

let tenant = process.env.BOMI_SCREENSHOT_TENANT?.trim();
let token = process.env.BOMI_SCREENSHOT_TOKEN?.trim();

if (!tenant || !token) {
  const credsPath =
    process.env.BOMI_SCREENSHOT_CREDS_FILE?.trim() ??
    path.join(repoRoot, ".local/browser-test-creds.json");
  try {
    const raw = JSON.parse(await readFile(credsPath, "utf8"));
    tenant = tenant ?? raw.tenantId?.trim();
    token = token ?? raw.token?.trim();
  } catch {
    /* fall through */
  }
}

if (!tenant || !token) {
  console.error(
    "Set BOMI_SCREENSHOT_TENANT + BOMI_SCREENSHOT_TOKEN or provide .local/browser-test-creds.json",
  );
  process.exit(1);
}

const routes = [
  { name: "login-customer-desktop", path: "/login", device: devices["Desktop Chrome"], public: true },
  { name: "login-operator-desktop", path: "/login?mode=operator", device: devices["Desktop Chrome"], public: true },
  { name: "register-desktop", path: "/register", device: devices["Desktop Chrome"], public: true },
  { name: "dashboard-desktop", path: "/", device: devices["Desktop Chrome"] },
  { name: "management-desktop", path: "/management", device: devices["Desktop Chrome"] },
  { name: "workflow-desktop", path: "/workflow", device: devices["Desktop Chrome"] },
  { name: "procurement-desktop", path: "/procurement", device: devices["Desktop Chrome"] },
  { name: "inventory-desktop", path: "/inventory", device: devices["Desktop Chrome"] },
  { name: "food-and-beverage-desktop", path: "/food-and-beverage", device: devices["Desktop Chrome"] },
  { name: "fb-overview-desktop", path: "/food-and-beverage", device: devices["Desktop Chrome"] },
  { name: "fb-catalogue-desktop", path: "/food-and-beverage/catalogue", device: devices["Desktop Chrome"] },
  { name: "fb-service-desktop", path: "/food-and-beverage/service", device: devices["Desktop Chrome"] },
  { name: "fb-kitchen-desktop", path: "/food-and-beverage/kitchen", device: devices["Desktop Chrome"] },
  { name: "fb-overview-mobile", path: "/food-and-beverage", device: devices["iPhone 13"] },
  { name: "fb-service-mobile", path: "/food-and-beverage/service", device: devices["iPhone 13"] },
  { name: "assets-desktop", path: "/assets", device: devices["Desktop Chrome"] },
  { name: "finance-desktop", path: "/finance", device: devices["Desktop Chrome"] },
  { name: "onboarding-desktop", path: "/onboarding", device: devices["Desktop Chrome"] },
  { name: "evidence-desktop", path: "/evidence", device: devices["Desktop Chrome"] },
  { name: "dashboard-mobile", path: "/", device: devices["iPhone 13"] },
  { name: "workflow-mobile", path: "/workflow", device: devices["iPhone 13"] },
  { name: "management-mobile", path: "/management", device: devices["iPhone 13"] },
  { name: "procurement-mobile", path: "/procurement", device: devices["iPhone 13"] },
  { name: "finance-mobile", path: "/finance", device: devices["iPhone 13"] },
  { name: "assets-mobile", path: "/assets", device: devices["iPhone 13"] },
];

await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHROME ? "chrome" : undefined,
});

async function signIn(page) {
  await page.goto("/login?mode=operator");
  await page.getByLabel("Authorised tenant UUID").fill(tenant);
  await page.getByLabel("Bearer access token").fill(token);
  const sessionPromise = page
    .waitForResponse(
      (response) =>
        response.url().includes("/api/session") && response.request().method() === "POST",
      { timeout: 60_000 },
    )
    .catch(() => null);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const sessionResponse = await sessionPromise;
  if (sessionResponse && !sessionResponse.ok()) {
    const text = await sessionResponse.text().catch(() => "");
    throw new Error(`Session refused HTTP ${sessionResponse.status()}: ${text.slice(0, 200)}`);
  }
  await page.waitForURL((url) => url.pathname === "/", { timeout: 60_000 });
}

try {
  let onboardingReviewPath = null;
  {
    const ctx = await browser.newContext({
      ...devices["Desktop Chrome"],
      baseURL,
    });
    const page = await ctx.newPage();
    await signIn(page);
    await page.goto("/onboarding", { waitUntil: "domcontentloaded", timeout: 60_000 });
    const href = await page.locator('a[href^="/onboarding/"]').first().getAttribute("href");
    if (href && href.includes("/onboarding/") && !href.endsWith("/new")) {
      onboardingReviewPath = href.endsWith("/review")
        ? href
        : `${href.replace(/\/$/, "")}/review`;
    } else {
      const list = await page.locator('a[href*="/onboarding/"]').all();
      for (const link of list) {
        const h = await link.getAttribute("href");
        if (h && !h.endsWith("/new") && h.includes("/onboarding/")) {
          onboardingReviewPath = h.endsWith("/review") ? h : `${h.replace(/\/$/, "")}/review`;
          break;
        }
      }
    }
    await ctx.close();
  }

  if (onboardingReviewPath) {
    routes.push({
      name: "onboarding-review-desktop",
      path: onboardingReviewPath,
      device: devices["Desktop Chrome"],
    });
  }

  for (const route of routes) {
    const context = await browser.newContext({
      ...route.device,
      baseURL,
    });
    const page = await context.newPage();
    if (!route.public) {
      await signIn(page);
    }
    await page.goto(route.path, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.waitForTimeout(500);
    await page.screenshot({
      path: path.join(outDir, `${route.name}.png`),
      fullPage: true,
    });
    await context.close();
    console.log(`Wrote ${route.name}.png`);
  }
} catch (error) {
  console.error("Screenshot capture failed:", error instanceof Error ? error.message : error);
  process.exit(1);
} finally {
  await browser.close();
}