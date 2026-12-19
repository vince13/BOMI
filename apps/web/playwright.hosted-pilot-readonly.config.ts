import { defineConfig, devices } from "@playwright/test";

const pwa = (process.env.BOMI_PRODUCTION_PWA_URL ?? "https://bomi-murex.vercel.app").replace(
  /\/$/,
  "",
);

export default defineConfig({
  testDir: "./tests",
  testMatch: "hosted-pilot-readonly-uat.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 60_000 },
  retries: 0,
  use: {
    baseURL: pwa,
    ...devices["Desktop Chrome"],
    ...(process.env.PLAYWRIGHT_CHROME ? { channel: process.env.PLAYWRIGHT_CHROME } : {}),
  },
});