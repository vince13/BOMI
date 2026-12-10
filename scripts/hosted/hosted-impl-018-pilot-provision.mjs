#!/usr/bin/env node
/**
 * Provision IMPL-018 disposable pilot tenant on hosted Postgres (admin only).
 * Does NOT touch G-C4 assurance tenant or D Sams configuration.
 */
import pg from "pg";
import { loadEnvLocal, pgSslOption } from "../database/load-env-local.mjs";
import { G_C4_TENANT } from "../database/g-c4-postflight.mjs";
import { PILOT, assertPilotIdsSafe } from "./hosted-impl-018-pilot-ids.mjs";

loadEnvLocal();
assertPilotIdsSafe();

if (process.env.HOSTED_PILOT_PROVISION_APPROVED !== "1") {
  console.error("HOSTED_PILOT_PROVISION_APPROVED=1 required");
  process.exit(2);
}

const url = process.env.DATABASE_ADMIN_URL?.trim();
if (!url) {
  console.error("DATABASE_ADMIN_URL required");
  process.exit(2);
}

const client = new pg.Client({ connectionString: url, ssl: pgSslOption() });
await client.connect();

try {
  const existing = await client.query(`SELECT id, legal_name FROM tenants WHERE id = $1`, [PILOT.tenantId]);
  if (existing.rowCount && process.env.HOSTED_PILOT_FORCE !== "1") {
    console.log(JSON.stringify({ event: "pilot_tenant_exists", tenantId: PILOT.tenantId }));
    process.exit(0);
  }

  await client.query("BEGIN");
  await client.query("SET session_replication_role = replica");
  await client.query(
    `INSERT INTO tenants (id, legal_name, status) VALUES ($1::uuid, $2, 'active')
     ON CONFLICT (id) DO UPDATE SET legal_name = EXCLUDED.legal_name, status = 'active'`,
    [PILOT.tenantId, PILOT.legalName],
  );

  for (const [userId, subject] of [
    [PILOT.submitterUserId, PILOT.submitterSubject],
    [PILOT.operatorUserId, PILOT.operatorSubject],
    [PILOT.staffUserId, PILOT.staffSubject],
  ]) {
    await client.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1::uuid, $2::uuid, 'active')
       ON CONFLICT (id) DO UPDATE SET supabase_user_id = EXCLUDED.supabase_user_id, status = 'active'`,
      [userId, subject],
    );
    await client.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status)
       VALUES ($1::uuid, $2::uuid, 'active')
       ON CONFLICT (tenant_id, user_account_id) DO UPDATE SET status = 'active'`,
      [PILOT.tenantId, userId],
    );
  }

  await client.query(
    `SELECT bomi.bootstrap_grant_administrator($1::uuid, $2::uuid, 'tenant', NULL)`,
    [PILOT.tenantId, PILOT.operatorUserId],
  );

  async function grantWorkflow(actorId, code) {
    await client.query(
      `INSERT INTO workflow_permission_grants (
         tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
       )
       SELECT $1::uuid, $2::uuid, p.id, 'tenant', NULL, 'active', $2::uuid
         FROM permissions AS p
        WHERE p.code = $3
          AND NOT EXISTS (
            SELECT 1 FROM workflow_permission_grants AS g
             WHERE g.tenant_id = $1::uuid AND g.actor_user_account_id = $2::uuid
               AND g.permission_id = p.id AND g.scope_type = 'tenant' AND g.scope_id IS NULL AND g.status = 'active'
          )`,
      [PILOT.tenantId, actorId, code],
    );
  }

  await grantWorkflow(PILOT.submitterUserId, "workflow.submit");
  await grantWorkflow(PILOT.operatorUserId, "workflow.approve");

  await client.query("SET session_replication_role = origin");
  await client.query("COMMIT");

  const assuranceCollision = await client.query(
    `SELECT count(*)::int AS n FROM onboarding_activation_outcomes
      WHERE tenant_id = $1 AND business_id = $2`,
    [G_C4_TENANT, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab"],
  );

  console.log(
    JSON.stringify({
      event: "pilot_tenant_provisioned",
      tenantId: PILOT.tenantId,
      forbidden_assurance_tenant: G_C4_TENANT,
      assurance_outcome_collision_check: assuranceCollision.rows[0].n,
    }),
  );
} catch (e) {
  await client.query("ROLLBACK").catch(() => undefined);
  throw e;
} finally {
  await client.end();
}