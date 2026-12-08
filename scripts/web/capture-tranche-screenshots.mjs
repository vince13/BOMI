#!/usr/bin/env node
/** Delegates to apps/web/scripts (Playwright resolves from @bomi/web workspace). */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const script = path.join(repoRoot, "apps/web/scripts/capture-tranche-screenshots.mjs");
const result = spawnSync(process.execPath, [script], {
  stdio: "inherit",
  env: process.env,
  cwd: path.join(repoRoot, "apps/web"),
});
process.exit(result.status ?? 1);