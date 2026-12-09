#!/usr/bin/env node
/** Print presence-only check for C-PKG-01 production cutover env (no secret values). */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const env = {};
for (const line of readFileSync(path.join(root, ".env.local"), "utf8").split("\n")) {
  const t = line.trim();
  if (!t || t.startsWith("#")) continue;
  const i = t.indexOf("=");
  if (i < 0) continue;
  let v = t.slice(i + 1).trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    v = v.slice(1, -1);
  }
  if (v) env[t.slice(0, i)] = v;
}
for (const [k, v] of Object.entries(process.env)) {
  if (v?.trim()) env[k] = v.trim();
}

function ok(name, min = 12) {
  const v = env[name]?.trim() ?? "";
  return v.length >= min;
}

const report = {
  ok: true,
  SUPABASE_URL: ok("SUPABASE_URL", 10),
  SUPABASE_ANON_KEY: ok("SUPABASE_ANON_KEY", 40),
  SUPABASE_SERVICE_ROLE_KEY: ok("SUPABASE_SERVICE_ROLE_KEY", 40),
  BOMI_CUSTOMER_TEST_EMAIL: ok("BOMI_CUSTOMER_TEST_EMAIL", 5),
  BOMI_CUSTOMER_TEST_PASSWORD: ok("BOMI_CUSTOMER_TEST_PASSWORD", 8),
  DATABASE_ADMIN_URL: ok("DATABASE_ADMIN_URL", 10),
  BOMI_API_URL: (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").length > 10,
};

for (const [k, v] of Object.entries(report)) {
  if (k === "ok") continue;
  if (!v) report.ok = false;
}

console.log(JSON.stringify(report));