#!/usr/bin/env node
/** Production API acceptance for C-PKG-01 (no secrets logged). */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";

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
  if (v) env[t.slice(0, i)] = v;
}

const pwa = process.env.BOMI_PRODUCTION_PWA_URL ?? "https://bomi-murex.vercel.app";
const api = process.env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com";
const supabaseUrl = env.SUPABASE_URL?.replace(/\/$/, "");
const anon = env.SUPABASE_ANON_KEY;
const service = env.SUPABASE_SERVICE_ROLE_KEY;
const email = env.BOMI_CUSTOMER_TEST_EMAIL;
const password = env.BOMI_CUSTOMER_TEST_PASSWORD;
const tenantB = process.env.HOSTED_SEED_TENANT_B ?? "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const out = { ok: true, checks: {} };

async function loginRoute(body) {
  return fetch(`${pwa}/api/auth/customer/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

// Provisioned customer + wrong tenant
{
  const res = await loginRoute({ email, password, tenantId: tenantB });
  out.checks.cross_tenant_rejected = { status: res.status, pass: res.status === 403 };
  if (!out.checks.cross_tenant_rejected.pass) out.ok = false;
}

// Unprovisioned Supabase user (auth only)
const unprovEmail = `bomi-cpkg01-unprov-${randomBytes(4).toString("hex")}@hosted.acceptance`;
const unprovPassword = randomBytes(16).toString("base64url");
const createRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
  method: "POST",
  headers: {
    apikey: service,
    Authorization: `Bearer ${service}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ email: unprovEmail, password: unprovPassword, email_confirm: true }),
});
if (!createRes.ok) {
  out.checks.unprovisioned_setup = { pass: false, status: createRes.status };
  out.ok = false;
} else {
  const res = await loginRoute({ email: unprovEmail, password: unprovPassword });
  const json = await res.json().catch(() => ({}));
  out.checks.unprovisioned_rejected = {
    status: res.status,
    code: json.code,
    pass: res.status === 403 && json.code === "account_not_provisioned",
  };
  if (!out.checks.unprovisioned_rejected.pass) out.ok = false;
}

{
  const res = await fetch(`${pwa}/api/bomi/organisation/legal-entities`);
  out.checks.unauthenticated_proxy = { status: res.status, pass: res.status === 401 };
  if (!out.checks.unauthenticated_proxy.pass) out.ok = false;
}

console.log(JSON.stringify(out));
process.exit(out.ok ? 0 : 1);