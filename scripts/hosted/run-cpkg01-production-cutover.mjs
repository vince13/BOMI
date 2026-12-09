#!/usr/bin/env node
/**
 * One-shot C-PKG-01 production cutover (no secrets logged).
 * Requires gitignored root .env.local + Vercel CLI auth.
 *
 * Steps: verify env → Vercel production env → redeploy → provision → ES256 verify → operator A2–A7
 * Browser acceptance: run Playwright production spec separately (see package.json script).
 */
import { execSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const webDir = path.join(root, "apps/web");

function loadEnv() {
  const env = { ...process.env };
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
  return env;
}

function runNode(script, extraEnv = {}) {
  const result = spawnSync("node", [script], {
    cwd: root,
    env: { ...process.env, ...extraEnv },
    encoding: "utf8",
  });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  return result.status ?? 1;
}

function vercelEnvAdd(name, value, target = "production") {
  const input = spawnSync(
    "npx",
    ["vercel", "env", "add", name, target, "--force"],
    {
      cwd: webDir,
      input: value,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    },
  );
  if (input.status !== 0) {
    console.error(JSON.stringify({ ok: false, step: "vercel_env_add", name, stderr: input.stderr?.slice(0, 200) }));
    return false;
  }
  return true;
}

const env = loadEnv();
const verify = JSON.parse(
  execSync("node scripts/hosted/verify-cpkg01-env.mjs", {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, ...env },
  }),
);
if (!verify.ok) {
  console.log(JSON.stringify({ ok: false, step: "verify_env", verify }));
  process.exit(1);
}

const supabaseUrl = env.SUPABASE_URL.replace(/\/$/, "");
const vercelPairs = [
  ["SUPABASE_URL", supabaseUrl],
  ["SUPABASE_ANON_KEY", env.SUPABASE_ANON_KEY],
  ["BOMI_CUSTOMER_AUTH_ENABLED", "true"],
];
if (env.BOMI_API_URL) vercelPairs.unshift(["BOMI_API_URL", env.BOMI_API_URL]);

console.log(JSON.stringify({ ok: true, step: "vercel_env_start", names: vercelPairs.map((p) => p[0]) }));
for (const [name, value] of vercelPairs) {
  if (!vercelEnvAdd(name, value)) process.exit(1);
}

console.log(JSON.stringify({ ok: true, step: "vercel_deploy_prod" }));
const deploy = spawnSync("npx", ["vercel", "deploy", "--prod", "--yes"], {
  cwd: root,
  encoding: "utf8",
  stdio: "inherit",
});
if (deploy.status !== 0) process.exit(1);

if (runNode("scripts/hosted/provision-cpkg01-customer.mjs") !== 0) process.exit(1);
if (runNode("scripts/hosted/c-pkg-01-jwt-es256-verify.mjs") !== 0) process.exit(1);
if (runNode("scripts/hosted/hosted-assurance-a2-a7.mjs") !== 0) process.exit(1);

console.log(JSON.stringify({ ok: true, step: "cutover_api_complete", note: "Run production Playwright browser suite next." }));