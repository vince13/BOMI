#!/usr/bin/env node
/** Pilot AI read/write grants for assurance admin at business scope (STEP-13 T1). */
import pg from "pg";
import { G_C4_BUSINESS, G_C4_TENANT } from "./g-c4-postflight.mjs";

const { Client } = pg;
const TENANT = process.env.HOSTED_SEED_TENANT ?? G_C4_TENANT;
const ADMIN = process.env.HOSTED_SEED_ADMIN ?? "55555555-5555-4555-8555-555555555555";
const SUBMITTER =
  process.env.HOSTED_SEED_SUBMITTER ?? "11111111-1111-4111-8111-111111111111";
const BUSINESS = process.env.HOSTED_ASSURANCE_BUSINESS ?? G_C4_BUSINESS;

const AI_CODES = ["ai.read", "ai.register_model", "ai.record_analysis"];

export const AI_EXPECTED_PERMISSION_CODES = [...AI_CODES];

const adminUrl = process.env.DATABASE_ADMIN_URL?.trim();
if (!adminUrl) {
  console.error("DATABASE_ADMIN_URL required");
  process.exit(2);
}

const poolerHost = process.env.SUPABASE_POOLER_HOST ?? "aws-0-eu-west-1.pooler.supabase.com";
const poolerTenant = process.env.SUPABASE_POOLER_TENANT ?? "wadhuazwjgyvdcfceunu";
const poolerPort = process.env.SUPABASE_POOLER_APP_PORT ?? "6543";
const poolerSslMode =
  process.env.SUPABASE_POOLER_SSLMODE ??
  (process.env.SUPABASE_POOLER_SSL_NO_VERIFY === "1" ? "no-verify" : "require");
const adminParsed = new URL(adminUrl);
const poolerPassword =
  process.env.BOMI_LOGIN_POOLER_PASSWORD?.trim() || adminParsed.password || "";
if (!poolerPassword) {
  console.error("Set BOMI_LOGIN_POOLER_PASSWORD or password in DATABASE_ADMIN_URL");
  process.exit(2);
}

function poolerUrlForDbUser(dbUser, password) {
  const u = new URL(`postgresql://${poolerHost}:${poolerPort}/postgres`);
  u.username = `${dbUser}.${poolerTenant}`;
  u.password = password;
  u.searchParams.set("sslmode", poolerSslMode);
  if (poolerSslMode === "require" && process.env.SUPABASE_POOLER_LIBPQ_COMPAT !== "0") {
    u.searchParams.set("uselibpqcompat", "true");
  }
  return u.toString();
}

const pool = new Client(
  poolerSslMode === "no-verify"
    ? { connectionString: poolerUrlForDbUser("bomi_login", poolerPassword), ssl: { rejectUnauthorized: false } }
    : { connectionString: poolerUrlForDbUser("bomi_login", poolerPassword) },
);
await pool.connect();
try {
  await pool.query("BEGIN");
  await pool.query("SET LOCAL ROLE bomi_app");
  await pool.query("SELECT set_config('bomi.tenant_id', $1, true)", [TENANT]);
  await pool.query("SELECT set_config('bomi.user_account_id', $1, true)", [SUBMITTER]);
  const inserted = await pool.query(
    `INSERT INTO ai_permission_grants (
       tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
     )
     SELECT $1::uuid, $2::uuid, perm.id, 'business', $3::uuid, 'active', $4::uuid
     FROM permissions AS perm
     WHERE perm.code = ANY($5::text[])
       AND NOT EXISTS (
         SELECT 1 FROM ai_permission_grants AS g
         WHERE g.tenant_id = $1::uuid AND g.actor_user_account_id = $2::uuid
           AND g.permission_id = perm.id AND g.scope_type = 'business'
           AND g.scope_id = $3::uuid AND g.status = 'active'
       )
     RETURNING permission_id`,
    [TENANT, ADMIN, BUSINESS, SUBMITTER, AI_CODES],
  );
  await pool.query("COMMIT");

  const verify = new Client({ connectionString: adminUrl });
  await verify.connect();
  const { rows } = await verify.query(
    `SELECT p.code FROM ai_permission_grants g
       JOIN permissions p ON p.id = g.permission_id
       WHERE g.tenant_id = $1::uuid AND g.actor_user_account_id = $2::uuid
         AND g.scope_type = 'business' AND g.scope_id = $3::uuid AND g.status = 'active'
       ORDER BY 1`,
    [TENANT, ADMIN, BUSINESS],
  );
  await verify.end();
  const found = rows.map((r) => r.code);
  const missing = AI_CODES.filter((c) => !found.includes(c));
  const payload = {
    event: missing.length ? "hosted_ai_grants_incomplete" : "hosted_ai_grants_ok",
    rowsInserted: inserted.rowCount,
    foundCount: found.length,
    missing,
  };
  if (missing.length) {
    console.error(JSON.stringify(payload));
    process.exit(1);
  }
  console.log(JSON.stringify(payload));
} catch (error) {
  await pool.query("ROLLBACK").catch(() => undefined);
  console.error(error);
  process.exit(1);
} finally {
  await pool.end();
}