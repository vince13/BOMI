#!/usr/bin/env node
/** Hosted staging: vendor → procurement promotion HTTP+DB (10 tests). */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "./load-env-local.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
loadEnvLocal();

if (process.env.HOSTED_EXECUTION_APPROVED !== "1") {
  console.error(JSON.stringify({ event: "gate_vendor_promotion_refused", need: ["HOSTED_EXECUTION_APPROVED=1"] }));
  process.exit(2);
}

const apiBase = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");

function hostedAppUrl() {
  const explicit = process.env.DATABASE_URL_APP_HOSTED_STAGING?.trim();
  if (explicit) return explicit;
  const password = process.env.BOMI_LOGIN_POOLER_PASSWORD?.trim();
  const ref = process.env.SUPABASE_URL?.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1];
  if (!password || !ref) return null;
  return `postgresql://bomi_login.${ref}:${encodeURIComponent(password)}@aws-0-eu-west-1.pooler.supabase.com:5432/postgres?uselibpqcompat=true&sslmode=require`;
}

async function deployGate() {
  const res = await fetch(`${apiBase}/health`);
  return { ok: res.ok, status: res.status, apiBase };
}

const deploy = await deployGate();
const appUrl = hostedAppUrl();
const adminUrl = process.env.DATABASE_ADMIN_URL?.trim();
if (!deploy.ok || !appUrl || !adminUrl) {
  console.log(JSON.stringify({ event: "gate_vendor_promotion_fail", phase: "preflight", deploy, hasAppUrl: Boolean(appUrl), hasAdminUrl: Boolean(adminUrl) }));
  process.exit(1);
}

const jestEnv = {
  ...process.env,
  DATABASE_URL_APP: appUrl,
  DATABASE_ADMIN_URL: adminUrl,
  SUPABASE_POOLER_SSL_NO_VERIFY: "1",
  SUPABASE_JWT_SECRET: "forms-slice4-disposable-secret",
  SUPABASE_JWT_ISSUER: "https://project-ref.supabase.co/auth/v1",
  SUPABASE_JWT_AUDIENCE: "authenticated",
  FORMS_POSTING_STALE_SECONDS: "0",
};

const jest = spawnSync(
  "pnpm",
  [
    "exec",
    "jest",
    "apps/server/test/forms-vendor-procurement-promotion-http-database.spec.ts",
    "--runInBand",
    "--testTimeout=180000",
  ],
  { cwd: root, env: jestEnv, encoding: "utf8" },
);

const ok = jest.status === 0;
console.log(
  JSON.stringify(
    {
      event: ok ? "gate_vendor_promotion_hosted_ok" : "gate_vendor_promotion_hosted_fail",
      deploy,
      http_integration_exit: jest.status,
    },
    null,
    2,
  ),
);
process.exit(ok ? 0 : 1);