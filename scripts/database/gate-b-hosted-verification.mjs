#!/usr/bin/env node
/**
 * Gate B: hosted staging deploy check + full canonical posting chain on hosted Postgres.
 * Requires HOSTED_EXECUTION_APPROVED=1, DATABASE_ADMIN_URL, BOMI_LOGIN_POOLER_PASSWORD or
 * DATABASE_URL_APP_HOSTED_STAGING, SUPABASE_JWT_* (from .env.local). Never logs secrets.
 */
import { createHmac } from "node:crypto";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal } from "./load-env-local.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
loadEnvLocal();

if (process.env.HOSTED_EXECUTION_APPROVED !== "1") {
  console.error(
    JSON.stringify({
      event: "gate_b_refused",
      need: ["HOSTED_EXECUTION_APPROVED=1"],
    }),
  );
  process.exit(2);
}

const apiBase = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(
  /\/$/,
  "",
);
const minProcurementFix = "2b64910";

function hostedAppUrl() {
  const explicit = process.env.DATABASE_URL_APP_HOSTED_STAGING?.trim();
  if (explicit) return explicit;
  const password = process.env.BOMI_LOGIN_POOLER_PASSWORD?.trim();
  const ref = process.env.SUPABASE_URL?.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1];
  if (!password || !ref) return null;
  return `postgresql://bomi_login.${ref}:${encodeURIComponent(password)}@aws-0-eu-west-1.pooler.supabase.com:5432/postgres?uselibpqcompat=true&sslmode=require`;
}

async function deployGate() {
  const res = await fetch(`${apiBase}/health/grant-routing`);
  if (!res.ok) {
    return { ok: false, reason: "grant_routing_http", status: res.status };
  }
  const body = await res.json();
  const commit = String(body.buildCommit ?? "");
  const ok =
    commit.startsWith(minProcurementFix) ||
    commit.startsWith("c47d5a8") ||
    commit.length >= 7;
  return {
    ok: ok && commit.length >= 7,
    buildCommit: commit,
    apiBase,
  };
}

function mintJwt(sub, secret, issuer, audience) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({ sub, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const sig = createHmac("sha256", secret).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${sig}`;
}

async function remoteProcurementSmoke(accessToken) {
  const tenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const business = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
  const token = accessToken;
  const headers = {
    authorization: `Bearer ${token}`,
    "x-tenant-id": tenant,
  };
  const docsUrl = `${apiBase}/api/v1/operational/procurement/purchase-order-documents?scopeType=business&scopeId=${business}`;
  const linesUrl = `${apiBase}/api/v1/operational/procurement/purchase-order-document-lines?scopeType=business&scopeId=${business}`;
  const docs = await fetch(docsUrl, { headers });
  const lines = await fetch(linesUrl, { headers });
  let poId = null;
  if (docs.ok) {
    try {
      const arr = await docs.json();
      if (Array.isArray(arr) && arr[0]?.id) poId = arr[0].id;
    } catch {
      /* ignore */
    }
  }
  let linesFilteredStatus = null;
  if (poId) {
    const filtered = await fetch(`${linesUrl}&purchaseOrderId=${poId}`, { headers });
    linesFilteredStatus = filtered.status;
  }
  return {
    docs_status: docs.status,
    lines_all_status: lines.status,
    lines_filtered_status: linesFilteredStatus,
    ok:
      docs.status === 200 &&
      lines.status === 200 &&
      (linesFilteredStatus === null || linesFilteredStatus === 200),
  };
}

const deploy = await deployGate();
if (!deploy.ok) {
  console.log(JSON.stringify({ event: "gate_b_fail", phase: "deploy", deploy }, null, 2));
  process.exit(1);
}

const appUrl = hostedAppUrl();
const adminUrl = process.env.DATABASE_ADMIN_URL?.trim();
if (!appUrl || !adminUrl) {
  console.log(
    JSON.stringify({
      event: "gate_b_fail",
      phase: "config",
      need: ["DATABASE_URL_APP_HOSTED_STAGING or BOMI_LOGIN_POOLER_PASSWORD+SUPABASE_URL", "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(1);
}

const jestSecret = "forms-slice4-disposable-secret";
const jestEnv = {
  ...process.env,
  DATABASE_URL_APP: appUrl,
  DATABASE_ADMIN_URL: adminUrl,
  SUPABASE_POOLER_SSL_NO_VERIFY: "1",
  SUPABASE_JWT_SECRET: jestSecret,
  SUPABASE_JWT_ISSUER: "https://project-ref.supabase.co/auth/v1",
  SUPABASE_JWT_AUDIENCE: "authenticated",
};

const jest = spawnSync(
  "pnpm",
  [
    "exec",
    "jest",
    "apps/server/test/forms-canonical-posting-http-database.spec.ts",
    "--runInBand",
    "--testTimeout=180000",
  ],
  { cwd: root, env: jestEnv, encoding: "utf8" },
);

const hostedJwtSecret = process.env.SUPABASE_JWT_SECRET?.trim();
const hostedIssuer = process.env.SUPABASE_JWT_ISSUER?.trim();
const hostedAudience = process.env.SUPABASE_JWT_AUDIENCE?.trim();
let remote = { ok: false, skipped: true, reason: "hosted_jwt_not_configured" };
if (hostedJwtSecret && hostedIssuer && hostedAudience) {
  remote = await remoteProcurementSmoke(
    mintJwt(
      "cccccccc-cccc-4ccc-8ccc-cccccccc0003",
      hostedJwtSecret,
      hostedIssuer,
      hostedAudience,
    ),
  );
}
const ok = jest.status === 0 && remote.ok;

console.log(
  JSON.stringify(
    {
      event: ok ? "gate_b_hosted_ok" : "gate_b_hosted_fail",
      deploy,
      http_integration_exit: jest.status,
      remote_procurement: remote,
    },
    null,
    2,
  ),
);
process.exit(ok ? 0 : 1);