#!/usr/bin/env node
/** Reports Supabase JWT signing mode without printing secrets or tokens. */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const envPath = path.join(root, ".env.local");
const env = {};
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
    env[t.slice(0, i)] = v;
  }
} catch {
  /* optional */
}

const supabaseUrl = (env.SUPABASE_URL ?? "https://wadhuazwjgyvdcfceunu.supabase.co").replace(
  /\/$/,
  "",
);
const jwksUrl = `${supabaseUrl}/auth/v1/.well-known/jwks.json`;
const jwksRes = await fetch(jwksUrl);
const jwks = await jwksRes.json().catch(() => ({}));
const algs = Array.isArray(jwks.keys) ? [...new Set(jwks.keys.map((k) => k.alg).filter(Boolean))] : [];

let grantAlg = null;
let grantStatus = null;
const anon = env.SUPABASE_ANON_KEY?.trim();
const email = env.BOMI_CUSTOMER_TEST_EMAIL?.trim();
const password = env.BOMI_CUSTOMER_TEST_PASSWORD?.trim();
if (anon && email && password) {
  const tokenRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: anon,
      Authorization: `Bearer ${anon}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  });
  grantStatus = tokenRes.status;
  const body = await tokenRes.json().catch(() => ({}));
  if (body.access_token) {
    const header = JSON.parse(
      Buffer.from(body.access_token.split(".")[0], "base64url").toString("utf8"),
    );
    grantAlg = header.alg ?? null;
  }
}

console.log(
  JSON.stringify({
    ok: true,
    supabase_url: supabaseUrl,
    jwks_http_status: jwksRes.status,
    jwks_key_algorithms: algs,
    password_grant_http_status: grantStatus,
    password_grant_token_alg: grantAlg,
    hs256_secret_configured_locally: Boolean(env.SUPABASE_JWT_SECRET?.trim()),
  }),
);