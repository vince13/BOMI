#!/usr/bin/env node
/**
 * Provision one test customer: Supabase Auth user + BOMI user_accounts + tenant_membership.
 * Does not alter assurance operator mapping (66666666… / 55555555…).
 *
 * Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (server-only),
 *      BOMI_CUSTOMER_TEST_EMAIL, BOMI_CUSTOMER_TEST_PASSWORD,
 *      DATABASE_ADMIN_URL, SUPABASE_POOLER_SSL_NO_VERIFY=1 optional
 * Optional: HOSTED_SEED_TENANT (default assurance tenant)
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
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

const supabaseUrl = env.SUPABASE_URL?.replace(/\/$/, "");
const serviceRole = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const email = env.BOMI_CUSTOMER_TEST_EMAIL?.trim();
const password = env.BOMI_CUSTOMER_TEST_PASSWORD?.trim();
const tenantId = process.env.HOSTED_SEED_TENANT ?? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

if (!supabaseUrl || !serviceRole || !email || !password) {
  console.error(
    JSON.stringify({
      ok: false,
      error: "missing_env",
      need: ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "BOMI_CUSTOMER_TEST_EMAIL", "BOMI_CUSTOMER_TEST_PASSWORD"],
    }),
  );
  process.exit(1);
}

const createRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
  method: "POST",
  headers: {
    apikey: serviceRole,
    Authorization: `Bearer ${serviceRole}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ email, password, email_confirm: true }),
});
const created = await createRes.json().catch(() => ({}));
if (!createRes.ok && createRes.status !== 422) {
  console.error(JSON.stringify({ ok: false, step: "auth_create", status: createRes.status, code: created.code }));
  process.exit(1);
}

let authUserId = created.id ?? created.user?.id;
if (!authUserId && createRes.status === 422) {
  const listRes = await fetch(`${supabaseUrl}/auth/v1/admin/users?email=${encodeURIComponent(email)}`, {
    headers: { apikey: serviceRole, Authorization: `Bearer ${serviceRole}` },
  });
  const list = await listRes.json().catch(() => ({}));
  authUserId = list.users?.[0]?.id;
}
if (!authUserId) {
  console.error(JSON.stringify({ ok: false, step: "auth_resolve_user_id" }));
  process.exit(1);
}

const userAccountId = process.env.BOMI_CUSTOMER_TEST_USER_ACCOUNT_ID ?? randomUUID();
const { Client } = pg;
const client = new Client({
  connectionString: env.DATABASE_ADMIN_URL,
  ssl: process.env.SUPABASE_POOLER_SSL_NO_VERIFY === "1" ? { rejectUnauthorized: false } : undefined,
});
await client.connect();
await client.query("BEGIN");
try {
  await client.query(
    `INSERT INTO user_accounts (id, supabase_user_id, status)
     VALUES ($1::uuid, $2::uuid, 'active')
     ON CONFLICT (id) DO UPDATE SET supabase_user_id = EXCLUDED.supabase_user_id, status = 'active'`,
    [userAccountId, authUserId],
  );
  await client.query(
    `INSERT INTO tenant_memberships (id, tenant_id, user_account_id, status)
     VALUES ($1::uuid, $2::uuid, $3::uuid, 'active')
     ON CONFLICT (tenant_id, user_account_id) DO UPDATE SET status = 'active'`,
    [randomUUID(), tenantId, userAccountId],
  );
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}

console.log(
  JSON.stringify({
    ok: true,
    auth_user_id: authUserId,
    user_account_id: userAccountId,
    tenant_id: tenantId,
    email,
  }),
);