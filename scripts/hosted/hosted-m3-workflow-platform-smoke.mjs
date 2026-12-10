#!/usr/bin/env node
/** M3.04 platform workflow read smoke. Full E2E on D Sams DEFERRED. */
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "../database/load-env-local.mjs";
import { G_C4_TENANT } from "../database/g-c4-postflight.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const api = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");
const tenant = process.env.HOSTED_DSAMS_TENANT?.trim() ?? G_C4_TENANT;

const jwt = execFileSync(
  "node",
  ["scripts/hosted/mint-operator-hs256-jwt.mjs", "66666666-6666-4666-8666-666666666666"],
  { cwd: root, encoding: "utf8", env: process.env },
)
  .split("\n")
  .find((l) => l.startsWith("token="))
  ?.slice(6);

async function get(p) {
  const res = await fetch(`${api}${p}`, {
    headers: { authorization: `Bearer ${jwt}`, "x-tenant-id": tenant, accept: "application/json" },
    signal: AbortSignal.timeout(60_000),
  });
  return res.status;
}

const catalogue = await get("/api/v1/operational/permissions/workflow-catalogue");
const tasks = await get("/api/v1/workflow/tasks");
const checks = [
  { name: "workflow_permission_catalogue", ok: catalogue === 200, status: catalogue },
  { name: "workflow_tasks_list", ok: tasks === 200, status: tasks },
];
for (const c of checks) {
  console.log(`${c.name}=${c.ok ? "PASS" : "FAIL"} status=${c.status}`);
}

if (!process.env.HOSTED_DSAMS_TENANT) {
  console.log("dsams_e2e_workflow=DEFERRED (M3-O-04)");
}

const failed = checks.filter((c) => !c.ok);
process.exit(failed.length ? 1 : 0);