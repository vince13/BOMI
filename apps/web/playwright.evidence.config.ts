import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "evidence-download.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  use: {
    baseURL: "http://127.0.0.1:3104",
    ...devices["Desktop Chrome"],
    ...(process.env.PLAYWRIGHT_CHROME ? { channel: process.env.PLAYWRIGHT_CHROME } : {}),
  },
  webServer: {
    command:
      "BOMI_API_URL=http://127.0.0.1:4502 BOMI_CUSTOMER_AUTH_ENABLED=false BOMI_E2E_FIXTURES=true node node_modules/next/dist/bin/next dev --port 3104",
    url: "http://127.0.0.1:3104",
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: "inherit",
    stderr: "inherit",
  },
});