import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.BOMI_PRODUCTION_PWA_URL ?? "https://bomi-murex.vercel.app";

export default defineConfig({
  testDir: "./tests",
  testMatch: ["workstream-c-production.spec.ts", "customer-auth-production.spec.ts"],
  timeout: 180_000,
  expect: { timeout: 60_000 },
  retries: 0,
  workers: 1,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report-production" }]],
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