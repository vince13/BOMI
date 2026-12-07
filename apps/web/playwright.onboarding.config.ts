import { defineConfig, devices } from "@playwright/test";

// On hosts where `playwright install chromium` is unsupported (e.g. mac13), set PLAYWRIGHT_CHROME=chrome.

export default defineConfig({
  testDir: "./tests",
  testMatch: "onboarding-pwa.spec.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  use: {
    baseURL: "http://127.0.0.1:3102",
    trace: "on-first-retry",
    ...devices["Desktop Chrome"],
    ...(process.env.PLAYWRIGHT_CHROME
      ? { channel: process.env.PLAYWRIGHT_CHROME as "chrome" }
      : {}),
  },
  webServer: {
    command:
      "BOMI_API_URL=http://127.0.0.1:4498 node node_modules/next/dist/bin/next dev --port 3102",
    url: "http://127.0.0.1:3102",
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: "inherit",
    stderr: "inherit",
  },
});
