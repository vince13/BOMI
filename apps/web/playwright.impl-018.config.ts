import { defineConfig, devices } from "@playwright/test";

// On macOS hosts without Playwright Chromium bundles, set PLAYWRIGHT_CHROME=chrome.

export default defineConfig({
  testDir: "./tests",
  testMatch: "impl-018-launch-spine-pwa.spec.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 120_000,
  use: {
    baseURL: "http://127.0.0.1:3110",
    trace: "on-first-retry",
    ...devices["Desktop Chrome"],
    ...(process.env.PLAYWRIGHT_CHROME
      ? { channel: process.env.PLAYWRIGHT_CHROME as "chrome" }
      : {}),
  },
  webServer: {
    command:
      "BOMI_API_URL=http://127.0.0.1:4510 BOMI_CUSTOMER_AUTH_ENABLED=false node node_modules/next/dist/bin/next dev --port 3110",
    url: "http://127.0.0.1:3110",
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: "inherit",
    stderr: "inherit",
  },
});