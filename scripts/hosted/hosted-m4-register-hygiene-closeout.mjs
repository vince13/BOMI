#!/usr/bin/env node
/** Milestone 4 — register hygiene closeout (4.01 doc reconciliation + 4.02 R9 probes). */
import { spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function runNode(script, env = {}) {
  return spawnSync(process.execPath, [path.join(root, script)], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
}

const deferredPath = path.join(root, "docs/implementation/deferred-scope-register.md");
const deferred = readFileSync(deferredPath, "utf8");
const p10Partial =
  deferred.includes("P10-C4") &&
  (deferred.includes("Partially completed") || deferred.includes("tranche 1"));

const results = {
  p10_c4_register_truth: p10Partial ? 0 : 1,
  r9_disposable: null,
  r9_hosted: null,
};

if (process.env.M4_RUN_R9_DISPOSABLE === "1") {
  const r = runNode("scripts/database/r9-wp01-disposable-matrix.mjs");
  results.r9_disposable = r.status;
} else {
  results.r9_disposable = "skipped_set_M4_RUN_R9_DISPOSABLE=1";
}

const hosted = runNode("scripts/hosted/hosted-r9-production-posture.mjs");
results.r9_hosted = hosted.status;

const report = {
  event: "milestone_4_register_hygiene_closeout",
  step_4_01_deferred_register_p10_c4: p10Partial ? "PASS" : "FAIL",
  step_4_02_r9: results.r9_hosted === 0 ? "ACCEPTED_RESIDUAL_RECORDED" : "HOSTED_PROBE_FAILED",
  r9_disposable: results.r9_disposable,
  artefacts: [
    "docs/implementation/BOMI-MILESTONE-4-REGISTER-HYGIENE-REPORT-001.md",
    "docs/implementation/deferred-scope-register.md",
  ],
  references: ["BOMI-P10-C4-COMMERCIAL-TRANCHE-1-COMPLETION-REPORT-001.md", "BOMI-IMPL-014-SCOPE.md §6"],
};

console.log(JSON.stringify(report, null, 2));
const fail =
  !p10Partial ||
  results.r9_hosted !== 0 ||
  (typeof results.r9_disposable === "number" && results.r9_disposable !== 0);
process.exit(fail ? 1 : 0);