#!/usr/bin/env node
/**
 * Milestone 2 WP3 orchestrator — gated, no silent tenant creation.
 *
 * Dry run (default):
 *   node scripts/hosted/hosted-d-sams-provision-orchestrator.mjs
 *
 * Execute (owner):
 *   GATE_B_VALIDATED=1 HOSTED_DSAMS_TENANT_PROVISION_APPROVED=1 \
 *     node scripts/hosted/hosted-d-sams-provision-orchestrator.mjs --execute
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
loadEnvLocal();
const execute = process.argv.includes("--execute");

const phases = [
  { id: "gate_b_preflight", script: "scripts/hosted/hosted-d-sams-gate-b-preflight.mjs" },
  { id: "backup_pre", script: "scripts/database/hosted-free-backup.mjs", env: { BACKUP_LABEL: "pre-d-sams-tenant" } },
  { id: "tenant_bootstrap", script: "scripts/hosted/hosted-d-sams-tenant-bootstrap.mjs" },
  { id: "activation", script: "scripts/hosted/hosted-d-sams-activation.mjs" },
  { id: "sync_config", script: "scripts/hosted/hosted-d-sams-sync-config.mjs" },
  {
    id: "apply_master_data",
    script: "scripts/pilot/apply-d-sams-configuration.mjs",
    needsExecute: true,
    env: { DSAMS_PRODUCTION_MODE: "1" },
    args: [process.env.HOSTED_DSAMS_CONFIG ?? "docs/pilot/d-sams-production.local.json"],
  },
  {
    id: "verify_configuration",
    script: "scripts/pilot/d-sams-verify-configuration.mjs",
    needsExecute: true,
    args: [process.env.HOSTED_DSAMS_CONFIG ?? "docs/pilot/d-sams-production.local.json"],
  },
  { id: "tenant_isolation", script: "scripts/hosted/hosted-d-sams-tenant-isolation.mjs" },
  { id: "wp4_verify", script: "scripts/hosted/hosted-d-sams-wp4-verify.mjs" },
  {
    id: "owner_staff",
    script: "scripts/hosted/hosted-d-sams-post-provision-owner-staff.mjs",
    needsExecute: true,
    optionalEnv: "HOSTED_DSAMS_SKIP_OWNER_STAFF",
  },
  { id: "backup_post", script: "scripts/database/hosted-free-backup.mjs", env: { BACKUP_LABEL: "post-d-sams-config" } },
];

if (!execute) {
  console.log(
    JSON.stringify({
      event: "dsams_orchestrator_dry_run",
      message: "Preflight only; add --execute with GATE_B_VALIDATED=1 and HOSTED_DSAMS_TENANT_PROVISION_APPROVED=1",
      phases: phases.map((p) => p.id),
    }),
  );
}

if (!execute) {
  const pre = spawnSync(process.execPath, [path.join(root, "scripts/hosted/hosted-d-sams-gate-b-preflight.mjs"), "--lenient"], {
    cwd: root,
    stdio: "inherit",
    env: process.env,
  });
  process.exit(pre.status === 0 ? 0 : pre.status ?? 1);
}

if (process.env.GATE_B_VALIDATED !== "1" || process.env.HOSTED_DSAMS_TENANT_PROVISION_APPROVED !== "1") {
  console.error("GATE_B_VALIDATED=1 and HOSTED_DSAMS_TENANT_PROVISION_APPROVED=1 required for --execute");
  process.exit(2);
}

const preStrict = spawnSync(process.execPath, [path.join(root, "scripts/hosted/hosted-d-sams-gate-b-preflight.mjs")], {
  cwd: root,
  stdio: "inherit",
  env: process.env,
});
if (preStrict.status !== 0) {
  process.exit(preStrict.status ?? 1);
}

function applyProvisionStateEnv() {
  const statePath = path.join(root, ".local/d-sams-provision-state.json");
  if (!existsSync(statePath)) return;
  const s = JSON.parse(readFileSync(statePath, "utf8"));
  if (s.tenantId) process.env.HOSTED_DSAMS_TENANT = s.tenantId;
  if (s.businessId) process.env.HOSTED_DSAMS_BUSINESS_ID = s.businessId;
  if (s.operatorSubject) process.env.HOSTED_DSAMS_OPERATOR_SUBJECT = s.operatorSubject;
}

for (const phase of phases) {
  if (phase.id === "gate_b_preflight") continue;
  if (phase.optionalEnv && process.env[phase.optionalEnv] === "1") {
    console.log(`\n=== ${phase.id} === (skipped ${phase.optionalEnv}=1)`);
    continue;
  }
  if (phase.id === "tenant_isolation" || phase.id === "wp4_verify" || phase.id === "owner_staff") {
    applyProvisionStateEnv();
  }
  console.log(`\n=== ${phase.id} ===`);
  const r = spawnSync(
    process.execPath,
    [path.join(root, phase.script), ...(phase.args ?? [])],
    {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, ...phase.env },
    },
  );
  if (r.status !== 0) {
    console.error(JSON.stringify({ event: "dsams_orchestrator_failed", phase: phase.id }));
    process.exit(r.status ?? 1);
  }
}

console.log(JSON.stringify({ event: "dsams_orchestrator_ok" }));