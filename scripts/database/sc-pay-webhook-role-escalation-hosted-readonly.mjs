#!/usr/bin/env node
/** Hosted read-only: bomi_app → bomi_payment_webhook membership and secret_payloads ACL. */
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal, poolerPgClientOptions } from "./load-env-local.mjs";

const EXPECTED = "wadhuazwjgyvdcfceunu";
loadEnvLocal();
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url) throw new Error("DATABASE_ADMIN_URL required");
const tenant = decodeURIComponent(new URL(url.replace(/^postgresql:/, "postgres:")).username).split(".").pop();
if (tenant !== EXPECTED) throw new Error(`project ref mismatch: ${tenant}`);

const client = new pg.Client(poolerPgClientOptions(url));
await client.connect();

const out = { project_ref: tenant, collected_utc: new Date().toISOString(), results: {} };

const queries = {
  membership_options: `
    SELECT r.rolname AS grantee_role,
           m.rolname AS member_role,
           a.admin_option,
           a.inherit_option,
           a.set_option
      FROM pg_auth_members a
      JOIN pg_roles r ON r.oid = a.roleid
      JOIN pg_roles m ON m.oid = a.member
     WHERE m.rolname = 'bomi_app' AND r.rolname = 'bomi_payment_webhook'`,
  has_member: `SELECT pg_has_role('bomi_app', 'bomi_payment_webhook', 'MEMBER') AS member,
    pg_has_role('bomi_app', 'bomi_payment_webhook', 'USAGE') AS usage,
    pg_has_role('bomi_app', 'bomi_payment_webhook', 'SET') AS set_role`,
  secret_payloads_acl: `
    SELECT p.proname,
      pg_get_userbyid(p.proowner) AS owner,
      has_function_privilege('bomi_app', p.oid, 'EXECUTE') AS bomi_app_exec,
      has_function_privilege('bomi_payment_webhook', p.oid, 'EXECUTE') AS webhook_exec,
      pg_get_function_identity_arguments(p.oid) AS args,
      pg_catalog.array_to_string(p.proacl::text[], ', ') AS acl
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'bomi' AND p.proname = 'commerce_payment_webhook_secret_payloads'`,
  set_role_simulation: null,
};

for (const [k, q] of Object.entries(queries)) {
  if (!q) continue;
  try {
    out.results[k] = (await client.query(q)).rows;
  } catch (e) {
    out.results[k] = { error: e.message };
  }
}

try {
  await client.query("BEGIN");
  await client.query("SET LOCAL ROLE bomi_app");
  let assume = false;
  let assumeErr = null;
  try {
    await client.query("SET LOCAL ROLE bomi_payment_webhook");
    const who = await client.query(`SELECT current_user AS u, session_user AS su`);
    assume = who.rows[0]?.u === "bomi_payment_webhook";
    out.results.set_role_simulation = { assumed: assume, who: who.rows[0] };
  } catch (e) {
    assumeErr = e.message;
    out.results.set_role_simulation = { assumed: false, error: assumeErr };
  }
  await client.query("ROLLBACK");
} catch (e) {
  out.results.set_role_simulation = { error: e.message };
  await client.query("ROLLBACK").catch(() => {});
}

await client.end();

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../.local");
mkdirSync(dir, { recursive: true });
const ts = new Date().toISOString().replace(/[:.]/g, "-");
const outPath = path.join(dir, `sc-pay-webhook-role-escalation-hosted-${ts}.json`);
writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log(JSON.stringify({ event: "webhook_role_escalation_hosted", outPath, ...out.results }));