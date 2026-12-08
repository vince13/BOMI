#!/usr/bin/env node
/** Live ES256 round-trip: password grant -> Nest /api/v1/tenants (no token logged). */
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
  env[t.slice(0, i)] = v;
}

const api = process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com";
const supabaseUrl = env.SUPABASE_URL?.replace(/\/$/, "");
const anon = env.SUPABASE_ANON_KEY?.trim();
const email = env.BOMI_CUSTOMER_TEST_EMAIL?.trim();
const password = env.BOMI_CUSTOMER_TEST_PASSWORD?.trim();

if (!anon || !email || !password) {
  console.log(JSON.stringify({ ok: false, reason: "missing_customer_test_env" }));
  process.exit(1);
}

const grantRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
  method: "POST",
  headers: {
    apikey: anon,
    Authorization: `Bearer ${anon}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ email, password }),
});
const grant = await grantRes.json().catch(() => ({}));
if (!grant.access_token) {
  console.log(JSON.stringify({ ok: false, step: "password_grant", status: grantRes.status }));
  process.exit(1);
}
const alg = JSON.parse(
  Buffer.from(grant.access_token.split(".")[0], "base64url").toString("utf8"),
).alg;

const tenantsRes = await fetch(`${api}/api/v1/tenants`, {
  headers: { authorization: `Bearer ${grant.access_token}` },
});
const tenantsBody = await tenantsRes.json().catch(() => null);

console.log(
  JSON.stringify({
    ok: tenantsRes.status === 200,
    token_alg: alg,
    tenants_status: tenantsRes.status,
    tenant_count: Array.isArray(tenantsBody) ? tenantsBody.length : null,
    sample_has_legal_name:
      Array.isArray(tenantsBody) &&
      tenantsBody[0] &&
      typeof tenantsBody[0].legalName === "string",
  }),
);