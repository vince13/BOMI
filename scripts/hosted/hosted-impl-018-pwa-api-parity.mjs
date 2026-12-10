#!/usr/bin/env node
/** PWA proxy parity — same API surface management pages use (hosted Nest). */
import { loadEnvLocal } from "../database/load-env-local.mjs";
import { PILOT } from "./hosted-impl-018-pilot-ids.mjs";
import { mintSupabaseJwt } from "./hosted-jwt.mjs";

loadEnvLocal();
const base = (process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com").replace(/\/$/, "");

async function get(path, subject) {
  const res = await fetch(`${base}${path}`, {
    headers: {
      authorization: `Bearer ${mintSupabaseJwt(subject)}`,
      "x-tenant-id": PILOT.tenantId,
      accept: "application/json",
    },
    signal: AbortSignal.timeout(60_000),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

const endpoints = [
  ["/api/v1/organisation/access-grants", "access_grants"],
  ["/api/v1/organisation/role-templates", "role_templates"],
  ["/api/v1/organisation/directory/user-accounts", "directory_user_accounts"],
  ["/api/v1/workforce/members", "workforce_members"],
  ["/api/v1/onboarding", "onboarding_list"],
];

const results = [];
for (const [path, name] of endpoints) {
  const r = await get(path, PILOT.operatorSubject);
  const ok = r.status === 200;
  results.push({ name, path, ok, status: r.status });
  console.log(`${name}=${ok ? "PASS" : "FAIL"} status=${r.status}`);
}

const failed = results.filter((r) => !r.ok);
process.exit(failed.length ? 1 : 0);