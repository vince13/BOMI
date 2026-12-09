#!/usr/bin/env node
/**
 * G-C4 API post-flight only — proves all 12 expected permissions at assurance business
 * via GET /api/v1/operational/effective-permissions (not SQL grant rows alone).
 *
 * Env:
 *   BOMI_API_URL          — Nest API origin
 *   HOSTED_ASSURANCE_ADMIN_JWT — admin JWT (sub 66666666-…); Bearer prefix optional
 *   HOSTED_SEED_TENANT    — default aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa
 *   HOSTED_ASSURANCE_BUSINESS — default …aaab
 *
 * Optional SQL cross-check (postgres admin URL):
 *   DATABASE_ADMIN_URL + run with --sql
 */
import pg from "pg";
import {
  G_C4_ADMIN_USER_ACCOUNT,
  G_C4_BUSINESS,
  G_C4_TENANT,
  runApiEffectivePermissionsPostflight,
  runSqlGrantCodesPostflight,
} from "./g-c4-postflight.mjs";

const { Client } = pg;

const tenant = process.env.HOSTED_SEED_TENANT ?? G_C4_TENANT;
const business = process.env.HOSTED_ASSURANCE_BUSINESS ?? G_C4_BUSINESS;
const apiUrl = process.env.BOMI_API_URL?.trim();
const jwt = process.env.HOSTED_ASSURANCE_ADMIN_JWT?.trim();
const includeSql = process.argv.includes("--sql");

if (!apiUrl || !jwt) {
  console.error(
    JSON.stringify({
      event: "g_c4_postflight_failed",
      reason: "missing_env",
      need: ["BOMI_API_URL", "HOSTED_ASSURANCE_ADMIN_JWT"],
    }),
  );
  process.exit(2);
}

/** @type {Record<string, unknown>} */
const report = {
  event: "g_c4_postflight_ok",
  tenant,
  business,
  expectedPermissionCount: 12,
};

let exitCode = 0;

try {
  const api = await runApiEffectivePermissionsPostflight({
    apiBaseUrl: apiUrl,
    bearerToken: jwt,
    tenantId: tenant,
    businessId: business,
  });
  report.api = {
    ok: api.verification.ok,
    foundCount: api.verification.foundCount,
    missing: api.verification.missing,
    found: api.verification.found,
  };
  if (!api.verification.ok) {
    report.event = "g_c4_postflight_failed";
    report.reason = "effective_permissions_incomplete";
    exitCode = 1;
  }
} catch (error) {
  console.error(
    JSON.stringify({
      event: "g_c4_postflight_failed",
      reason: "api_error",
      message: error instanceof Error ? error.message : String(error),
    }),
  );
  process.exit(1);
}

if (includeSql) {
  const adminUrl = process.env.DATABASE_ADMIN_URL?.trim();
  if (!adminUrl) {
    console.error(JSON.stringify({ event: "g_c4_postflight_failed", reason: "missing_DATABASE_ADMIN_URL" }));
    process.exit(2);
  }
  const client = new Client({ connectionString: adminUrl });
  await client.connect();
  try {
    const sql = await runSqlGrantCodesPostflight(client, tenant, G_C4_ADMIN_USER_ACCOUNT, business);
    report.sql = {
      ok: sql.verification.ok,
      foundCount: sql.verification.foundCount,
      missing: sql.verification.missing,
      extra: sql.verification.extra,
      found: sql.verification.found,
      note: "SQL rows are necessary but not sufficient; api.ok must be true for G-C4 sign-off.",
    };
    if (!sql.verification.ok && exitCode === 0) {
      report.event = "g_c4_postflight_failed";
      report.reason = "sql_grant_rows_incomplete";
      exitCode = 1;
    }
  } finally {
    await client.end();
  }
}

console.log(JSON.stringify(report, null, 0));
process.exit(exitCode);