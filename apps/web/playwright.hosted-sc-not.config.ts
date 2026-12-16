import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "@playwright/test";

function loadEnvLocal() {
  const candidates = [
    path.resolve(process.cwd(), ".env.local"),
    path.resolve(process.cwd(), "..", ".env.local"),
    path.resolve(process.cwd(), "..", "..", ".env.local"),
  ];
  const files = candidates.filter((candidate) => existsSync(candidate));
  if (!files.length) return;
  const lines = files.flatMap((file) => readFileSync(file, "utf8").split("\n"));
  for (const line of lines) {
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

loadEnvLocal();
const baseURL = (process.env.BOMI_WEB_URL ?? "https://bomi-murex.vercel.app").replace(/\/$/, "");

export default defineConfig({
  testDir: "./tests",
  testMatch: "hosted-sc-not-acceptance.spec.ts",
  timeout: 120_000,
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { channel: "chrome" } }],
});