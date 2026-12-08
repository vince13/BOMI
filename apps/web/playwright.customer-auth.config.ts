import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "customer-auth-pwa.spec.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  use: {
    baseURL: "http://127.0.0.1:3103",
    trace: "on-first-retry",
    ...devices["Desktop Chrome"],
    ...(process.env.PLAYWRIGHT_CHROME
      ? { channel: process.env.PLAYWRIGHT_CHROME as "chrome" }
      : {}),
  },
  webServer: {
    command: "node scripts/dev-customer-auth-e2e.mjs",
    url: "http://127.0.0.1:3103",
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: "inherit",
    stderr: "inherit",
  },
});