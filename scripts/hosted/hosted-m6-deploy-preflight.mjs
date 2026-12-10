#!/usr/bin/env node
/**
 * M6.06 / 6.07 preflight — hosted API must expose M6 routes (set M6_STRICT=1 on smoke after deploy).
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const smoke = spawnSync(process.execPath, ["scripts/hosted/hosted-m6-user-ready-smoke.mjs"], {
  cwd: root,
  encoding: "utf8",
  env: { ...process.env, M6_STRICT: "1" },
});

console.log(smoke.stdout);
if (smoke.stderr) console.error(smoke.stderr);

const deployed = smoke.status === 0;
console.log(
  JSON.stringify({
    event: deployed ? "m6_deploy_preflight_pass" : "m6_deploy_preflight_fail",
    step_6_06_api: deployed ? "LIKELY_CURRENT" : "DEPLOY_RENDER",
    step_6_07_web: "DEPLOY_VERCEL_AFTER_API",
    hint: deployed
      ? "Run pnpm m6:grant-delta then HOSTED_M6_WRITE_SMOKE=1 pnpm m6:user-ready-smoke"
      : "Push main + trigger Render deploy; re-run pnpm m6:deploy-preflight",
  }),
);
process.exit(smoke.status ?? 1);