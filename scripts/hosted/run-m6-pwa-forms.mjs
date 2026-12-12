#!/usr/bin/env node
/** Load repo .env.local then run M6 production PWA Playwright (macOS 13+ uses system Chrome). */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const dsamsEmail = process.env.BOMI_DSAMS_CUSTOMER_TEST_EMAIL?.trim();
const dsamsPassword = process.env.BOMI_DSAMS_CUSTOMER_TEST_PASSWORD?.trim();
const allowAssurance = process.env.ALLOW_ASSURANCE_FORMS === "1";
if (!dsamsEmail || !dsamsPassword) {
  if (!allowAssurance) {
    console.error(
      JSON.stringify({
        event: "m6_pwa_forms_deferred",
        reason: "D Sams credentials required; assurance fallback is not implicit",
        need: ["BOMI_DSAMS_CUSTOMER_TEST_EMAIL", "BOMI_DSAMS_CUSTOMER_TEST_PASSWORD"],
        override: "ALLOW_ASSURANCE_FORMS=1 (explicit, non-D Sams run only)",
      }),
    );
    process.exit(2);
  }
} else {
  process.env.BOMI_CUSTOMER_TEST_EMAIL = dsamsEmail;
  process.env.BOMI_CUSTOMER_TEST_PASSWORD = dsamsPassword;
}

if (!process.env.HOSTED_DSAMS_TENANT?.trim()) {
  process.env.HOSTED_DSAMS_TENANT = "b98b020f-3696-4309-bf8d-30870d0890fa";
}
if (!process.env.HOSTED_DSAMS_BUSINESS_ID?.trim()) {
  process.env.HOSTED_DSAMS_BUSINESS_ID = "4f7342ef-3379-48dc-94df-ec7c6329c752";
}
if (!process.env.PLAYWRIGHT_CHROME?.trim()) {
  process.env.PLAYWRIGHT_CHROME = "chrome";
}

const run = spawnSync("pnpm", ["--filter", "@bomi/web", "test:e2e:m6-production"], {
  cwd: root,
  encoding: "utf8",
  env: process.env,
  stdio: "inherit",
});
process.exit(run.status ?? 1);
