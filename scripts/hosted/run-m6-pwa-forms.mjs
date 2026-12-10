#!/usr/bin/env node
/** Load repo .env.local then run M6 production PWA Playwright (macOS 13+ uses system Chrome). */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

if (!process.env.HOSTED_DSAMS_TENANT?.trim()) {
  process.env.HOSTED_DSAMS_TENANT = "b98b020f-3696-4309-bf8d-30870d0890fa";
}
if (!process.env.HOSTED_DSAMS_BUSINESS_ID?.trim()) {
  process.env.HOSTED_DSAMS_BUSINESS_ID = "4f7342ef-3379-48dc-94df-ec7c6329c752";
}
if (!process.env.PLAYWRIGHT_CHROME?.trim()) {
  process.env.PLAYWRIGHT_CHROME = "chrome";
}

const run = spawnSync(
  "pnpm",
  ["--filter", "@bomi/web", "test:e2e:m6-production"],
  { cwd: root, encoding: "utf8", env: process.env, stdio: "inherit" },
);
process.exit(run.status ?? 1);