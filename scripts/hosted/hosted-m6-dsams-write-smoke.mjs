#!/usr/bin/env node
/** M6 D Sams hosted write smoke — sets tenant/business from provision state, runs user-ready smoke writes. */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";
import { resolveDsamsContext } from "./hosted-m6-resolve-dsams-context.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ctx = resolveDsamsContext();

const env = {
  ...process.env,
  HOSTED_M6_WRITE_SMOKE: "1",
  M6_TENANT_ID: ctx.tenantId,
  M6_BUSINESS_ID: ctx.businessId,
  HOSTED_DSAMS_TENANT: ctx.tenantId,
  HOSTED_DSAMS_BUSINESS_ID: ctx.businessId,
  HOSTED_DSAMS_OPERATOR_SUBJECT:
    process.env.M6_WRITE_SUBJECT?.trim() ?? ctx.submitterSubject ?? ctx.operatorSubject,
  M6_REVIEWER_SUBJECT:
    process.env.M6_REVIEWER_SUBJECT?.trim() ?? ctx.operatorSubject ?? "",
};

if (!ctx.businessId) {
  console.log(JSON.stringify({ event: "m6_dsams_write_smoke_deferred", reason: "no_business_id" }));
  process.exit(1);
}

spawnSync(process.execPath, ["scripts/hosted/hosted-m6-warm-api.mjs"], {
  cwd: root,
  encoding: "utf8",
  env,
  stdio: "inherit",
});

const run = spawnSync(process.execPath, ["scripts/hosted/hosted-m6-user-ready-smoke.mjs"], {
  cwd: root,
  encoding: "utf8",
  env,
});
console.log(run.stdout);
if (run.stderr) console.error(run.stderr);
process.exit(run.status ?? 1);