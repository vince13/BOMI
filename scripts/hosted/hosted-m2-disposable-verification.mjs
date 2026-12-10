#!/usr/bin/env node
/**
 * Milestone 2 — disposable hosted verification (not Gate B programme complete).
 *
 *   HOSTED_M2_DISPOSABLE_VERIFICATION_APPROVED=1 \\
 *     node scripts/hosted/hosted-m2-disposable-verification.mjs
 *
 * Options:
 *   --playwright     Run hosted M2 Playwright after provision
 *   --teardown       Teardown tenant after (requires HOSTED_M2_DISPOSABLE_TEARDOWN_APPROVED=1)
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const argv = process.argv.slice(2);
const runPlaywright = argv.includes("--playwright");
const runTeardown = argv.includes("--teardown");

if (process.env.HOSTED_M2_DISPOSABLE_VERIFICATION_APPROVED !== "1") {
  console.error(
    JSON.stringify({
      event: "deferred",
      need: "HOSTED_M2_DISPOSABLE_VERIFICATION_APPROVED=1",
      note: "Engineering verification lane only; does not satisfy Gate B",
    }),
  );
  process.exit(3);
}

const configPath = path.join(root, ".local/d-sams-disposable-verification.json");
const env = {
  ...process.env,
  HOSTED_DSAMS_CONFIG: configPath,
  HOSTED_DSAMS_TENANT_PROVISION_APPROVED: "1",
  HOSTED_DSAMS_LEGAL_NAME:
    process.env.HOSTED_DSAMS_LEGAL_NAME?.trim() ?? "M2 Disposable Verification (delete me)",
  HOSTED_DSAMS_PRIMARY_LOCATION_NAME:
    process.env.HOSTED_DSAMS_PRIMARY_LOCATION_NAME?.trim() ?? "M2 Disposable Site",
  DSAMS_PRODUCTION_MODE: "1",
};

function run(step, script, args = [], extraEnv = {}) {
  console.log(`\n=== ${step} ===`);
  const r = spawnSync(process.execPath, [path.join(root, script), ...args], {
    cwd: root,
    stdio: "inherit",
    env: { ...env, ...extraEnv },
  });
  if (r.status !== 0) {
    console.error(JSON.stringify({ event: "m2_disposable_failed", step }));
    process.exit(r.status ?? 1);
  }
}

run("seed_config", "scripts/hosted/hosted-m2-disposable-seed-config.mjs");
run("tenant_bootstrap", "scripts/hosted/hosted-d-sams-tenant-bootstrap.mjs");
run("activation", "scripts/hosted/hosted-d-sams-activation.mjs");
run("sync_config", "scripts/hosted/hosted-d-sams-sync-config.mjs");

const stateAfterSync = JSON.parse(readFileSync(path.join(root, ".local/d-sams-provision-state.json"), "utf8"));
env.HOSTED_DSAMS_TENANT = stateAfterSync.tenantId;
env.HOSTED_DSAMS_OPERATOR_SUBJECT = stateAfterSync.submitterSubject;
env.HOSTED_DSAMS_SUBMITTER_SUBJECT = stateAfterSync.submitterSubject;
env.HOSTED_DSAMS_BUSINESS_ID = stateAfterSync.businessId;

run("apply_master_data", "scripts/pilot/apply-d-sams-configuration.mjs", [configPath]);
run("verify_configuration", "scripts/pilot/d-sams-verify-configuration.mjs", [configPath]);
run("tenant_isolation", "scripts/hosted/hosted-d-sams-tenant-isolation.mjs");
run("wp4_verify", "scripts/hosted/hosted-d-sams-wp4-verify.mjs");

const statePath = path.join(root, ".local/d-sams-provision-state.json");
if (existsSync(statePath)) {
  const state = { ...JSON.parse(readFileSync(statePath, "utf8")), disposable: true };
  writeFileSync(statePath, JSON.stringify(state, null, 2));
}

if (runPlaywright) {
  console.log("\n=== playwright_m2_hosted ===");
  const webRoot = path.join(root, "apps/web");
  const r = spawnSync("pnpm", ["run", "test:e2e:m2-hosted"], {
    cwd: webRoot,
    stdio: "inherit",
    env: {
      ...env,
      PLAYWRIGHT_CHROME: process.env.PLAYWRIGHT_CHROME ?? "chrome",
    },
  });
  if (r.status !== 0) {
    console.error(JSON.stringify({ event: "m2_disposable_failed", step: "playwright_m2_hosted" }));
    process.exit(r.status ?? 1);
  }
}

if (runTeardown) {
  run("teardown", "scripts/hosted/hosted-m2-disposable-teardown.mjs");
}

console.log(
  JSON.stringify({
    event: "m2_disposable_verification_ok",
    programme_milestone_2_complete: false,
    engineering_wp4_isolation: true,
    statePath,
    playwright: runPlaywright,
    teardown: runTeardown,
    note: "M1 decisive test + Gate B still owner-deferred",
  }),
);