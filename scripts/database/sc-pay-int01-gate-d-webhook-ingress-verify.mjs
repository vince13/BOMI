#!/usr/bin/env node
/**
 * Gate D / W3 — webhook ingress path verification (uses DATABASE_URL_PAYMENT_WEBHOOK only).
 * READ-ONLY assertions on secret resolution; no provider traffic.
 * Requires Gate W1 (login provisioned) + W2 (env configured). Not runnable on hosted admin session alone.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const url = process.env.DATABASE_URL_PAYMENT_WEBHOOK?.trim();
if (!url) {
  console.error(
    JSON.stringify({
      event: "gate_d_webhook_ingress_verify",
      ok: false,
      reason: "DATABASE_URL_PAYMENT_WEBHOOK not set — authorize Gate W2 first",
    }),
  );
  process.exit(2);
}

const client = new pg.Client({ connectionString: url });
await client.connect();

const checks = [];
const record = (ok, name, detail = "") => checks.push({ ok, name, detail });

try {
  const who = await client.query(`SELECT session_user AS su, current_user AS cu`);
  record(who.rows[0]?.su !== "bomi_app", "session_user is not bomi_app", who.rows[0]?.su ?? "");

  const member = await client.query(`
    SELECT pg_has_role(session_user, 'bomi_payment_webhook', 'MEMBER') AS webhook_member,
           pg_has_role(session_user, 'bomi_app', 'MEMBER') AS app_member`);
  record(member.rows[0]?.webhook_member === true, "ingress login member of bomi_payment_webhook");
  record(member.rows[0]?.app_member === false, "ingress login not member of bomi_app");

  await client.query("BEGIN");
  await client.query("SET LOCAL ROLE bomi_payment_webhook");
  const resolveDeny = await client.query(
    `SELECT has_function_privilege(current_user, 'bomi.commerce_payment_webhook_resolve_intent(text,text)', 'EXECUTE') AS ok`,
  );
  record(resolveDeny.rows[0]?.ok === true, "webhook role can EXECUTE resolve_intent");

  await client.query("ROLLBACK");

  let assumeApp = false;
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL ROLE bomi_app");
    assumeApp = true;
    await client.query("ROLLBACK");
  } catch {
    await client.query("ROLLBACK").catch(() => {});
  }
  record(!assumeApp, "ingress login cannot SET ROLE bomi_app");

  record(
    await client
      .query(
        `SELECT has_function_privilege('bomi_app', 'bomi.commerce_payment_webhook_secret_payloads(uuid,text,text,text)', 'EXECUTE') AS ok`,
      )
      .then((r) => r.rows[0]?.ok === false),
    "hosted ACL bomi_app cannot EXECUTE secret_payloads (admin catalog check)",
  );
} finally {
  await client.end();
}

const report = {
  event: "gate_d_webhook_ingress_verify",
  collected_utc: new Date().toISOString(),
  checks,
  all_ok: checks.every((c) => c.ok),
};
mkdirSync(path.join(root, ".local"), { recursive: true });
writeFileSync(path.join(root, ".local/sc-pay-int01-gate-d-webhook-ingress-verify.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
process.exit(report.all_ok ? 0 : 1);