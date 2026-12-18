#!/usr/bin/env node
/**
 * Read-only hosted pilot UAT (GET-only, no order creation).
 * Run: node scripts/hosted/hosted-pilot-readonly-uat.mjs
 */
import { loadEnvLocal } from "../database/load-env-local.mjs";
import { execFileSync } from "node:child_process";

loadEnvLocal();

const api = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");
const pwa = (process.env.BOMI_PRODUCTION_PWA_URL ?? "https://bomi-murex.vercel.app").replace(/\/$/, "");
const tenant = process.env.HOSTED_PILOT_UAT_TENANT?.trim() ?? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const adminSub = process.env.HOSTED_PILOT_UAT_SUBJECT?.trim() ?? "66666666-6666-4666-8666-666666666666";
const tenantB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const foreignSub = "33333333-3333-4333-8333-333333333333";

function mint(sub) {
  return execFileSync("node", ["scripts/hosted/mint-operator-hs256-jwt.mjs", sub], { encoding: "utf8" })
    .split("\n")
    .find((l) => l.startsWith("token="))
    ?.slice(6);
}

async function apiGet(token, tenantId, path) {
  const res = await fetch(`${api}${path}`, {
    headers: {
      authorization: `Bearer ${token}`,
      "x-tenant-id": tenantId,
      accept: "application/json",
    },
    signal: AbortSignal.timeout(45_000),
  });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

async function pwaReach(path) {
  const res = await fetch(`${pwa}${path}`, { redirect: "manual", signal: AbortSignal.timeout(45_000) });
  return { status: res.status, location: res.headers.get("location") };
}

const results = [];

{
  const r = await fetch(`${api}/health/grant-routing`);
  const body = await r.json();
  const ok = r.ok && body?.checks?.commerce_storefront_write_grantable === true;
  results.push({ check: "api_health_grant_routing", ok, status: r.status, detail: body?.buildCommit?.slice(0, 7) });
}

const adminJwt = mint(adminSub);
if (!adminJwt) {
  console.error("mint failed");
  process.exit(1);
}

for (const [name, path] of [
  ["commerce_storefronts_list", "/api/v1/commerce/storefronts"],
  ["commerce_orders_list", "/api/v1/commerce/orders?limit=5"],
  ["org_permissions_catalogue", "/api/v1/organisation/permissions"],
  ["operational_inv_summary", "/api/v1/operational/inventory/operational-summary"],
]) {
  const r = await apiGet(adminJwt, tenant, path);
  const ok = r.status === 200;
  results.push({ check: name, ok, status: r.status });
}

{
  const foreignJwt = mint(foreignSub);
  const r = await apiGet(foreignJwt, tenantB, "/api/v1/commerce/storefronts");
  const denied = r.status === 403 || r.status === 401;
  results.push({ check: "cross_tenant_storefront_list_denied", ok: denied, status: r.status });
}

for (const [name, path] of [
  ["pwa_login", "/login"],
  ["pwa_storefront_redirect_unauth", "/storefront"],
  ["pwa_orders_redirect_unauth", "/orders"],
]) {
  const r = await pwaReach(path);
  const ok = r.status === 200 || r.status === 307 || r.status === 308;
  results.push({ check: name, ok, status: r.status, location: r.location });
}

const failed = results.filter((r) => !r.ok);
for (const row of results) {
  console.log(`${row.check}=${row.ok ? "PASS" : "FAIL"} status=${row.status}${row.location ? ` location=${row.location}` : ""}${row.detail ? ` commit=${row.detail}` : ""}`);
}
console.log(JSON.stringify({ api, pwa, tenant, results, failed: failed.length }, null, 2));
process.exit(failed.length ? 1 : 0);