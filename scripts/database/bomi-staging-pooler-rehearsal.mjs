// Local Supavisor (transaction pool) rehearsal for bomi-staging — session GUC programme (not full R9 closure).
// Local CLI registers Supavisor tenant external_id `pooler-dev` (not project_id). Username: `{db_user}.pooler-dev`.
import pg from "pg";

const { Client } = pg;

const adminUrl = process.env.DATABASE_ADMIN_URL;
const poolerTenant = process.env.SUPABASE_POOLER_TENANT ?? "pooler-dev";
const poolerHost = process.env.SUPABASE_POOLER_HOST ?? "127.0.0.1";
const poolerPort = process.env.SUPABASE_POOLER_PORT ?? "54353";
const poolerPassword = process.env.BOMI_LOGIN_POOLER_PASSWORD ?? "bomi-local-pooler-rehearsal";
const poolerSslMode =
  process.env.SUPABASE_POOLER_SSLMODE ??
  (process.env.SUPABASE_POOLER_SSL_NO_VERIFY === "1" ? "no-verify" : "disable");

if (!adminUrl) throw new Error("DATABASE_ADMIN_URL required (direct Postgres, e.g. 54352)");

const tenantA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const userA = "11111111-1111-4111-8111-111111111111";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function log(msg) {
  console.log(`  ${msg}`);
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function poolerUrlForDbUser(dbUser, password) {
  const u = new URL(`postgresql://${poolerHost}:${poolerPort}/postgres`);
  u.username = `${dbUser}.${poolerTenant}`;
  u.password = password;
  u.searchParams.set("sslmode", poolerSslMode);
  return u.toString();
}

const postgresPoolerPassword = process.env.POSTGRES_POOLER_PASSWORD ?? "postgres";

async function seedIfNeeded(admin) {
  const t = await admin.query("SELECT count(*)::int n FROM tenants");
  if (t.rows[0].n > 0) {
    log("seed skipped: tenants already present");
    return;
  }
  await admin.query(
    `INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'Pooler Rehearsal Tenant A', 'active')`,
    [tenantA],
  );
  await admin.query(`INSERT INTO user_accounts (id, status) VALUES ($1, 'active')`, [userA]);
  await admin.query(
    `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1, $2, 'active')`,
    [tenantA, userA],
  );
  await admin.query(
    `INSERT INTO organisations (tenant_id, name, status) VALUES ($1, 'Org Pooler A', 'active')`,
    [tenantA],
  );
  log("seed applied: minimal tenant A row");
}

async function enableBomiLoginForPooler(admin) {
  const esc = poolerPassword.replace(/'/g, "''");
  await admin.query(`ALTER ROLE bomi_login WITH LOGIN PASSWORD '${esc}'`);
  log("bomi_login LOGIN + SCRAM via pgbouncer.get_auth (local ops; not migration SQL)");
}

async function readGucs(client) {
  const r = await client.query(
    `SELECT current_user AS session_user,
            current_setting('bomi.tenant_id', true) AS tenant,
            current_setting('bomi.user_account_id', true) AS actor,
            (SELECT rolbypassrls FROM pg_roles WHERE rolname = session_user) AS bypassrls`,
  );
  return r.rows[0];
}

async function main() {
  console.log(`pooler rehearsal: tenant external_id=${poolerTenant} port=${poolerPort}`);
  {
    const probe = new Client({
      connectionString: poolerUrlForDbUser("postgres", postgresPoolerPassword),
    });
    await probe.connect();
    await probe.query("SELECT 1");
    await probe.end();
    log(`passed: tenant routing (postgres.${poolerTenant} → pooler → DB)`);
  }

  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  await seedIfNeeded(admin);
  await enableBomiLoginForPooler(admin);
  await admin.end();
  await sleep(1500);

  async function connectPoolLogin(label) {
    const url = poolerUrlForDbUser("bomi_login", poolerPassword);
    let last;
    for (let attempt = 1; attempt <= 8; attempt++) {
      const client = new Client({ connectionString: url });
      try {
        await client.connect();
        return client;
      } catch (e) {
        last = e;
        await sleep(500 * attempt);
      }
    }
    throw new Error(`${label}: bomi_login pooler connect failed: ${last?.message ?? last}`);
  }

  const poolA = await connectPoolLogin("poolA");
  const poolB = await connectPoolLogin("poolB");

  const roleCheck = await poolA.query(
    "SELECT rolsuper, rolbypassrls, rolcanlogin FROM pg_roles WHERE rolname = session_user",
  );
  assert(roleCheck.rows[0].rolsuper === false, "pooler session user is superuser");
  assert(roleCheck.rows[0].rolbypassrls === false, "pooler session user bypasses RLS");
  assert(roleCheck.rows[0].rolcanlogin === true, "bomi_login cannot login via pooler");
  log("passed: request role non-superuser, no BYPASSRLS");

  await poolA.query("BEGIN");
  await poolA.query("SET LOCAL ROLE bomi_app");
  await poolA.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantA]);
  await poolA.query("SELECT set_config('bomi.user_account_id', $1, true)", [userA]);
  const visible = await poolA.query("SELECT count(*)::int n FROM organisations");
  assert(visible.rows[0].n === 1, `RLS visible org count ${visible.rows[0].n} expected 1`);
  await poolA.query("COMMIT");
  const afterCommit = await readGucs(poolA);
  assert(afterCommit.tenant === "", "tenant GUC leaked after COMMIT");
  assert(afterCommit.actor === "", "actor GUC leaked after COMMIT");
  assert(afterCommit.session_user === "bomi_login", "role not restored after transaction");
  log("passed: transaction-local SET LOCAL ROLE + GUCs; cleared after COMMIT");

  await poolA.query("BEGIN");
  await poolA.query("SET LOCAL ROLE bomi_app");
  await poolA.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantA]);
  await poolA.query("ROLLBACK");
  const afterRollback = await readGucs(poolA);
  assert(afterRollback.tenant === "", "tenant GUC leaked after ROLLBACK");
  log("passed: GUCs cleared after ROLLBACK");

  const runTxn = async (client, tenantId, userId, expectOrgs) => {
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE bomi_app");
    await client.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantId]);
    await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userId]);
    const n = await client.query("SELECT count(*)::int n FROM organisations");
    assert(n.rows[0].n === expectOrgs, `txn tenant=${tenantId} orgs=${n.rows[0].n} expected ${expectOrgs}`);
    await client.query("COMMIT");
  };
  await runTxn(poolA, tenantA, userA, 1);
  await runTxn(poolA, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", userA, 0);
  await runTxn(poolB, tenantA, userA, 1);
  await runTxn(poolB, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", userA, 0);
  log("passed: successive pooled transactions isolate tenant context (same + second client)");

  await Promise.all([
    runTxn(poolA, tenantA, userA, 1),
    runTxn(poolB, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", userA, 0),
  ]);
  log("passed: concurrent pooled clients keep separate transaction contexts");

  let denied = false;
  try {
    await poolA.query("SELECT count(*) FROM organisations");
  } catch (e) {
    denied = e?.code === "42501";
  }
  assert(denied, "bomi_login read without SET LOCAL ROLE bomi_app should fail");
  log("passed: no inherited table access on bomi_login (NOINHERIT)");

  await poolA.query("BEGIN");
  await poolA.query("SET LOCAL ROLE bomi_app");
  const noTenant = await poolA.query("SELECT count(*)::int n FROM organisations");
  await poolA.query("ROLLBACK");
  assert(
    noTenant.rows[0].n === 0,
    `missing tenant GUC must deny data (saw ${noTenant.rows[0].n})`,
  );
  log("passed: SET LOCAL ROLE without tenant GUC sees no tenant rows (RLS)");

  await poolA.end();
  await poolB.end();
  console.log("pooler rehearsal: PASS");
}

main().catch((err) => {
  console.error("pooler rehearsal: FAIL");
  console.error(err instanceof Error ? err.stack ?? err.message : err);
  process.exit(1);
});