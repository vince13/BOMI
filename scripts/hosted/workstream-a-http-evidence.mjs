// Workstream A — hosted HTTP evidence (no database SQL). Runs A2–A7 against live Nest API.
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const assurance = path.join(root, "scripts/hosted/hosted-assurance-a2-a7.mjs");

function loadLocalEnvFile(relPath) {
  const file = path.join(root, relPath);
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq);
    if (process.env[key]?.trim()) continue;
    process.env[key] = trimmed.slice(eq + 1);
  }
}

loadLocalEnvFile(".env.local");
if (!process.env.BOMI_API_URL?.trim()) {
  process.env.BOMI_API_URL = "https://bomi-gtxf.onrender.com";
}

const required = ["BOMI_API_URL", "SUPABASE_JWT_SECRET"];
const missing = required.filter((k) => !process.env[k]?.trim());
if (missing.length) {
  console.error(`Missing env: ${missing.join(", ")}`);
  process.exit(1);
}

console.log("workstream_a_http_evidence_start");
console.log(`bomi_api_url=${process.env.BOMI_API_URL.replace(/\/$/, "")}`);
console.log("r9_note=HTTP evidence validates pooler-backed session+RLS behaviour; catalog TEMP/EXECUTE matrix requires owner-authorised read-only SQL or dashboard inspection (not run here).");

const child = spawnSync(process.execPath, [assurance], {
  cwd: root,
  stdio: "inherit",
  env: process.env,
});
process.exit(child.status ?? 1);