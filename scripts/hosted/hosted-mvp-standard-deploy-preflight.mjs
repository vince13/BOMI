#!/usr/bin/env node
/** MVP standard deploy preflight — DDL reconcile + env + hosted M6 suite. */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function run(script, extraEnv = {}) {
  return spawnSync(process.execPath, [script], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, ...extraEnv },
  });
}

const steps = [];
let exitCode = 0;

const envCheck = run("scripts/hosted/verify-mvp-standard-deploy-env.mjs");
steps.push({ name: "verify_deploy_env", ok: envCheck.status === 0 });
console.log(envCheck.stdout);
if (envCheck.status !== 0) exitCode = 1;

const reconcile = run("scripts/database/hosted-impl-018-reconcile.mjs");
steps.push({ name: "db_reconcile_impl_018", ok: reconcile.status === 0 });
console.log(reconcile.stdout);
if (reconcile.status !== 0) {
  steps.push({ name: "db_reconcile", hint: "pnpm db:apply-provision-0022 or IMPL-018 bundle" });
  exitCode = 1;
}

const suite = run("scripts/hosted/hosted-m6-hosted-suite.mjs");
steps.push({ name: "m6_hosted_suite", ok: suite.status === 0 });
console.log(suite.stdout);
if (suite.stderr) console.error(suite.stderr);
if (suite.status !== 0) exitCode = 1;

const summary = {
  event: exitCode ? "mvp_standard_deploy_preflight_fail" : "mvp_standard_deploy_preflight_pass",
  steps,
  tracker: "BOMI-MVP-LAUNCH-TRACKER-001 steps 6.31, 6.33",
  date: new Date().toISOString().slice(0, 10),
};

console.log(JSON.stringify(summary, null, 2));

if (!exitCode) {
  const { mkdirSync, writeFileSync } = await import("node:fs");
  const stamp = summary.date.replace(/-/g, "");
  const outPath = path.join(
    root,
    `docs/implementation/evidence/BOMI-MVP-STANDARD-DEPLOY-PREFLIGHT-${stamp}.json`,
  );
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(summary, null, 2));
  console.log(`wrote=${outPath}`);
}

process.exit(exitCode);