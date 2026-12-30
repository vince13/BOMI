import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const root = path.resolve(__dirname, "../..");
const envFile = path.join(root, ".env.local");
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 1) continue;
    const key = t.slice(0, i);
    if (process.env[key]?.trim()) continue;
    let v = t.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    process.env[key] = v;
  }
}

const statePath = path.join(root, ".local/d-sams-provision-state.json");
if (existsSync(statePath) && !process.env.HOSTED_DSAMS_TENANT) {
  const state = JSON.parse(readFileSync(statePath, "utf8")) as Record<string, string>;
  if (state.tenantId) process.env.HOSTED_DSAMS_TENANT = state.tenantId;
  if (state.businessId) process.env.HOSTED_DSAMS_BUSINESS_ID = state.businessId;
}

export default defineConfig({
  testDir: "./tests",
  testMatch: ["forms-slice4-gate-b-hosted-pwa.spec.ts"],
  timeout: 180_000,
  expect: { timeout: 60_000 },
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.BOMI_PRODUCTION_PWA_URL ?? "https://bomi-murex.vercel.app",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    ...devices["Desktop Chrome"],
    ...(process.env.PLAYWRIGHT_CHROME
      ? { channel: process.env.PLAYWRIGHT_CHROME as "chrome" }
      : {}),
  },
  projects: [{ name: "desktop" }],
});