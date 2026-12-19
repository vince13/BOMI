#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const web = path.join(root, "apps/web");
const env = { ...process.env, PLAYWRIGHT_CHROME: process.env.PLAYWRIGHT_CHROME ?? "chrome" };
execFileSync(
  "pnpm",
  ["exec", "playwright", "test", "-c", "playwright.hosted-pilot-readonly.config.ts"],
  { cwd: web, env, stdio: "inherit" },
);