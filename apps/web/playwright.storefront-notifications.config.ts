import { defineConfig, devices } from "@playwright/test";

/** SC-NOT UI — mock API on :4000 (started in spec beforeAll); Next proxies via BOMI_API_URL. */
export default defineConfig({
  testDir: "./tests",
  testMatch: "storefront-notifications.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  use: {
    baseURL: "http://127.0.0.1:3112",
    trace: "on-first-retry",
    ...devices["Desktop Chrome"],
    ...(process.env.PLAYWRIGHT_CHROME
      ? { channel: process.env.PLAYWRIGHT_CHROME as "chrome" }
      : {}),
  },
  webServer: {
    command:
      "BOMI_API_URL=http://127.0.0.1:4000 BOMI_CUSTOMER_AUTH_ENABLED=false STOREFRONT_TEMPLATE_SLUG=acceptance-store STOREFRONT_TEMPLATE_KEY_PREFIX=sf_00000000000000aa STOREFRONT_TEMPLATE_SIGNING_SECRET=test-signing-secret node node_modules/next/dist/bin/next dev --port 3112",
    url: "http://127.0.0.1:3112",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});