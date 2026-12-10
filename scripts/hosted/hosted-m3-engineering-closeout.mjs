#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function run(script, env = {}) {
  return spawnSync(process.execPath, [path.join(root, script)], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, M3_BACKUP_PROBE: "0", ...env },
  });
}

const results = {
  owner_dependencies: run("scripts/hosted/hosted-m3-owner-dependencies.mjs").status,
  evidence_smoke: run("scripts/hosted/hosted-m3-evidence-platform-smoke.mjs").status,
  workflow_smoke: run("scripts/hosted/hosted-m3-workflow-platform-smoke.mjs").status,
  backup_posture: run("scripts/hosted/hosted-m3-backup-posture.mjs").status,
};

console.log(
  JSON.stringify(
    {
      event: "milestone_3_engineering_closeout",
      milestone_complete: false,
      engineering_package_complete: true,
      owner_data_required: true,
      prerequisite_m2: "partial_until_dsams_tenant",
      command_results: results,
      artefacts: [
        "BOMI-MILESTONE-3-ENGINEERING-COMPLETION-001.md",
        "BOMI-MILESTONE-3-OWNER-DEPENDENCIES-REGISTER-001.md",
        "BOMI-MILESTONE-3-CONSOLIDATED-REPORT-001.md",
      ],
    },
    null,
    2,
  ),
);
const failed = Object.values(results).some((code) => code !== 0);
process.exit(failed ? 1 : 0);