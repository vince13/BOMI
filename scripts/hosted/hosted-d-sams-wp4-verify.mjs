#!/usr/bin/env node
/** WP4 verification bundle — skips deferred sections when D Sams env absent. */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync, readFileSync } from "node:fs";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const statePath = path.join(root, ".local/d-sams-provision-state.json");

const results = [];

function defer(name, dependency) {
  results.push({ name, status: "DEFERRED", dependency });
  console.log(`${name}=DEFERRED (${dependency})`);
}

function run(name, script, args = []) {
  const r = spawnSync(process.execPath, [path.join(root, script), ...args], {
    cwd: root,
    stdio: "pipe",
    encoding: "utf8",
    env: process.env,
  });
  const ok = r.status === 0;
  results.push({ name, status: ok ? "PASS" : "FAIL", exit: r.status });
  console.log(`${name}=${ok ? "PASS" : "FAIL"}`);
  return ok;
}

run("engineering_readiness", "scripts/pilot/d-sams-readiness-check.mjs");

if (!existsSync(statePath)) {
  defer("tenant_isolation", "O-03/O-06");
  defer("configuration_verify", "O-06");
  defer("activation_idempotent", "WP3");
} else {
  const state = JSON.parse(readFileSync(statePath, "utf8"));
  process.env.HOSTED_DSAMS_TENANT = state.tenantId;
  process.env.HOSTED_DSAMS_BUSINESS_ID = state.businessId ?? "";
  process.env.HOSTED_DSAMS_OPERATOR_SUBJECT = state.operatorSubject ?? "";
  if (state.businessId) {
    run("tenant_isolation", "scripts/hosted/hosted-d-sams-tenant-isolation.mjs");
    const cfg = process.env.HOSTED_DSAMS_CONFIG ?? path.join(root, "docs/pilot/d-sams-production.local.json");
    if (existsSync(cfg)) {
      run("configuration_verify", "scripts/pilot/d-sams-verify-configuration.mjs", [cfg]);
    } else defer("configuration_verify", "O-06");
  } else {
    defer("tenant_isolation", "activation");
    defer("configuration_verify", "activation");
  }
}

defer("real_admin_login", "O-04");
defer("staff_invites", "O-07");
defer("opening_balances", "O-08/O-09");
defer("daily_walkthrough", "O-12");

const failed = results.filter((r) => r.status === "FAIL");
const deferred = results.filter((r) => r.status === "DEFERRED");
console.log(
  JSON.stringify(
    {
      event: failed.length ? "wp4_verify_failures" : "wp4_verify_engineering_complete",
      pass: results.filter((r) => r.status === "PASS").length,
      deferred: deferred.length,
      fail: failed.length,
      results,
    },
    null,
    2,
  ),
);
process.exit(failed.length ? 1 : 0);