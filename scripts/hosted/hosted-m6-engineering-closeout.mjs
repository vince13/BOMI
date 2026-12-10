#!/usr/bin/env node
/** M6 WP6-B engineering closeout — templates, scripts, local typecheck probe. */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function run(cmd, args) {
  return spawnSync(cmd, args, { cwd: root, encoding: "utf8", env: process.env });
}

const templatesSource = readFileSync(
  path.join(root, "apps/server/src/modules/organisation/application/role-templates.ts"),
  "utf8",
);
const m6InTemplate =
  templatesSource.includes("finance.record_payment") &&
  templatesSource.includes("business_pilot_exception_reviewer") &&
  templatesSource.includes("M6_PILOT_ADMIN_GRANT_DELTA_CODES");

const scripts = [
  "scripts/hosted/hosted-m6-pilot-grant-delta.mjs",
  "scripts/hosted/hosted-m6-user-ready-smoke.mjs",
  "scripts/hosted/hosted-m6-invite-posture.mjs",
  "scripts/hosted/hosted-m6-wp6c-spine-smoke.mjs",
  "scripts/hosted/hosted-m6-pwa-probe.mjs",
];
const scriptsOk = scripts.every((s) => {
  try {
    readFileSync(path.join(root, s), "utf8");
    return true;
  } catch {
    return false;
  }
});

const typecheck = run("pnpm", ["--filter", "@bomi/web", "typecheck"]);
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const npmScriptsOk = Boolean(pkg.scripts?.["m6:user-ready-smoke"] && pkg.scripts?.["m6:grant-delta"]);

const report = {
  event: "m6_engineering_closeout",
  step_6_05_role_templates: m6InTemplate ? "PASS" : "FAIL",
  step_6_10_smoke_script: scriptsOk && npmScriptsOk ? "PASS" : "FAIL",
  step_6_06_render_deploy: "OWNER_OPS_manual",
  step_6_07_vercel_deploy: "OWNER_OPS_manual",
  step_6_08_service_role_key:
    "Render API (not Vercel); run pnpm m6:invite-posture after setting SUPABASE_SERVICE_ROLE_KEY on Render",
  web_typecheck: typecheck.status,
};

console.log(JSON.stringify(report, null, 2));
const fail = !m6InTemplate || !scriptsOk || !npmScriptsOk || typecheck.status !== 0;
process.exit(fail ? 1 : 0);