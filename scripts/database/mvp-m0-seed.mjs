import { M0_IDS } from "./mvp-m0-ids.mjs";

async function grantWorkflow(client, tenantId, actorId, code, scopeType, scopeId) {
  await client.query(
    `INSERT INTO workflow_permission_grants (
       tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
     )
     SELECT $1::uuid, $2::uuid, p.id, $3, $4::uuid, 'active', $2::uuid
       FROM permissions AS p
      WHERE p.code = $5
        AND NOT EXISTS (
          SELECT 1 FROM workflow_permission_grants AS g
           WHERE g.tenant_id = $1::uuid
             AND g.actor_user_account_id = $2::uuid
             AND g.permission_id = p.id
             AND g.scope_type = $3
             AND g.scope_id IS NOT DISTINCT FROM $4::uuid
             AND g.status = 'active'
        )`,
    [tenantId, actorId, scopeType, scopeId, code],
  );
}

/** Fresh M0 tenant: submitter + operator + staff accounts; no canonical org until HTTP activate. */
export async function seedM0FreshTenant(client) {
  const {
    tenantId,
    submitterUserId,
    submitterSubject,
    operatorUserId,
    operatorSubject,
    staffUserId,
    staffSubject,
  } = M0_IDS;

  await client.query("BEGIN");
  await client.query("SET session_replication_role = replica");
  await client.query(
    `INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'M0 Fresh Tenant', 'active')
     ON CONFLICT (id) DO NOTHING`,
    [tenantId],
  );
  for (const [id, sub] of [
    [submitterUserId, submitterSubject],
    [operatorUserId, operatorSubject],
    [staffUserId, staffSubject],
  ]) {
    await client.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1::uuid, $2::uuid, 'active')
       ON CONFLICT (id) DO UPDATE SET supabase_user_id = EXCLUDED.supabase_user_id, status = 'active'`,
      [id, sub],
    );
  }
  for (const userId of [submitterUserId, operatorUserId, staffUserId]) {
    await client.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1::uuid, $2::uuid, 'active')
       ON CONFLICT (tenant_id, user_account_id) DO UPDATE SET status = 'active'`,
      [tenantId, userId],
    );
  }

  const boot = await client.query(
    `SELECT 1 FROM access_permission_grants
      WHERE tenant_id = $1::uuid AND actor_user_account_id = $2::uuid
        AND status = 'active' LIMIT 1`,
    [tenantId, operatorUserId],
  );
  if (boot.rowCount === 0) {
    await client.query(`SELECT bomi.bootstrap_grant_administrator($1::uuid, $2::uuid, 'tenant', NULL)`, [
      tenantId,
      operatorUserId,
    ]);
  }

  await grantWorkflow(client, tenantId, submitterUserId, "workflow.submit", "tenant", null);
  await grantWorkflow(client, tenantId, operatorUserId, "workflow.approve", "tenant", null);

  await client.query("SET session_replication_role = origin");
  await client.query("COMMIT");

  return { ...M0_IDS };
}