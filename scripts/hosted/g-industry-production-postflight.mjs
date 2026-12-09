#!/usr/bin/env node
/** G-INDUSTRY: SQL grant row proof + production effective-permissions API (18 codes). */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import pg from "pg";
import {
  G_C4_BUSINESS,
  G_C4_TENANT,
  G_C4_ADMIN_USER_ACCOUNT,
  G_INDUSTRY_EXPECTED_PERMISSION_CODES,
  runIndustrySqlGrantCodesPostflight,
  runIndustryApiEffectivePermissionsPostflight,
} from "../database/g-industry-postflight.mjs";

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

const adminUrl = process.env.DATABASE_ADMIN_URL?.trim() ?? env.DATABASE_ADMIN_URL?.trim();
const api = (process.env.BOMI_API_URL ?? env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(
  /\/$/,
  "",
);
const tenant = process.env.HOSTED_SEED_TENANT ?? G_C4_TENANT;
const business = process.env.HOSTED_ASSURANCE_BUSINESS ?? G_C4_BUSINESS;

const mintOut = execFileSync(
  "node",
  ["scripts/hosted/mint-operator-hs256-jwt.mjs", "66666666-6666-4666-8666-666666666666"],
  {
    env: {
      ...process.env,
      SUPABASE_JWT_SECRET: env.SUPABASE_JWT_SECRET,
      SUPABASE_JWT_ISSUER: env.SUPABASE_JWT_ISSUER,
      SUPABASE_JWT_AUDIENCE: env.SUPABASE_JWT_AUDIENCE,
    },
    encoding: "utf8",
    cwd: root,
  },
);
const jwt = mintOut.split("\n").find((l) => l.startsWith("token="))?.slice(6);
if (!jwt) {
  console.error(JSON.stringify({ event: "g_industry_postflight_failed", reason: "jwt_mint_failed" }));
  process.exit(2);
}

const report = { event: "g_industry_postflight", sql: null, api: null };

if (adminUrl) {
  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  const sql = await runIndustrySqlGrantCodesPostflight(
    client,
    tenant,
    G_C4_ADMIN_USER_ACCOUNT,
    business,
  );
  await client.end();
  report.sql = {
    ok: sql.verification.ok,
    foundCount: sql.verification.foundCount,
    missing: sql.verification.missing,
  };
}

const apiResult = await runIndustryApiEffectivePermissionsPostflight({
  apiBaseUrl: api,
  bearerToken: jwt,
  tenantId: tenant,
  businessId: business,
});
report.api = {
  ok: apiResult.verification.ok,
  foundCount: apiResult.verification.foundCount,
  missing: apiResult.verification.missing,
  expectedCount: G_INDUSTRY_EXPECTED_PERMISSION_CODES.length,
};

const ok = (report.sql?.ok !== false) && report.api.ok;
report.event = ok ? "g_industry_postflight_ok" : "g_industry_postflight_incomplete";
console.log(JSON.stringify(report));
process.exit(ok ? 0 : 1);