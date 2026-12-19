/**
 * Security and transaction checks for bomi.record_workforce_audit (0052).
 * Disposable PostgreSQL only.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { CORE_API_HTTP_SCHEMA_FILES } from "./core-api-http-disposable-schema.mjs";

const { Client } = pg;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-mgmt-t2-audit-sec-pg";
const hostPort = 54334;
const databaseName = "bomi_mgmt_t2_audit_sec";
const adminUrl = `postgresql://postgres@127.0.0.1:${hostPort}/postgres`;
const databaseUrl = `postgresql://postgres@127.0.0.1:${hostPort}/${databaseName}`;
const appLoginUrl = `postgresql://bomi_login@127.0.0.1:${hostPort}/${databaseName}`;

function docker(args) {
  return execFileSync("docker", args, { stdio: "pipe", encoding: "utf8" });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function assert(c, m) {
  if (!c) throw new Error(m);
}

function stopContainer() {
  try {
    docker(["rm", "-f", container], { stdio: "ignore" });
  } catch {
    /* noop */
  }
}

async function waitReady() {
  for (let i = 0; i < 30; i += 1) {
    try {
      docker(["exec", container, "pg_isready", "-U", "postgres"], { stdio: "ignore" });
      return;
    } catch {
      await sleep(1000);
    }
  }
  throw new Error("postgres not ready");
}

async function recreateDb() {
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(
    "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()",
    [databaseName],
  );
  await admin.query(`DROP DATABASE IF EXISTS ${databaseName}`);
  await admin.query(`CREATE DATABASE ${databaseName}`);
  await admin.end();
}

async function applySchema(client) {
  for (const relativePath of CORE_API_HTTP_SCHEMA_FILES) {
    await client.query(readFileSync(path.join(root, relativePath), "utf8"));
  }
  await client.query("ALTER ROLE bomi_login LOGIN");
}

async function seedTenantA(client) {
  const tenantA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const tenantB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const userA = "11111111-1111-4111-8111-111111111111";
  const userB = "33333333-3333-4333-8333-333333333333";
  const business = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
  await client.query("BEGIN");
  await client.query("SET session_replication_role = replica");
  await client.query(
    `INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'A', 'active'), ($2, 'B', 'active')`,
    [tenantA, tenantB],
  );
  await client.query(
    `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1, $3, 'active'), ($2, $4, 'active')`,
    [
      userA,
      userB,
      "44444444-4444-4444-8444-444444444444",
      "55555555-5555-4555-8555-555555555555",
    ],
  );
  await client.query(
    `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1, $2, 'active'), ($1, $3, 'active')`,
    [tenantA, userA, userB],
  );
  const legal = await client.query(
    `INSERT INTO legal_entities (tenant_id, name, status, owner_user_account_id) VALUES ($1, 'L', 'active', $2) RETURNING id`,
    [tenantA, userA],
  );
  await client.query(
    `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES ($1, $2, $3, 'Biz', 'active', $4)`,
    [business, tenantA, legal.rows[0].id, userA],
  );
  const perm = (code) =>
    ({
      "workforce.read": "11111111-1111-4111-8111-111111111113",
      "workforce.manage_structure": "11111111-1111-4111-8111-111111111114",
    })[code];
  for (const code of ["workforce.read", "workforce.manage_structure"]) {
    await client.query(
      `INSERT INTO workforce_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
      [tenantA, userA, perm(code), business],
    );
  }
  await client.query(
    `INSERT INTO access_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
     VALUES ($1, $2, $3, 'tenant', NULL, 'active', $2)`,
    [tenantA, userA, "11111111-1111-4111-8111-111111111121"],
  );
  await client.query("SET session_replication_role = origin");
  await client.query("COMMIT");
  return { tenantA, tenantB, userA, userB, business };
}

async function withAppSession(client, { tenantId, userId }, fn) {
  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL ROLE bomi_app");
    await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userId]);
    await client.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantId]);
    const out = await fn();
    await client.query("COMMIT");
    return out;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    await client.query("RESET ROLE").catch(() => undefined);
  }
}

async function expectError(fn, code) {
  try {
    await fn();
    throw new Error(`expected error ${code}`);
  } catch (e) {
    assert(e.code === code, `expected ${code}, got ${e.code}: ${e.message}`);
  }
}

async function main() {
  stopContainer();
  docker([
    "run",
    "-d",
    "--name",
    container,
    "-e",
    "POSTGRES_PASSWORD=postgres",
    "-e",
    "POSTGRES_USER=postgres",
    "-e",
    "POSTGRES_HOST_AUTH_METHOD=trust",
    "-p",
    `127.0.0.1:${hostPort}:5432`,
    "postgres:16-alpine",
  ]);
  try {
    await waitReady();
    await recreateDb();
    const admin = new Client({ connectionString: databaseUrl });
    await admin.connect();
    await applySchema(admin);
    const ids = await seedTenantA(admin);

    const login = new Client({ connectionString: appLoginUrl });
    await login.connect();

    const privs = await login.query(
      `SELECT
         p.prosecdef AS security_definer,
         pg_get_userbyid(p.proowner) AS owner,
         has_function_privilege('bomi_app', p.oid, 'EXECUTE') AS app_can_exec,
         has_function_privilege('bomi_login', p.oid, 'EXECUTE') AS login_can_exec,
         p.proconfig AS config
       FROM pg_proc p
       JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'bomi' AND p.proname = 'record_workforce_audit'`,
    );
    const row = privs.rows[0];
    assert(row?.security_definer === true, "must be SECURITY DEFINER");
    assert(row?.app_can_exec === true, "bomi_app must EXECUTE");
    assert(row?.login_can_exec === false, "bomi_login must not EXECUTE without grant");
    const searchPathOk =
      Array.isArray(row.config) &&
      row.config.some((entry) => String(entry).startsWith("search_path=pg_catalog"));
    assert(searchPathOk, "search_path must include pg_catalog only");
    console.log(`  function owner: ${row.owner}; privileges OK`);

    let deptId;
    await withAppSession(login, { tenantId: ids.tenantA, userId: ids.userA }, async () => {
      const ins = await login.query(
        `INSERT INTO departments (tenant_id, name, status, scope_type, scope_id, owner_user_account_id)
         VALUES ($1, 'Ops', 'active', 'business', $2, $3) RETURNING id`,
        [ids.tenantA, ids.business, ids.userA],
      );
      deptId = ins.rows[0].id;
      await login.query(`SELECT bomi.record_workforce_audit($1, $2, $3::uuid, $4::jsonb)`, [
        "workforce.department.updated",
        "department",
        deptId,
        JSON.stringify({ scopeType: "business", scopeId: ids.business, name: { to: "Ops" } }),
      ]);
    });

    const auditCount = await admin.query(
      "SELECT count(*)::int AS c FROM audit_events WHERE tenant_id = $1::uuid",
      [ids.tenantA],
    );
    assert(auditCount.rows[0].c >= 1, "audit row visible under superuser read");
    console.log("  legitimate workforce audit persisted OK");
    await expectError(
      () =>
        withAppSession(login, { tenantId: ids.tenantA, userId: ids.userA }, async () => {
          await login.query(`SELECT bomi.record_workforce_audit($1, $2, $3::uuid, '{}'::jsonb)`, [
            "workforce.department.updated",
            "team",
            deptId,
          ]);
        }),
      "42501",
    );
    await expectError(
      () =>
        withAppSession(login, { tenantId: ids.tenantA, userId: ids.userA }, async () => {
          await login.query(`SELECT bomi.record_workforce_audit($1, $2, $3::uuid, '{}'::jsonb)`, [
            "workforce.forged",
            "department",
            deptId,
          ]);
        }),
      "42501",
    );
    console.log("  whitelist accepts valid / rejects invalid events OK");

    await withAppSession(login, { tenantId: ids.tenantA, userId: ids.userA }, async () => {
      await login.query(`SELECT bomi.record_commerce_audit($1, $2, $3::uuid, $4::jsonb)`, [
        "commerce.test.whitelist_probe",
        "commerce_probe",
        deptId,
        "{}",
      ]);
    });
    console.log("  record_commerce_audit still callable OK");

    let promotedGrantId;
    await withAppSession(login, { tenantId: ids.tenantA, userId: ids.userA }, async () => {
      const grant = await login.query(
        `INSERT INTO access_permission_grants (
           tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
         ) VALUES ($1, $2, $3, 'tenant', NULL, 'active', $4)
         RETURNING id`,
        [
          ids.tenantA,
          ids.userB,
          "11111111-1111-4111-8111-111111111121",
          ids.userA,
        ],
      );
      promotedGrantId = grant.rows[0].id;
    });
    const grantRow = await admin.query(
      `SELECT action, object_type FROM audit_events WHERE object_id = $1::uuid ORDER BY occurred_at DESC LIMIT 1`,
      [promotedGrantId],
    );
    assert(
      grantRow.rows[0]?.object_type === "access_permission_grants" &&
        grantRow.rows[0]?.action === "insert",
      "access grant trigger audit must record insert on access_permission_grants",
    );
    console.log("  admin access-grant promotion audited via organisation trigger OK");

    const outsider = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1, $2, 'active')`,
      [outsider, "66666666-6666-4666-8666-666666666666"],
    );
    await expectError(
      () =>
        withAppSession(login, { tenantId: ids.tenantA, userId: outsider }, async () => {
          await login.query(`SELECT bomi.record_workforce_audit($1, $2, $3::uuid, '{}'::jsonb)`, [
            "workforce.department.updated",
            "department",
            deptId,
          ]);
        }),
      "42501",
    );
    console.log("  audit with non-member actor rejected OK");

    let auditFailureCode;
    await login.query("BEGIN");
    try {
      await login.query("SET LOCAL ROLE bomi_app");
      await login.query("SELECT set_config('bomi.user_account_id', $1, true)", [ids.userA]);
      await login.query("SELECT set_config('bomi.tenant_id', $1, true)", [ids.tenantA]);
      await login.query(`UPDATE departments SET name = 'Renamed' WHERE id = $1::uuid`, [deptId]);
      await login.query(`SELECT bomi.record_workforce_audit($1, $2, NULL::uuid, $3::jsonb)`, [
        "workforce.department.updated",
        "department",
        "{}",
      ]);
      await login.query("COMMIT");
    } catch (e) {
      auditFailureCode = e.code;
      await login.query("ROLLBACK");
    }
    await login.query("RESET ROLE").catch(() => undefined);
    assert(
      auditFailureCode === "23502",
      `expected NOT NULL violation on audit, got ${auditFailureCode}`,
    );
    const afterRollback = await admin.query(`SELECT name FROM departments WHERE id = $1::uuid`, [
      deptId,
    ]);
    assert(afterRollback.rows[0].name === "Ops", "failed audit in txn must roll back department update");
    console.log("  transaction rollback on audit failure OK");

    await withAppSession(login, { tenantId: ids.tenantB, userId: ids.userA }, async () => {
      await expectError(
        () =>
          login.query(`SELECT bomi.record_workforce_audit($1, $2, $3::uuid, '{}'::jsonb)`, [
            "workforce.department.updated",
            "department",
            deptId,
          ]),
        "42501",
      );
    });
    console.log("  cross-tenant session (user A not member of B) rejected OK");

    await login.query("BEGIN");
    try {
      await login.query("SET LOCAL ROLE bomi_app");
      await login.query("SELECT set_config('bomi.tenant_id', $1, true)", [ids.tenantA]);
      await login.query("SELECT set_config('bomi.user_account_id', $1, true)", [ids.userA]);
      await login.query(
        `INSERT INTO departments (tenant_id, name, status, scope_type, scope_id, owner_user_account_id)
         VALUES ($1, 'Ops', 'active', 'business', $2, $3)`,
        [ids.tenantA, ids.business, ids.userA],
      );
      throw new Error("duplicate should fail");
    } catch (e) {
      await login.query("ROLLBACK");
      assert(e.code === "23505", `duplicate expected 23505, got ${e.code}`);
    }
    console.log("  uniqueness 23505 after rollback path OK");

    await expectError(async () => {
      await login.query(`SELECT bomi.record_workforce_audit($1, $2, $3::uuid, '{}'::jsonb)`, [
        "forged",
        "x",
        deptId,
      ]);
    }, "42501");
    console.log("  bomi_login without SET ROLE cannot execute audit function OK");

    await withAppSession(login, { tenantId: ids.tenantA, userId: ids.userA }, async () => {
      await expectError(
        () =>
          login.query(
            `INSERT INTO audit_events (tenant_id, actor_user_account_id, action, object_type, object_id)
             VALUES ($1, $2, 'direct', 'x', $3::uuid)`,
            [ids.tenantA, ids.userA, deptId],
          ),
        "42501",
      );
    });
    console.log("  direct audit_events INSERT as bomi_app still blocked OK");

    await login.end();
    await admin.end();
    console.log("\nManagement tranche 2 audit security disposable: PASSED");
  } finally {
    stopContainer();
  }
}

main().catch((e) => {
  stopContainer();
  console.error(e);
  process.exit(1);
});