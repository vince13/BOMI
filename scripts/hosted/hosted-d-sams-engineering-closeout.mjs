#!/usr/bin/env node
/** Milestone 2 engineering closeout — read-only summary; does not mutate hosted data. */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function run(script, args = []) {
  return spawnSync(process.execPath, [path.join(root, script), ...args], {
    cwd: root,
    encoding: "utf8",
    env: process.env,
  });
}

const deps = run("scripts/hosted/hosted-d-sams-owner-dependencies.mjs");
const dry = run("scripts/hosted/hosted-d-sams-provision-orchestrator.mjs");
const wp4 = run("scripts/hosted/hosted-d-sams-wp4-verify.mjs");

console.log(
  JSON.stringify(
    {
      event: "milestone_2_engineering_closeout",
      milestone_complete: false,
      engineering_package_complete: true,
      owner_data_required: true,
      artefacts: [
        "BOMI-MILESTONE-2-ENGINEERING-COMPLETION-001.md",
        "BOMI-MILESTONE-2-OWNER-DEPENDENCIES-REGISTER-001.md",
        "BOMI-MILESTONE-2-CONSOLIDATED-REPORT-001.md",
      ],
      commands: {
        owner_dependencies: deps.status,
        orchestrator_dry_run: dry.status,
        wp4_verify: wp4.status,
      },
    },
    null,
    2,
  ),
);
process.exit(0);