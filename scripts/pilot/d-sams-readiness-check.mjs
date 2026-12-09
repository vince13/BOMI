#!/usr/bin/env node
/** GATE-DSAMS engineering prerequisite check (no mutations). */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import {
  runSqlGrantCodesPostflight,
  G_C4_TENANT,
  G_C4_ADMIN_USER_ACCOUNT,
  G_C4_BUSINESS,
} from "../database/g-c4-postflight.mjs";
import {
  runIndustrySqlGrantCodesPostflight,
  G_INDUSTRY_EXPECTED_PERMISSION_CODES,
} from "../database/g-industry-postflight.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const env = {};
try {
  for (const line of readFileSync(path.join(root, ".env.local"), "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i < 0) continue;
    let v = t.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (v) env[t.slice(0, i)] = v;
  }
} catch {
  /* optional */
}

const api = (process.env.BOMI_API_URL ?? env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(
  /\/$/,
  "",
);
const report = { event: "d_sams_readiness_check", checks: [] };

function record(name, ok, detail = {}) {
  report.checks.push({ name, ok, ...detail });
}

const customerEmail = process.env.BOMI_CUSTOMER_TEST_EMAIL ?? env.BOMI_CUSTOMER_TEST_EMAIL;
const customerPassword = process.env.BOMI_CUSTOMER_TEST_PASSWORD ?? env.BOMI_CUSTOMER_TEST_PASSWORD;
record("customer_test_credentials", Boolean(customerEmail && customerPassword));

try {
  const res = await fetch(`${api}/health`, { signal: AbortSignal.timeout(15_000) });
  record("api_health", res.ok, { status: res.status });
} catch (error) {
  record("api_health", false, { error: String(error) });
}

const adminUrl = process.env.DATABASE_ADMIN_URL?.trim() ?? env.DATABASE_ADMIN_URL?.trim();
if (adminUrl) {
  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  const g4 = await runSqlGrantCodesPostflight(client, G_C4_TENANT, G_C4_ADMIN_USER_ACCOUNT, G_C4_BUSINESS);
  const gi = await runIndustrySqlGrantCodesPostflight(
    client,
    G_C4_TENANT,
    G_C4_ADMIN_USER_ACCOUNT,
    G_C4_BUSINESS,
  );
  await client.end();
  record("g_c4_sql_grants", g4.verification.ok, {
    found: g4.verification.foundCount,
    expected: 12,
  });
  record("g_industry_sql_grants", gi.verification.ok, {
    found: gi.verification.foundCount,
    expected: G_INDUSTRY_EXPECTED_PERMISSION_CODES.length,
  });
} else {
  record("g_c4_sql_grants", false, { skipped: "DATABASE_ADMIN_URL missing" });
  record("g_industry_sql_grants", false, { skipped: "DATABASE_ADMIN_URL missing" });
}

const allOk = report.checks.every((c) => c.ok);
report.event = allOk ? "d_sams_readiness_ok" : "d_sams_readiness_gaps";
console.log(JSON.stringify(report, null, 2));
process.exit(allOk ? 0 : 1);