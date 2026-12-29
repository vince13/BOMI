#!/usr/bin/env node
/** Read-only: verify local DATABASE_URL_APP can connect as non-superuser (Gate A). Never logs secrets. */
import pg from "pg";
import { loadEnvLocal } from "./load-env-local.mjs";

loadEnvLocal();
let url = process.env.DATABASE_URL_APP?.trim();
if (!url && process.env.BOMI_LOCAL_LOGIN_PASSWORD) {
  const pw = encodeURIComponent(process.env.BOMI_LOCAL_LOGIN_PASSWORD);
  url = `postgresql://bomi_login:${pw}@127.0.0.1:54329/bomi`;
}
if (!url) {
  console.log(JSON.stringify({ event: "gate_a_probe_fail", reason: "DATABASE_URL_APP_missing" }));
  process.exit(1);
}
const host = (() => {
  try {
    const u = new URL(url.replace(/^postgresql:/, "postgres:"));
    return `${u.hostname}:${u.port || "5432"}/${u.pathname.replace(/^\//, "")}`;
  } catch {
    return "unparseable";
  }
})();
const client = new pg.Client({ connectionString: url });
try {
  await client.connect();
  const role = await client.query(
    `SELECT rolname, rolsuper, rolbypassrls, rolcanlogin
       FROM pg_roles WHERE rolname = session_user`,
  );
  const row = role.rows[0];
  const ok =
    row &&
    row.rolsuper === false &&
    row.rolbypassrls === false &&
    row.rolcanlogin === true;
  console.log(
    JSON.stringify({
      event: ok ? "gate_a_db_probe_ok" : "gate_a_db_probe_fail",
      host,
      session_user: row?.rolname ?? null,
      rolsuper: row?.rolsuper ?? null,
      rolbypassrls: row?.rolbypassrls ?? null,
      rolcanlogin: row?.rolcanlogin ?? null,
    }),
  );
  process.exit(ok ? 0 : 1);
} catch (error) {
  console.log(
    JSON.stringify({
      event: "gate_a_db_probe_fail",
      host,
      code: error.code,
      message: String(error.message ?? error).slice(0, 120),
    }),
  );
  process.exit(1);
} finally {
  await client.end().catch(() => {});
}