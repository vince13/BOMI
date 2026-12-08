#!/usr/bin/env node
/** Inspect hosted auth.users linkage and JWT round-trip (no secrets printed). */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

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

const supabaseUrl = (env.SUPABASE_URL ?? "").replace(/\/$/, "");
const issuer = env.SUPABASE_JWT_ISSUER ?? `${supabaseUrl}/auth/v1`;
const audience = env.SUPABASE_JWT_AUDIENCE ?? "authenticated";
const anon = env.SUPABASE_ANON_KEY?.trim();

const { Client } = pg;
const client = new Client({
  connectionString: env.DATABASE_ADMIN_URL,
  ssl: process.env.SUPABASE_POOLER_SSL_NO_VERIFY === "1" ? { rejectUnauthorized: false } : undefined,
});
await client.connect();
const users = await client.query(
  `SELECT id::text AS auth_id, email FROM auth.users ORDER BY created_at DESC LIMIT 10`,
);
const accounts = await client.query(
  `SELECT id::text AS user_account_id, supabase_user_id::text FROM public.user_accounts
   WHERE supabase_user_id IS NOT NULL ORDER BY created_at DESC LIMIT 10`,
);
const fn = await client.query(
  `SELECT p.proname, pg_get_userbyid(p.proowner) AS owner, p.prosecdef
   FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'bomi' AND p.proname IN ('authorised_tenant_labels', 'user_account_for_subject')`,
);
await client.end();

let passwordGrant = { httpStatus: null, tokenAlg: null, verifyOk: false };
if (anon && env.BOMI_CUSTOMER_TEST_EMAIL && env.BOMI_CUSTOMER_TEST_PASSWORD) {
  const res = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: anon,
      Authorization: `Bearer ${anon}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: env.BOMI_CUSTOMER_TEST_EMAIL,
      password: env.BOMI_CUSTOMER_TEST_PASSWORD,
    }),
  });
  passwordGrant.httpStatus = res.status;
  const body = await res.json().catch(() => ({}));
  if (body.access_token) {
    const header = JSON.parse(
      Buffer.from(body.access_token.split(".")[0], "base64url").toString("utf8"),
    );
    passwordGrant.tokenAlg = header.alg ?? null;
    const apiRes = await fetch(`${env.BOMI_API_URL ?? "https://bomi-gtxf.onrender.com"}/api/v1/tenants`, {
      headers: { authorization: `Bearer ${body.access_token}` },
    });
    passwordGrant.verifyOk = apiRes.status === 200;
    passwordGrant.api_tenants_status = apiRes.status;
  }
}

console.log(
  JSON.stringify({
    ok: true,
    auth_users_sample_count: users.rowCount,
    auth_users: users.rows.map((r) => ({ auth_id: r.auth_id, email: r.email })),
    linked_accounts_sample: accounts.rows,
    bomi_functions: fn.rows,
    password_grant: passwordGrant,
    vercel_customer_env_required: [
      "BOMI_API_URL",
      "SUPABASE_URL",
      "SUPABASE_ANON_KEY",
      "BOMI_CUSTOMER_AUTH_ENABLED",
    ],
  }),
);