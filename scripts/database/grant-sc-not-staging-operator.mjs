#!/usr/bin/env node
/**
 * Durable staging grants: commerce.notification.read/operate at **business** scope
 * for the staging smoke operator only (not all business roles).
 *
 * HOSTED_EXECUTION_APPROVED=1 and DATABASE_ADMIN_URL required.
 * GRANT_SC_NOT_VERIFY_ONLY=1 — read-only check.
 */
import pg from "pg";
import { loadEnvLocal, poolerPgClientOptions } from "./load-env-local.mjs";

loadEnvLocal();
const verifyOnly = process.env.GRANT_SC_NOT_VERIFY_ONLY === "1";
const approved = process.env.HOSTED_EXECUTION_APPROVED === "1";
const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url || (!verifyOnly && !approved)) {
  console.error(
    JSON.stringify({
      event: "sc_not_grant_refused",
      need: [...(verifyOnly ? [] : ["HOSTED_EXECUTION_APPROVED=1"]), "DATABASE_ADMIN_URL"],
    }),
  );
  process.exit(2);
}

const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BUSINESS = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const OPERATOR_USER = "11111111-1111-4111-8111-111111111111";

const client = new pg.Client(poolerPgClientOptions(url));
await client.connect();

async function state() {
  const rows = await client.query(
    `SELECT p.code, g.scope_type, g.scope_id::text, g.status
       FROM commerce_permission_grants g
       JOIN permissions p ON p.id = g.permission_id
      WHERE g.tenant_id = $1::uuid
        AND g.actor_user_account_id = $2::uuid
        AND p.code IN ('commerce.notification.read', 'commerce.notification.operate')
      ORDER BY p.code`,
    [TENANT, OPERATOR_USER],
  );
  const ok =
    rows.rows.length === 2 &&
    rows.rows.every(
      (row) =>
        row.status === "active" &&
        row.scope_type === "business" &&
        row.scope_id === BUSINESS,
    );
  return { ok, grants: rows.rows };
}

try {
  if (verifyOnly) {
    const result = await state();
    console.log(JSON.stringify({ event: "sc_not_grant_verify", ...result }));
    process.exitCode = result.ok ? 0 : 1;
  } else {
    await client.query("BEGIN");
    try {
      await client.query("SELECT set_config('bomi.tenant_id', $1, true)", [TENANT]);
      const inserted = await client.query(
        `INSERT INTO commerce_permission_grants
           (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         SELECT $1::uuid, $2::uuid, p.id, 'business', $3::uuid, 'active', $2::uuid
           FROM permissions p
          WHERE p.code IN ('commerce.notification.read', 'commerce.notification.operate')
            AND NOT EXISTS (
              SELECT 1 FROM commerce_permission_grants g
               WHERE g.tenant_id = $1::uuid
                 AND g.actor_user_account_id = $2::uuid
                 AND g.permission_id = p.id
                 AND g.scope_type = 'business'
                 AND g.scope_id = $3::uuid
                 AND g.status = 'active'
            )
         RETURNING id, (SELECT code FROM permissions WHERE id = permission_id) AS code`,
        [TENANT, OPERATOR_USER, BUSINESS],
      );
      await client.query("COMMIT");
      const result = await state();
      if (!result.ok) throw new Error("grant post-check failed");
      console.log(
        JSON.stringify({
          event: "sc_not_grant_applied",
          inserted: inserted.rows.length,
          ...result,
        }),
      );
    } catch (insertError) {
      await client.query("ROLLBACK").catch(() => {});
      throw insertError;
    }
  }
} catch (error) {
  console.error(
    JSON.stringify({
      event: "sc_not_grant_fail",
      reason: error instanceof Error ? error.message : String(error),
    }),
  );
  process.exitCode = 1;
} finally {
  await client.end();
}