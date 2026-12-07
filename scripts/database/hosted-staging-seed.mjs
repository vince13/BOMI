// Synthetic staging seed for hosted assurance (non-production). Requires DATABASE_ADMIN_URL.
import pg from "pg";

const { Client } = pg;
const adminUrl = process.env.DATABASE_ADMIN_URL;
if (!adminUrl) throw new Error("DATABASE_ADMIN_URL required");

const poolerHost = process.env.SUPABASE_POOLER_HOST ?? "aws-0-eu-west-1.pooler.supabase.com";
const poolerTenant = process.env.SUPABASE_POOLER_TENANT ?? "wadhuazwjgyvdcfceunu";
const poolerPort = process.env.SUPABASE_POOLER_APP_PORT ?? "6543";
const poolerSslMode =
  process.env.SUPABASE_POOLER_SSLMODE ??
  (process.env.SUPABASE_POOLER_SSL_NO_VERIFY === "1" ? "no-verify" : "require");

const TENANT = process.env.HOSTED_SEED_TENANT ?? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TENANT_B = process.env.HOSTED_SEED_TENANT_B ?? "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ADMIN = process.env.HOSTED_SEED_ADMIN ?? "55555555-5555-4555-8555-555555555555";
const SUBMITTER = process.env.HOSTED_SEED_SUBMITTER ?? "11111111-1111-4111-8111-111111111111";
const REVIEWER = process.env.HOSTED_SEED_REVIEWER ?? "22222222-2222-4222-8222-222222222222";
const SUBJECT_SUB = process.env.HOSTED_SEED_SUBJECT_SUB ?? "33333333-3333-4333-8333-333333333333";
const SUBJECT_REV = process.env.HOSTED_SEED_SUBJECT_REV ?? "44444444-4444-4444-8444-444444444444";

function poolerUrlForDbUser(dbUser, password) {
  const u = new URL(`postgresql://${poolerHost}:${poolerPort}/postgres`);
  u.username = `${dbUser}.${poolerTenant}`;
  u.password = password;
  u.searchParams.set("sslmode", poolerSslMode);
  return u.toString();
}

async function app(c, tenantId, actorId) {
  await c.query("SET ROLE bomi_app");
  await c.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantId]);
  await c.query("SELECT set_config('bomi.user_account_id', $1, true)", [actorId]);
}

const adminParsed = new URL(adminUrl);
const poolerPassword =
  process.env.BOMI_LOGIN_POOLER_PASSWORD?.trim() || adminParsed.password || "";

const client = new Client({ connectionString: adminUrl });
await client.connect();
try {
  await client.query("BEGIN");
  for (const [id, name] of [
    [TENANT, "Hosted Assurance Tenant A"],
    [TENANT_B, "Hosted Assurance Tenant B"],
  ]) {
    await client.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES ($1, $2, 'active')
       ON CONFLICT (id) DO NOTHING`,
      [id, name],
    );
  }
  for (const [id, sub] of [
    [ADMIN, "66666666-6666-4666-8666-666666666666"],
    [SUBMITTER, SUBJECT_SUB],
    [REVIEWER, SUBJECT_REV],
  ]) {
    await client.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1, $2::uuid, 'active')
       ON CONFLICT (id) DO UPDATE SET supabase_user_id = EXCLUDED.supabase_user_id`,
      [id, sub],
    );
  }
  await client.query(
    `INSERT INTO tenant_memberships (tenant_id, user_account_id, status)
     SELECT $1, $2, 'active' WHERE NOT EXISTS (
       SELECT 1 FROM tenant_memberships WHERE tenant_id = $1 AND user_account_id = $2
     )`,
    [TENANT, SUBMITTER],
  );
  await client.query(
    `INSERT INTO tenant_memberships (tenant_id, user_account_id, status)
     SELECT $1, $2, 'active' WHERE NOT EXISTS (
       SELECT 1 FROM tenant_memberships WHERE tenant_id = $1 AND user_account_id = $2
     )`,
    [TENANT, REVIEWER],
  );
  await client.query(
    `INSERT INTO tenant_memberships (tenant_id, user_account_id, status)
     SELECT $1, $2, 'active' WHERE NOT EXISTS (
       SELECT 1 FROM tenant_memberships WHERE tenant_id = $1 AND user_account_id = $2
     )`,
    [TENANT, ADMIN],
  );
  const boot = await client.query(
    `SELECT 1 FROM access_permission_grants
     WHERE tenant_id = $1::uuid AND actor_user_account_id = $2::uuid AND status = 'active' LIMIT 1`,
    [TENANT, ADMIN],
  );
  if (boot.rowCount === 0) {
    await client.query(`SELECT bomi.bootstrap_grant_administrator($1::uuid, $2::uuid, 'tenant', NULL)`, [
      TENANT,
      ADMIN,
    ]);
  }
  if (poolerPassword) {
    const esc = poolerPassword.replace(/'/g, "''");
    await client.query(`ALTER ROLE bomi_login WITH LOGIN PASSWORD '${esc}'`);
  }
  await client.query("COMMIT");
} catch (e) {
  await client.query("ROLLBACK");
  throw e;
} finally {
  await client.end();
}

if (!poolerPassword) throw new Error("pooler password required (BOMI_LOGIN_POOLER_PASSWORD or DATABASE_ADMIN_URL)");

const pool = new Client({ connectionString: poolerUrlForDbUser("bomi_login", poolerPassword) });
await pool.connect();
try {
  await pool.query("BEGIN");
  await app(pool, TENANT, ADMIN);
  const ws = await pool.query(`SELECT id FROM permissions WHERE code='workflow.submit'`);
  const wa = await pool.query(`SELECT id FROM permissions WHERE code='workflow.approve'`);
  await pool.query(
    `INSERT INTO workflow_permission_grants (
       tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
     )
     SELECT $1, $2, $3, 'tenant', NULL, 'active', $4
     WHERE NOT EXISTS (
       SELECT 1 FROM workflow_permission_grants
       WHERE tenant_id = $1 AND actor_user_account_id = $2 AND permission_id = $3
         AND scope_type = 'tenant' AND scope_id IS NULL AND status = 'active'
     )`,
    [TENANT, SUBMITTER, ws.rows[0].id, ADMIN],
  );
  await pool.query(
    `INSERT INTO workflow_permission_grants (
       tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
     )
     SELECT $1, $2, $3, 'tenant', NULL, 'active', $4
     WHERE NOT EXISTS (
       SELECT 1 FROM workflow_permission_grants
       WHERE tenant_id = $1 AND actor_user_account_id = $2 AND permission_id = $3
         AND scope_type = 'tenant' AND scope_id IS NULL AND status = 'active'
     )`,
    [TENANT, REVIEWER, wa.rows[0].id, ADMIN],
  );
  await pool.query("COMMIT");
  console.log("hosted-staging-seed: PASS");
  console.log(`tenant_a=${TENANT} tenant_b=${TENANT_B}`);
  console.log(`submitter=${SUBMITTER} subject=${SUBJECT_SUB}`);
  console.log(`reviewer=${REVIEWER} subject=${SUBJECT_REV}`);
} catch (e) {
  await pool.query("ROLLBACK");
  throw e;
} finally {
  await pool.end();
}