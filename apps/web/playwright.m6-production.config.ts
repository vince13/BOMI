import { defineConfig, devices } from "@playwright/test";

// On hosts where `playwright install chromium` is unsupported (e.g. macOS 13), set PLAYWRIGHT_CHROME=chrome.
const baseURL = process.env.BOMI_PRODUCTION_PWA_URL ?? "https://bomi-murex.vercel.app";

export default defineConfig({
  testDir: "./tests",
  testMatch: ["m6-production-forms.spec.ts"],
  timeout: 180_000,
  expect: { timeout: 60_000 },
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    ...devices["Desktop Chrome"],
    ...(process.env.PLAYWRIGHT_CHROME
      ? { channel: process.env.PLAYWRIGHT_CHROME as "chrome" }
      : {}),
  },
});