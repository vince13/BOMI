import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "storefront-onboarding-routes.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  use: {
    baseURL: "http://127.0.0.1:3115",
    trace: "on-first-retry",
    ...devices["Desktop Chrome"],
    ...(process.env.PLAYWRIGHT_CHROME
      ? { channel: process.env.PLAYWRIGHT_CHROME as "chrome" }
      : {}),
  },
  webServer: {
    command:
      "BOMI_API_URL=http://127.0.0.1:4003 BOMI_CUSTOMER_AUTH_ENABLED=false node node_modules/next/dist/bin/next dev --port 3115",
    url: "http://127.0.0.1:3115",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
