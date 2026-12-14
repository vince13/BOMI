#!/usr/bin/env node
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices } from "@playwright/test";

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(webRoot, "../..");
const outDir = path.join(repoRoot, "docs/implementation/storefront-commerce/screenshots");
const baseURL = process.env.BOMI_WEB_URL ?? "http://127.0.0.1:3100";

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHROME ? "chrome" : undefined,
});
await mkdir(outDir, { recursive: true });

async function capture(name, viewport, pathName, action) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, baseURL });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(pathName, { waitUntil: "domcontentloaded", timeout: 90_000 });
  await page.waitForTimeout(1200);
  if (action) await action(page);
  await page.waitForTimeout(400);
  await page
    .waitForFunction(
      () => Array.from(document.images).every((image) => image.complete && image.naturalWidth > 0),
      undefined,
      { timeout: 5000 },
    )
    .catch(() => undefined);
  await page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage: false });
  if (errors.length > 0) console.error(`${name} page errors: ${errors.join(" | ")}`);
  await context.close();
  console.log(`Wrote ${name}.png`);
}

const desktop = { width: 1440, height: 980 };
const mobile = { ...devices["iPhone 13"].viewport };

try {
  await capture("studio-overview-desktop", desktop, "/storefront-studio");
  await capture("studio-overview-mobile", mobile, "/storefront-studio");
  await capture("studio-catalogue-desktop", desktop, "/storefront-studio?section=catalogue");
  await capture("studio-delivery-desktop", desktop, "/storefront-studio?section=delivery");
  await capture("studio-appearance-desktop", desktop, "/storefront-studio?section=appearance");
  await capture("studio-preview-desktop", desktop, "/storefront-studio?section=preview");
  await capture("template-home-desktop", desktop, "/store/demo");
  await capture("template-home-mobile", mobile, "/store/demo");
  await capture("template-product-desktop", desktop, "/store/demo", async (page) => {
    await page.getByRole("button", { name: "View Smoked Jollof Rice" }).click();
    await page.waitForTimeout(500);
  });
  await capture("template-product-mobile", mobile, "/store/demo", async (page) => {
    await page.getByRole("button", { name: "View Smoked Jollof Rice" }).click();
    await page.waitForTimeout(500);
  });
  await capture("template-cart-desktop", desktop, "/store/demo", async (page) => {
    await page.getByRole("button", { name: "View Smoked Jollof Rice" }).click();
    await page.getByRole("button", { name: /Add to bag ·/ }).click();
    await page.waitForTimeout(500);
  });
  await capture("template-checkout-desktop", desktop, "/store/demo", async (page) => {
    await page.getByRole("button", { name: "View Smoked Jollof Rice" }).click();
    await page.getByRole("button", { name: /Add to bag ·/ }).click();
    await page.getByRole("button", { name: "Continue to checkout" }).click();
    await page.waitForTimeout(500);
  });
  await capture("template-checkout-mobile", mobile, "/store/demo", async (page) => {
    await page.getByRole("button", { name: "View Smoked Jollof Rice" }).click();
    await page.getByRole("button", { name: /Add to bag ·/ }).click();
    await page.getByRole("button", { name: "Continue to checkout" }).click();
    await page.waitForTimeout(500);
  });
  await capture("template-confirmation-desktop", desktop, "/store/demo", async (page) => {
    await page.getByRole("button", { name: "View Smoked Jollof Rice" }).click();
    await page.getByRole("button", { name: /Add to bag ·/ }).click();
    await page.getByRole("button", { name: "Continue to checkout" }).click();
    await page.getByLabel("Full name").fill("Ada Guest");
    await page.getByLabel("Phone").fill("08000000000");
    await page.getByLabel("Street address").fill("12 Market Lane");
    await page.getByRole("checkbox").first().check();
    await page.getByRole("button", { name: /Preview order/ }).click();
    await page.waitForTimeout(500);
  });
} finally {
  await browser.close();
}
