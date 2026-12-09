import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.BOMI_PRODUCTION_PWA_URL ?? "https://bomi-murex.vercel.app";

export default defineConfig({
  testDir: "tests",
  testMatch: "customer-auth-production.spec.ts",
  timeout: 120_000,
  retries: 0,
  workers: 1,
  use: {
    baseURL,
    trace: "on-first-retry",
    ...devices["Desktop Chrome"],
    ...(process.env.PLAYWRIGHT_CHROME
      ? { channel: process.env.PLAYWRIGHT_CHROME as "chrome" }
      : {}),
  },
});