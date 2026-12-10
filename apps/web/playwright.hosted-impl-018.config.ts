import { defineConfig, devices } from "@playwright/test";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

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

const apiUrl = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");
const baseURL = "http://127.0.0.1:3111";

export default defineConfig({
  testDir: "./tests",
  testMatch: ["hosted-impl-018-pwa.spec.ts"],
  timeout: 180_000,
  expect: { timeout: 60_000 },
  retries: 0,
  workers: 1,
  webServer: {
    command: `BOMI_API_URL=${apiUrl} BOMI_CUSTOMER_AUTH_ENABLED=false node node_modules/next/dist/bin/next dev --port 3111`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: "inherit",
    stderr: "inherit",
  },
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    ...devices["Desktop Chrome"],
    ...(process.env.PLAYWRIGHT_CHROME ? { channel: process.env.PLAYWRIGHT_CHROME as "chrome" } : {}),
  },
});