#!/usr/bin/env node
/** M3.01 platform evidence read smoke (assurance tenant). D Sams scope DEFERRED. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { loadEnvLocal } from "../database/load-env-local.mjs";
import { G_C4_TENANT } from "../database/g-c4-postflight.mjs";

loadEnvLocal();
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const env = {};
for (const line of readFileSync(path.join(root, ".env.local"), "utf8").split("\n")) {
  const t = line.trim();
  if (!t || t.startsWith("#")) continue;
  const i = t.indexOf("=");
  if (i < 0) continue;
  let v = t.slice(i + 1).trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
  if (v) env[t.slice(0, i)] = v;
}

const api = (process.env.BOMI_API_URL ?? env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");
const tenant = process.env.HOSTED_DSAMS_TENANT?.trim() ?? process.env.HOSTED_SEED_TENANT ?? G_C4_TENANT;
const scopeNote = process.env.HOSTED_DSAMS_TENANT ? "dsams_tenant" : "assurance_platform";

const jwt =
  process.env.HOSTED_ASSURANCE_ADMIN_JWT?.trim() ??
  execFileSync("node", ["scripts/hosted/mint-operator-hs256-jwt.mjs", "66666666-6666-4666-8666-666666666666"], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, ...env },
  })
    .split("\n")
    .find((l) => l.startsWith("token="))
    ?.slice(6);

async function get(p) {
  const res = await fetch(`${api}${p}`, {
    headers: { authorization: `Bearer ${jwt}`, "x-tenant-id": tenant, accept: "application/json" },
    signal: AbortSignal.timeout(60_000),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

const checks = [];
for (const [name, path] of [
  ["capabilities", "/api/v1/evidence/capabilities"],
  ["objects_list", "/api/v1/evidence/objects"],
]) {
  const r = await get(path);
  const ok = r.status === 200;
  checks.push({ name, ok, status: r.status, scope: scopeNote });
  console.log(`${name}=${ok ? "PASS" : "FAIL"} status=${r.status}`);
}

if (!process.env.HOSTED_DSAMS_TENANT) {
  console.log("dsams_evidence_scope=DEFERRED (M3-O-01)");
}

const failed = checks.filter((c) => !c.ok);
console.log(JSON.stringify({ event: failed.length ? "m3_evidence_smoke_fail" : "m3_evidence_smoke_ok", checks }, null, 2));
process.exit(failed.length ? 1 : 0);