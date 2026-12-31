import type { Client } from "pg";

/** Shared IDs with Tranche 2/3 disposable multi-business suites. */
export const WORKER_FIXTURE_TENANT = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c101";
export const WORKER_FIXTURE_BUSINESS_A = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1a1";
export const WORKER_FIXTURE_BUSINESS_B = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1b2";
export const WORKER_FIXTURE_USER = "c0c0c0c0-c0c0-4c0c-8c0c-c0c0c0c0c001";
export const WORKER_FIXTURE_SUBJECT = "d0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d001";
export const WORKER_FIXTURE_ITEM_A = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1a2";
export const WORKER_FIXTURE_ITEM_B = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1b5";
export const WORKER_FIXTURE_BRANCH_B = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1b3";

/** Idempotent prerequisites so Tranche 3.1 outbox tests do not depend on file run order alone. */
export async function seedOutboxWorkerOperatingFixtures(admin: Client): Promise<void> {
  await admin.query("BEGIN");
  await admin.query("SET session_replication_role = replica");
  const legal = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1aa";
  await admin.query(
    `INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'Group Co', 'active') ON CONFLICT DO NOTHING`,
    [WORKER_FIXTURE_TENANT],
  );
  await admin.query(
    `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1, $2, 'active') ON CONFLICT DO NOTHING`,
    [WORKER_FIXTURE_USER, WORKER_FIXTURE_SUBJECT],
  );
  await admin.query(
    `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1, $2, 'active') ON CONFLICT DO NOTHING`,
    [WORKER_FIXTURE_TENANT, WORKER_FIXTURE_USER],
  );
  await admin.query(
    `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id)
     VALUES ($1, $2, 'Group LE', 'active', $3) ON CONFLICT DO NOTHING`,
    [legal, WORKER_FIXTURE_TENANT, WORKER_FIXTURE_USER],
  );
  await admin.query(
    `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id)
     VALUES ($1, $2, $4, 'Business A', 'active', $3), ($5, $2, $4, 'Business B', 'active', $3)
     ON CONFLICT (id) DO UPDATE
       SET owner_user_account_id = EXCLUDED.owner_user_account_id,
           status = 'active'`,
    [
      WORKER_FIXTURE_BUSINESS_A,
      WORKER_FIXTURE_TENANT,
      WORKER_FIXTURE_USER,
      legal,
      WORKER_FIXTURE_BUSINESS_B,
    ],
  );
  const brand = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1bb";
  await admin.query(
    `INSERT INTO brands (id, tenant_id, business_id, name, status, owner_user_account_id)
     VALUES ($1, $2, $3, 'B Brand', 'active', $4) ON CONFLICT DO NOTHING`,
    [brand, WORKER_FIXTURE_TENANT, WORKER_FIXTURE_BUSINESS_B, WORKER_FIXTURE_USER],
  );
  await admin.query(
    `INSERT INTO branches (id, tenant_id, business_id, brand_id, name, status, owner_user_account_id)
     VALUES ($1, $2, $3, $4, 'B Branch', 'active', $5) ON CONFLICT DO NOTHING`,
    [
      WORKER_FIXTURE_BRANCH_B,
      WORKER_FIXTURE_TENANT,
      WORKER_FIXTURE_BUSINESS_B,
      brand,
      WORKER_FIXTURE_USER,
    ],
  );
  await admin.query(
    `INSERT INTO inventory_items (id, tenant_id, name, scope_type, scope_id, owner_user_account_id)
     VALUES ($1, $2, 'Item A', 'business', $3, $4), ($5, $2, 'Item B', 'business', $6, $4)
     ON CONFLICT DO NOTHING`,
    [
      WORKER_FIXTURE_ITEM_A,
      WORKER_FIXTURE_TENANT,
      WORKER_FIXTURE_BUSINESS_A,
      WORKER_FIXTURE_USER,
      WORKER_FIXTURE_ITEM_B,
      WORKER_FIXTURE_BUSINESS_B,
    ],
  );
  const permInv = await admin.query<{ id: string }>(
    `SELECT id FROM permissions WHERE code = 'inventory.read'`,
  );
  const permInvId = permInv.rows[0]?.id;
  if (permInvId) {
    await admin.query(
      `INSERT INTO inventory_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2),
              ($1, $2, $3, 'business', $5, 'active', $2),
              ($1, $2, $3, 'branch', $6, 'active', $2)
       ON CONFLICT DO NOTHING`,
      [
        WORKER_FIXTURE_TENANT,
        WORKER_FIXTURE_USER,
        permInvId,
        WORKER_FIXTURE_BUSINESS_A,
        WORKER_FIXTURE_BUSINESS_B,
        WORKER_FIXTURE_BRANCH_B,
      ],
    );
  }
  await admin.query("SET session_replication_role = origin");
  await admin.query("COMMIT");
}

export async function assertWorkerActorMayOperateBusiness(
  admin: Client,
  businessId: string,
): Promise<void> {
  await admin.query("BEGIN");
  await admin.query("SET LOCAL ROLE bomi_app");
  await admin.query("SELECT set_config('bomi.user_account_id', $1, false)", [""]);
  await admin.query("SELECT set_config('bomi.user_account_id', $1, true)", [WORKER_FIXTURE_USER]);
  await admin.query("SELECT set_config('bomi.tenant_id', $1, false)", [""]);
  await admin.query("SELECT set_config('bomi.tenant_id', $1, true)", [WORKER_FIXTURE_TENANT]);
  const ok = await admin.query<{ ok: boolean }>(
    `SELECT bomi.actor_may_operate_business($1::uuid) AS ok`,
    [businessId],
  );
  await admin.query("ROLLBACK");
  if (!ok.rows[0]?.ok) {
    throw new Error(
      `Fixture user cannot operate business ${businessId}; outbox worker prerequisites are incomplete.`,
    );
  }
}