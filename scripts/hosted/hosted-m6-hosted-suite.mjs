#!/usr/bin/env node
/** M6 WP6-B + WP6-C — run hosted verification sequence (no secrets logged). */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const allowProdWrites = process.env.M6_ALLOW_PROD_WRITES === "1";
const steps = [
  ["m6_api_warm", "scripts/hosted/hosted-m6-warm-api.mjs"],
  ["m6_deploy_preflight", "scripts/hosted/hosted-m6-deploy-preflight.mjs"],
  ["m6_invite_posture", "scripts/hosted/hosted-m6-invite-posture.mjs"],
  ["m6_pwa_probe", "scripts/hosted/hosted-m6-pwa-probe.mjs"],
  ["m6_r2_posture", "scripts/hosted/hosted-m6-r2-posture.mjs"],
  ["m6_reconciliation", "scripts/hosted/hosted-m6-reconciliation-smoke.mjs"],
  ["m6_wp6c_spine", "scripts/hosted/hosted-m6-wp6c-spine-smoke.mjs"],
  ["m6_dsams_write", "scripts/hosted/hosted-m6-dsams-write-smoke.mjs"],
];

const results = [];
let exitCode = 0;

for (const [name, script] of steps) {
  const optional = name === "m6_invite_posture" && process.env.M6_SUITE_SKIP_INVITE === "1";
  if (optional) {
    results.push({ name, skipped: true });
    continue;
  }
  // Production write smokes are opt-in only; the standard release gate is read-only.
  if ((name === "m6_dsams_write" || name === "m6_wp6c_spine") && !allowProdWrites) {
    results.push({ name, skipped: true, note: "set M6_ALLOW_PROD_WRITES=1 to exercise writes" });
    continue;
  }
  const env =
    name === "m6_wp6c_spine" && allowProdWrites
      ? { ...process.env, HOSTED_M6_WRITE_SMOKE: "1" }
      : process.env;
  const run = spawnSync(process.execPath, [script], {
    cwd: root,
    encoding: "utf8",
    env,
  });
  const ok = run.status === 0;
  if (!ok && name === "m6_invite_posture") {
    results.push({ name, ok: false, note: "set_SUPABASE_SERVICE_ROLE_KEY_on_Render" });
  } else {
    results.push({ name, ok });
    if (!ok) exitCode = 1;
  }
  if (run.stdout) console.log(run.stdout);
  if (run.stderr) console.error(run.stderr);
}

console.log(JSON.stringify({ event: "m6_hosted_suite", results }, null, 2));
process.exit(exitCode);
