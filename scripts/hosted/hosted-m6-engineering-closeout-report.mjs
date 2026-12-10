#!/usr/bin/env node
/** M6.25 / 6.26 — Emit engineering closeout JSON (run after hosted-suite + optional Playwright). */
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const stamp = new Date().toISOString().slice(0, 10);

function run(script) {
  return spawnSync(process.execPath, [script], { cwd: root, encoding: "utf8", env: process.env });
}

const suite = run("scripts/hosted/hosted-m6-hosted-suite.mjs");
const r2 = run("scripts/hosted/hosted-m6-r2-posture.mjs");
const recon = run("scripts/hosted/hosted-m6-reconciliation-smoke.mjs");

const report = {
  event: "m6_engineering_closeout_report",
  date: stamp,
  tenant: "b98b020f-3696-4309-bf8d-30870d0890fa",
  business: "4f7342ef-3379-48dc-94df-ec7c6329c752",
  hosted_suite_exit: suite.status,
  r2_posture_exit: r2.status,
  reconciliation_exit: recon.status,
  pwa_m6_forms:
    "pnpm --filter @bomi/web test:e2e:m6-production (BOMI_CUSTOMER_TEST_EMAIL/PASSWORD)",
  owner_mr: "docs/implementation/BOMI-M6-DSAMS-MR-WALKTHROUGH-001.md",
  owner_programme: "docs/implementation/BOMI-M6-OWNER-PROGRAMME-001.md",
  engineering_declaration:
    "docs/implementation/BOMI-M6-MVP-USER-READY-ENGINEERING-DECLARATION-001.md",
};

const outPath = path.join(
  root,
  `docs/implementation/evidence/BOMI-M6-HOSTED-CLOSEOUT-${stamp.replace(/-/g, "")}.json`,
);
mkdirSync(path.dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
console.log(`wrote=${outPath}`);
process.exit(suite.status === 0 ? 0 : 1);