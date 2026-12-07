import { defineConfig, devices } from "@playwright/test";

// Hosted CI installs Playwright's Chromium and must leave PLAYWRIGHT_CHROME unset.
// This Mac cannot run that Chromium build, so a local run may set the variable.

export default defineConfig({
  testDir: "./tests",
  testIgnore: ["operational-pwa.spec.ts", "onboarding-pwa.spec.ts"],
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(process.env.PLAYWRIGHT_CHROME ? { channel: "chrome" as const } : {}),
      },
    },
  ],
  webServer: {
    command: "node node_modules/next/dist/bin/next dev --port 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
