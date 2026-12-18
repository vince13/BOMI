import { defineConfig, devices } from "@playwright/test";

/** SC-PAY INT-01 — mock storefront API; confirmation uses server paymentStatus from poll. */
export default defineConfig({
  testDir: "./tests",
  testMatch: "storefront-mock-checkout.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  use: {
    baseURL: "http://127.0.0.1:3113",
    ...devices["Desktop Chrome"],
    // macOS 13+: bundled Chromium is unsupported; use installed Google Chrome.
    channel: "chrome",
  },
  webServer: {
    command:
      "BOMI_API_URL=http://127.0.0.1:4001 BOMI_CUSTOMER_AUTH_ENABLED=false STOREFRONT_TEMPLATE_SLUG=acceptance-store STOREFRONT_TEMPLATE_KEY_PREFIX=sf_00000000000000aa STOREFRONT_TEMPLATE_SIGNING_SECRET=test-signing-secret node node_modules/next/dist/bin/next dev --port 3113",
    url: "http://127.0.0.1:3113",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});