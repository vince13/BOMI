#!/usr/bin/env node
/**
 * Provision hosted staging bomi_notification_worker_login (SC-NOT).
 * Requires HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL.
 * WORKER_LOGIN_VERIFY_ONLY=1 — read-only role/membership checks (no secrets printed).
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "./load-env-local.mjs";

loadEnvLocal();
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const verifyOnly = process.env.WORKER_LOGIN_VERIFY_ONLY === "1";
const rotate = process.env.WORKER_LOGIN_ROTATE_PASSWORD === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url || (!verifyOnly && !approved)) {
  console.error(
    JSON.stringify({
      event: "sc_not_worker_login_refused",
      need: [...(verifyOnly ? [] : ["HOSTED_EXECUTION_APPROVED=1"]), "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const LOGIN = "bomi_notification_worker_login";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const secretsDir = path.join(root, ".local/sc-not-secrets");
const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

function poolerWorkerUrl(password) {
  const admin = new URL(url);
  const host = process.env.SUPABASE_POOLER_HOST?.trim() || admin.hostname;
  const tenant =
    process.env.SUPABASE_POOLER_TENANT?.trim() ||
    (admin.username.includes(".") ? admin.username.split(".")[1] : admin.username);
  const port = process.env.SUPABASE_POOLER_APP_PORT?.trim() || "6543";
  const pool = new URL(`postgresql://${host}:${port}/postgres`);
  pool.username = `${LOGIN}.${tenant}`;
  pool.password = password;
  pool.searchParams.set("sslmode", "require");
  pool.searchParams.set("uselibpqcompat", "true");
  return pool.toString();
}

async function verifyLogin() {
  const role = await client.query(
    `SELECT rolname, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolinherit, rolbypassrls,
            rolreplication
       FROM pg_roles WHERE rolname = $1`,
    [LOGIN],
  );
  const memberships = await client.query(
    `SELECT granted_role.rolname AS granted
       FROM pg_auth_members m
       JOIN pg_roles member_role ON member_role.oid = m.member
       JOIN pg_roles granted_role ON granted_role.oid = m.roleid
      WHERE member_role.rolname = $1
      ORDER BY granted`,
    [LOGIN],
  );
  const row = role.rows[0];
  const attrsOk = Boolean(
    row &&
      row.rolcanlogin === true &&
      row.rolsuper === false &&
      row.rolcreatedb === false &&
      row.rolcreaterole === false &&
      row.rolinherit === false &&
      row.rolbypassrls === false &&
      row.rolreplication === false,
  );
  const grants = memberships.rows.map((r) => r.granted);
  const membershipOk = JSON.stringify(grants) === JSON.stringify(["bomi_notification_worker"]);
  return {
    ok: attrsOk && membershipOk,
    login_exists: Boolean(row),
    attrs_ok: attrsOk,
    membership_ok: membershipOk,
    grants,
  };
}

try {
  const check = await verifyLogin();
  if (verifyOnly) {
    console.log(JSON.stringify({ event: "sc_not_worker_login_verify", ...check }));
    process.exitCode = check.ok ? 0 : 1;
  } else if (check.login_exists && !rotate) {
    console.log(
      JSON.stringify({
        event: "sc_not_worker_login_present",
        ...check,
        message: "login exists; set WORKER_LOGIN_ROTATE_PASSWORD=1 to rotate password",
      }),
    );
    process.exitCode = check.ok ? 0 : 1;
  } else {
    const password = randomBytes(24).toString("base64url");
    const escapedPassword = password.replace(/'/g, "''");
    if (!check.login_exists) {
      await client.query(
        `CREATE ROLE ${LOGIN} LOGIN PASSWORD '${escapedPassword}'
           NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION`,
      );
    } else {
      await client.query(`ALTER ROLE ${LOGIN} PASSWORD '${escapedPassword}'`);
    }
    await client.query(`REVOKE ALL ON DATABASE postgres FROM ${LOGIN}`).catch(() => {});
    await client.query(`REVOKE bomi_notification_owner FROM ${LOGIN}`).catch(() => {});
    await client.query(`REVOKE bomi_app FROM ${LOGIN}`).catch(() => {});
    await client.query(`REVOKE bomi_login FROM ${LOGIN}`).catch(() => {});
    await client.query(`GRANT bomi_notification_worker TO ${LOGIN}`);
    const after = await verifyLogin();
    if (!after.ok) throw new Error("worker login verification failed after provision");
    const workerUrl = poolerWorkerUrl(password);
    const hashSecret = randomBytes(32).toString("hex");
    mkdirSync(secretsDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const secretFile = path.join(secretsDir, `render-env-${stamp}.json`);
    writeFileSync(
      secretFile,
      JSON.stringify(
        {
          DATABASE_URL_NOTIFICATION_WORKER: workerUrl,
          NOTIFICATION_RECIPIENT_HASH_SECRET: hashSecret,
          BOMI_NOTIFICATION_WORKER: "1",
          BOMI_NOTIFICATION_WORKER_MODE: "in_process",
          NOTIFICATION_EMAIL_PROVIDER: "mock",
          NOTIFICATION_SMS_PROVIDER: "mock",
        },
        null,
        2,
      ) + "\n",
      { mode: 0o600 },
    );
    console.log(
      JSON.stringify({
        event: "sc_not_worker_login_provisioned",
        login: LOGIN,
        verify: after,
        secrets_file: secretFile,
        rotated: rotate || !check.login_exists,
      }),
    );
  }
} catch (error) {
  console.error(
    JSON.stringify({
      event: "sc_not_worker_login_fail",
      reason: error instanceof Error ? error.message : String(error),
    }),
  );
  process.exitCode = 1;
} finally {
  await client.end();
}