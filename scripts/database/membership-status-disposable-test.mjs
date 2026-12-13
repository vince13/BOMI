// Disposable verification for 0025 membership suspension/revocation. Not hosted.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { FORMS_SCHEMA_FILES } from "./forms-disposable-schema.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const container = "bomi-membership-test";
const port = 54351;
const url = `postgresql://postgres:postgres@127.0.0.1:${port}/bomi_membership`;
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const UA = "11111111-1111-4111-8111-111111111111";
const UB = "22222222-2222-4222-8222-222222222222";
const UC = "33333333-3333-4333-8333-333333333333";
const MANAGE = "11111111-1111-4111-8111-111111111121";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const docker = (args) => execFileSync("docker", args, { stdio: "ignore" });
const results = [];
const record = (ok, name, extra = "") =>
  results.push([ok ? "PASS" : "FAIL", name + (extra ? ": " + extra : "")]);

const stop = () => {
  try {
    docker(["rm", "-f", container]);
  } catch {
    /* noop */
  }
};

stop();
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
  "POSTGRES_DB=bomi_membership",
  "-p",
  `127.0.0.1:${port}:5432`,
  "postgres:16-alpine",
]);
let admin;
let app;
try {
  await sleep(4000);
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const candidate = new pg.Client({ connectionString: url });
    try {
      await candidate.connect();
      await candidate.query("SELECT 1");
      admin = candidate;
      break;
    } catch {
      await candidate.end().catch(() => {});
      await sleep(1000);
    }
  }
  if (!admin) throw new Error("database did not become ready");
  for (const file of FORMS_SCHEMA_FILES) {
    await admin.query(readFileSync(path.join(root, file), "utf8"));
  }
  await admin.query("ALTER ROLE bomi_login LOGIN PASSWORD 'test'");
  await admin.query("INSERT INTO tenants (id, legal_name, status) VALUES ($1,'A','active')", [A]);
  await admin.query(
    "INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1,$1,'active'),($2,$2,'active'),($3,$3,'active')",
    [UA, UB, UC],
  );
  await admin.query(
    "INSERT INTO tenant_memberships (tenant_id,user_account_id,status) VALUES ($1,$2,'active'),($1,$3,'active'),($1,$4,'active')",
    [A, UA, UB, UC],
  );
  await admin.query("BEGIN");
  await admin.query("SET LOCAL session_replication_role = replica");
  await admin.query(
    `INSERT INTO access_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
     VALUES ($1,$2,$3,'tenant',NULL,'active',$2), ($1,$4,$3,'tenant',NULL,'active',$4)`,
    [A, UA, MANAGE, UB],
  );
  await admin.query("COMMIT");

  app = new pg.Client({
    connectionString: `postgresql://bomi_login:test@127.0.0.1:${port}/bomi_membership`,
  });
  await app.connect();
  const as = async (actor) => {
    await app.query("BEGIN");
    await app.query("SET LOCAL ROLE bomi_app");
    await app.query("SELECT set_config('bomi.tenant_id',$1,true)", [A]);
    await app.query("SELECT set_config('bomi.user_account_id',$1,true)", [actor]);
  };
  const commit = async () => app.query("COMMIT");
  const rollback = async () => {
    try {
      await app.query("ROLLBACK");
    } catch {
      /* noop */
    }
  };
  const expectFail = async (fn) => {
    try {
      await fn();
      return null;
    } catch (e) {
      return e.message;
    }
  };
  const statusOf = async (user) =>
    (
      await admin.query(
        "SELECT status FROM tenant_memberships WHERE tenant_id=$1 AND user_account_id=$2",
        [A, user],
      )
    ).rows[0]?.status;

  await as(UA);
  const adminMemberships = await app.query("SELECT count(*)::int n FROM tenant_memberships");
  const adminAccounts = await app.query("SELECT count(*)::int n FROM user_accounts");
  record(
    adminMemberships.rows[0].n === 3 && adminAccounts.rows[0].n === 3,
    "access admin reads tenant memberships",
    `${adminMemberships.rows[0].n}/${adminAccounts.rows[0].n}`,
  );
  await commit();

  await as(UC);
  const selfMemberships = await app.query("SELECT count(*)::int n FROM tenant_memberships");
  const selfAccounts = await app.query("SELECT count(*)::int n FROM user_accounts");
  record(
    selfMemberships.rows[0].n === 1 && selfAccounts.rows[0].n === 1,
    "ordinary member reads only self",
    `${selfMemberships.rows[0].n}/${selfAccounts.rows[0].n}`,
  );
  await commit();

  await as(UA);
  const suspended = await app.query(
    "SELECT bomi.set_tenant_membership_status($1::uuid,'suspended') AS s",
    [UC],
  );
  await commit();
  record(
    suspended.rows[0].s === "suspended" && (await statusOf(UC)) === "suspended",
    "suspend member",
  );

  await as(UA);
  const reactivated = await app.query(
    "SELECT bomi.set_tenant_membership_status($1::uuid,'active') AS s",
    [UC],
  );
  await commit();
  record(
    reactivated.rows[0].s === "active" && (await statusOf(UC)) === "active",
    "reactivate member",
  );

  await as(UA);
  const revoked = await app.query(
    "SELECT bomi.set_tenant_membership_status($1::uuid,'revoked') AS s",
    [UC],
  );
  await commit();
  record(revoked.rows[0].s === "revoked" && (await statusOf(UC)) === "revoked", "revoke member");

  await as(UA);
  const self = await expectFail(() =>
    app.query("SELECT bomi.set_tenant_membership_status($1::uuid,'suspended')", [UA]),
  );
  record(
    Boolean(self && self.includes("own membership")),
    "self change refused",
    self ?? "no error",
  );
  await rollback();

  await as(UC);
  const unauthorised = await expectFail(() =>
    app.query("SELECT bomi.set_tenant_membership_status($1::uuid,'suspended')", [UA]),
  );
  record(
    Boolean(unauthorised && unauthorised.includes("administration is required")),
    "non-admin refused",
    unauthorised ?? "no error",
  );
  await rollback();

  await as(UA);
  const otherAdmin = await app.query(
    "SELECT bomi.set_tenant_membership_status($1::uuid,'suspended') AS s",
    [UB],
  );
  await commit();
  record(
    otherAdmin.rows[0].s === "suspended" && (await statusOf(UB)) === "suspended",
    "suspend another admin",
  );

  await as(UA);
  const resendAudit = await app.query(
    "SELECT bomi.record_invitation_resend($1::uuid,'pending@example.com') AS id",
    [UA],
  );
  await commit();
  record(Boolean(resendAudit.rows[0].id), "invitation resend audit function");
  const resendRow = await admin.query(
    "SELECT action, object_type FROM audit_events WHERE id=$1::uuid",
    [resendAudit.rows[0].id],
  );
  record(
    resendRow.rows[0]?.action === "invite_resend" &&
      resendRow.rows[0]?.object_type === "user_accounts",
    "invitation resend audit row",
    JSON.stringify(resendRow.rows[0]),
  );

  await as(UC);
  const resendRefused = await expectFail(() =>
    app.query("SELECT bomi.record_invitation_resend($1::uuid,'x@example.com')", [UA]),
  );
  record(
    Boolean(resendRefused && resendRefused.includes("administration is required")),
    "resend audit requires admin",
    resendRefused ?? "no error",
  );
  await rollback();

  const roleColumn = await admin.query(
    `SELECT is_nullable FROM information_schema.columns
      WHERE table_schema='public' AND table_name='employments' AND column_name='role_template_id'`,
  );
  record(
    roleColumn.rows[0]?.is_nullable === "YES",
    "role template metadata column is nullable",
    String(roleColumn.rows[0]?.is_nullable),
  );

  const audit = await admin.query(
    "SELECT count(*)::int n FROM audit_events WHERE tenant_id=$1 AND object_type='tenant_memberships'",
    [A],
  );
  record(audit.rows[0].n >= 4, "membership audit written", String(audit.rows[0].n));
  const actor = await admin.query(
    "SELECT actor_user_account_id FROM audit_events WHERE tenant_id=$1 AND object_type='tenant_memberships' ORDER BY occurred_at DESC LIMIT 1",
    [A],
  );
  record(
    actor.rows[0]?.actor_user_account_id === UA,
    "audit actor recorded",
    String(actor.rows[0]?.actor_user_account_id),
  );

  // A suspended/revoked membership is not active in the session resolver's membership set.
  const inactive = await admin.query(
    "SELECT count(*)::int n FROM tenant_memberships WHERE tenant_id=$1 AND status='active'",
    [A],
  );
  record(
    inactive.rows[0].n === 1,
    "only the active membership remains",
    String(inactive.rows[0].n),
  );
} catch (error) {
  record(false, "suite crashed", error instanceof Error ? error.message : String(error));
} finally {
  try {
    await app?.end();
  } catch {
    /* noop */
  }
  try {
    await admin?.end();
  } catch {
    /* noop */
  }
  stop();
  console.log(results.map((row) => row.join(" ")).join("\n"));
  const fails = results.filter((row) => row[0] === "FAIL");
  console.log(
    fails.length ? `FAIL ${fails.length}` : "PASS membership status disposable (not hosted)",
  );
  process.exitCode = fails.length ? 1 : 0;
}
