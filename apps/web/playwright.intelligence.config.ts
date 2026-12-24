import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "intelligence-pwa.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  use: {
    actionTimeout: 15_000,
    baseURL: "http://127.0.0.1:3112",
    ...devices["Desktop Chrome"],
    ...(process.env.PLAYWRIGHT_CHROME ? { channel: process.env.PLAYWRIGHT_CHROME } : {}),
  },
  webServer: {
    command:
      "BOMI_API_URL=http://127.0.0.1:4512 BOMI_CUSTOMER_AUTH_ENABLED=false node node_modules/next/dist/bin/next dev --port 3112",
    url: "http://127.0.0.1:3112",
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: "inherit",
    stderr: "inherit",
  },
});
