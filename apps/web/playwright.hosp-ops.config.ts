import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "hosp-ops-pwa.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 30_000 },
  use: {
    baseURL: "http://127.0.0.1:3107",
    ...devices["Desktop Chrome"],
    ...(process.env.PLAYWRIGHT_CHROME ? { channel: process.env.PLAYWRIGHT_CHROME } : {}),
  },
  webServer: {
    command:
      "BOMI_API_URL=http://127.0.0.1:4507 BOMI_CUSTOMER_AUTH_ENABLED=false node node_modules/next/dist/bin/next dev --port 3107",
    url: "http://127.0.0.1:3107",
    reuseExistingServer: false,
    timeout: 240_000,
    stdout: "inherit",
    stderr: "inherit",
  },
});