/** SC-PAY WP2 post-migration verifier (0041 membership + 0042 intent RLS). */

import { verifyScPayWp1, recordVerificationCheck } from "./sc-pay-wp1-verify.mjs";

/**
 * @param {import("pg").Client} client
 */
export async function verifyScPayWp2(client) {
  const wp1 = await verifyScPayWp1(client);
  const checks = { ...wp1.checks };
  const failures = [...wp1.failures];
  const fail = (key, ok, detail) => recordVerificationCheck(checks, failures, key, ok, detail);

  const member = await client.query(
    `SELECT pg_has_role('bomi_app', 'bomi_payment_webhook', 'MEMBER') AS ok`,
  );
  fail("wp2_0041_app_webhook_member", member.rows[0]?.ok === true);

  let selectDenied = false;
  let usedSavepoint = false;
  try {
    await client.query("SAVEPOINT wp2_webhook_probe");
    usedSavepoint = true;
  } catch (error) {
    if (error?.code !== "25P01") throw error;
    await client.query("BEGIN");
  }
  try {
    try {
      await client.query("SET LOCAL ROLE bomi_payment_webhook");
      await client.query(`SELECT 1 FROM commerce_payment_intents LIMIT 1`);
    } catch {
      selectDenied = true;
    }
    if (usedSavepoint) {
      await client.query("ROLLBACK TO SAVEPOINT wp2_webhook_probe");
    } else {
      await client.query("ROLLBACK");
    }
  } catch (probeError) {
    if (usedSavepoint) {
      await client.query("ROLLBACK TO SAVEPOINT wp2_webhook_probe").catch(() => {});
    } else {
      await client.query("ROLLBACK").catch(() => {});
    }
    throw probeError;
  }
  fail("wp2_webhook_no_intent_select", selectDenied);

  const whExec = await client.query(
    `SELECT has_function_privilege(
       'bomi_payment_webhook',
       to_regprocedure('bomi.commerce_apply_payment_provider_event(text, text, text, text, text, bigint, text, text)'),
       'EXECUTE') AS ok`,
  );
  fail("wp2_webhook_apply_execute", whExec.rows[0]?.ok === true);

  const policy = await client.query(
    `SELECT pg_get_expr(p.polqual, p.polrelid) AS qual
       FROM pg_policy p
       JOIN pg_class c ON c.oid = p.polrelid
      WHERE c.relname = 'commerce_payment_intents'
        AND p.polname = 'commerce_payment_intents_select'`,
  );
  const qual = policy.rows[0]?.qual ?? "";
  fail(
    "wp2_0042_storefront_intent_policy",
    qual.includes("current_storefront_id()") && qual.includes("is_active_member"),
  );

  const publicGrants = await client.query(
    `SELECT count(*)::int AS n
       FROM information_schema.table_privileges
      WHERE grantee = 'PUBLIC'
        AND table_schema = 'public'
        AND table_name LIKE 'commerce_payment%'`,
  );
  fail("wp2_no_public_payment_table_grants", publicGrants.rows[0].n === 0, `n=${publicGrants.rows[0].n}`);

  return { ok: failures.length === 0, checks, failures };
}