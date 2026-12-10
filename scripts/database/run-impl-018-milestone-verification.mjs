#!/usr/bin/env node
/**
 * Milestone 1 (IMPL-018) automated verification bundle.
 * Runs unit tests, disposable M0 HTTP spine, and IMPL-018 Playwright PWA checks.
 *
 * Usage:
 *   node scripts/database/run-impl-018-milestone-verification.mjs
 *   node scripts/database/run-impl-018-milestone-verification.mjs --skip-m0
 *   node scripts/database/run-impl-018-milestone-verification.mjs --skip-playwright
 *   node scripts/database/run-impl-018-milestone-verification.mjs --with-onboarding-pwa
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const skipM0 = process.argv.includes("--skip-m0");
const skipPlaywright = process.argv.includes("--skip-playwright");
const withOnboardingPwa = process.argv.includes("--with-onboarding-pwa");
const jest = path.join(root, "node_modules/.bin/jest");
const webRoot = path.join(root, "apps/web");

const results = [];

function runStep(name, command, args, options = {}) {
  const started = Date.now();
  const { cwd: stepCwd = root, env: stepEnv, ...spawnOpts } = options;
  const result = spawnSync(command, args, {
    cwd: stepCwd,
    stdio: "inherit",
    env: { ...process.env, ...stepEnv },
    ...spawnOpts,
  });
  const ok = result.status === 0;
  results.push({
    step: name,
    ok,
    duration_ms: Date.now() - started,
    exit_code: result.status ?? 1,
  });
  return ok;
}

let allOk = true;

allOk =
  runStep(
    "jest_permission_grant_table",
    jest,
    ["--runInBand", "apps/server/test/permission-grant-table.spec.ts"],
  ) && allOk;

if (!skipM0) {
  allOk =
    runStep("m0_disposable_bootstrap_and_http", process.execPath, [
      path.join(root, "scripts/database/mvp-m0-fresh-tenant-bootstrap.mjs"),
      "--run-test",
    ]) && allOk;
}

if (!skipPlaywright) {
  const playwrightEnv = { PLAYWRIGHT_CHROME: process.env.PLAYWRIGHT_CHROME ?? "chrome" };
  allOk =
    runStep("playwright_impl_018_pwa", "pnpm", ["run", "test:e2e:impl-018"], {
      cwd: webRoot,
      env: playwrightEnv,
    }) && allOk;
  if (withOnboardingPwa) {
    allOk =
      runStep("playwright_onboarding_pwa_regression", "pnpm", ["run", "test:e2e:onboarding"], {
        cwd: webRoot,
        env: playwrightEnv,
      }) && allOk;
  }
}

const payload = {
  event: allOk ? "impl_018_milestone_verification_ok" : "impl_018_milestone_verification_failed",
  results,
};
console.log(JSON.stringify(payload, null, 2));
process.exit(allOk ? 0 : 1);