import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "multi-business-pwa.spec.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  use: {
    baseURL: "http://127.0.0.1:3102",
    ...devices["Desktop Chrome"],
    screenshot: "only-on-failure",
    ...(process.env.PLAYWRIGHT_CHROME ? { channel: process.env.PLAYWRIGHT_CHROME } : {}),
  },
  projects: [{ name: "multi-business", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command:
      "BOMI_API_URL=http://127.0.0.1:4499 BOMI_CUSTOMER_AUTH_ENABLED=false node node_modules/next/dist/bin/next dev --port 3102",
    url: "http://127.0.0.1:3102",
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: "inherit",
    stderr: "inherit",
  },
});