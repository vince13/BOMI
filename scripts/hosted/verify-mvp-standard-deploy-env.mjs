#!/usr/bin/env node
/**
 * MVP standard deploy — verify local/CI env needed for post-deploy checks (presence only).
 * Does not validate Render/Vercel dashboards; see BOMI-MVP-STANDARD-DEPLOYMENT-PACKAGE-001.md.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const env = {};
const envPath = path.join(root, ".env.local");
try {
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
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
} catch {
  /* no .env.local */
}
for (const [k, v] of Object.entries(process.env)) {
  if (v?.trim()) env[k] = v.trim();
}

function present(name, min = 8) {
  return (env[name]?.trim() ?? "").length >= min;
}

const renderApi = [
  "DATABASE_URL_APP",
  "SUPABASE_JWT_SECRET",
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
];
const localVerify = [
  "DATABASE_ADMIN_URL",
  "SUPABASE_JWT_SECRET",
  "BOMI_API_URL",
];
const optionalPwaForms = ["BOMI_CUSTOMER_TEST_EMAIL", "BOMI_CUSTOMER_TEST_PASSWORD"];

const checks = {};
for (const k of localVerify) {
  checks[k] = present(k, k.includes("URL") ? 10 : 12);
}
checks.render_api_keys_in_local_or_dashboard =
  "Set on Render BOMI service (not required locally): " + renderApi.join(", ");
checks.optional_m6_pwa_forms = optionalPwaForms.every((k) => present(k, 5));

const ok = localVerify.every((k) => checks[k] === true);

console.log(
  JSON.stringify(
    {
      event: ok ? "mvp_verify_deploy_env_ok" : "mvp_verify_deploy_env_fail",
      ok,
      checks,
      vercel_must_not_have: ["SUPABASE_SERVICE_ROLE_KEY", "DATABASE_URL_APP", "R2_SECRET_ACCESS_KEY"],
      doc: "docs/implementation/BOMI-MVP-STANDARD-DEPLOYMENT-PACKAGE-001.md",
    },
    null,
    2,
  ),
);
process.exit(ok ? 0 : 1);