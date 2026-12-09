#!/usr/bin/env node
/** Write SUPABASE_ANON_KEY + SUPABASE_SERVICE_ROLE_KEY into root .env.local from linked CLI (no stdout secrets). */
import { execSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const staging = path.join(root, "infrastructure/staging");
const envPath = path.join(root, ".env.local");
const ref = "wadhuazwjgyvdcfceunu";

const raw = spawnSync(
  "npx",
  ["--yes", "supabase@2", "projects", "api-keys", "--project-ref", ref],
  { cwd: staging, encoding: "utf8", env: process.env },
);
if (raw.status !== 0) {
  console.error(JSON.stringify({ ok: false, step: "supabase_api_keys" }));
  process.exit(1);
}
const parsed = JSON.parse(raw.stdout);
const anon = parsed.keys?.find((k) => k.id === "anon" || k.name === "anon")?.api_key;
const service = parsed.keys?.find((k) => k.id === "service_role" || k.name === "service_role")?.api_key;
if (!anon || !service) {
  console.error(JSON.stringify({ ok: false, step: "parse_keys" }));
  process.exit(1);
}

function upsert(lines, key, value) {
  const prefix = `${key}=`;
  let found = false;
  const out = lines.map((line) => {
    if (line.startsWith(prefix)) {
      found = true;
      return `${key}=${value}`;
    }
    return line;
  });
  if (!found) out.push(`${key}=${value}`);
  return out;
}

let lines = readFileSync(envPath, "utf8").split("\n");
lines = upsert(lines, "SUPABASE_ANON_KEY", anon);
lines = upsert(lines, "SUPABASE_SERVICE_ROLE_KEY", service);
writeFileSync(envPath, lines.join("\n"));
console.log(JSON.stringify({ ok: true, wrote: ["SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"] }));