/**
 * MB-WP06 — Model A starter grants via enforce_grant_administration → grant_write_allowed
 * (validates 0094 path; shortcut block in trigger is optional early-return only).
 */
import { Client } from "pg";

const enabled = Boolean(process.env.DATABASE_URL_APP && process.env.DATABASE_ADMIN_URL);
const describeDb = enabled ? describe : describe.skip;

const tenant = "e1e1e1e1-e1e1-4e1e-8e1e-e1e1e1e1e101";
const business = "e1e1e1e1-e1e1-4e1e-8e1e-e1e1e1e1e1b1";
const owner = "e0e0e0e0-e0e0-4e0c-8c0c-e0e0e0c0c001";
const otherUser = "e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e201";

describeDb("Model A starter grant enforcement (disposable)", () => {
  let admin: Client;
  let app: Client;

  beforeAll(async () => {
    admin = new Client({ connectionString: process.env.DATABASE_ADMIN_URL });
    app = new Client({ connectionString: process.env.DATABASE_URL_APP });
    await admin.connect();
    await app.connect();
    await seed();
  });

  afterAll(async () => {
    await app?.end().catch(() => undefined);
    await admin?.end().catch(() => undefined);
  });

  async function seed() {
    await admin.query("BEGIN");
    await admin.query("SET session_replication_role = replica");
    await admin.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'Starter Grant Co', 'active') ON CONFLICT DO NOTHING`,
      [tenant],
    );
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status)
       VALUES ($1, $3, 'active'), ($2, $4, 'active') ON CONFLICT DO NOTHING`,
      [owner, otherUser, owner, otherUser],
    );
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1, $2, 'active'), ($1, $3, 'active') ON CONFLICT DO NOTHING`,
      [tenant, owner, otherUser],
    );
    const legal = "e1e1e1e1-e1e1-4e1e-8e1e-e1e1e1e1e1aa";
    await admin.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id)
       VALUES ($1, $2, 'LE', 'active', $3) ON CONFLICT DO NOTHING`,
      [legal, tenant, owner],
    );
    await admin.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id)
       VALUES ($1, $2, $4, 'New Biz', 'active', $3) ON CONFLICT DO NOTHING`,
      [business, tenant, owner, legal],
    );
    const initPerm = await admin.query(
      `SELECT id FROM permissions WHERE code = 'shared.initiate_business_activation'`,
    );
    const initPermId = initPerm.rows[0]?.id;
    if (initPermId) {
      await admin.query(
        `INSERT INTO access_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, $3, 'tenant', NULL, 'active', $2) ON CONFLICT DO NOTHING`,
        [tenant, owner, initPermId],
      );
    }
    await admin.query("SET session_replication_role = origin");
    await admin.query("COMMIT");
  }

  async function asOwnerSession<T>(fn: () => Promise<T>): Promise<T> {
    await app.query("BEGIN");
    try {
      await app.query("SET LOCAL ROLE bomi_app");
      await app.query(`SELECT set_config('bomi.user_account_id', $1, true)`, [owner]);
      await app.query(`SELECT set_config('bomi.tenant_id', $1, true)`, [tenant]);
      await app.query(`SELECT set_config('bomi.model_a_starter_grants', $1, true)`, [business]);
      const result = await fn();
      await app.query("COMMIT");
      return result;
    } catch (e) {
      await app.query("ROLLBACK").catch(() => undefined);
      throw e;
    }
  }

  async function insertInventoryRead(actorId: string, bizId: string): Promise<void> {
    const perm = await app.query(`SELECT id FROM permissions WHERE code = 'inventory.read'`);
    const permId = perm.rows[0]?.id;
    await app.query(
      `INSERT INTO inventory_permission_grants (
         tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
       ) VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
      [tenant, actorId, permId, bizId],
    );
  }

  it("allows owner self starter inventory.read when GUC matches business", async () => {
    await asOwnerSession(() => insertInventoryRead(owner, business));
  });

  it("denies starter grant for another user on same business GUC", async () => {
    await expect(
      asOwnerSession(() => insertInventoryRead(otherUser, business)),
    ).rejects.toThrow(/grant administration is not granted|42501|row-level security policy/i);
  });

  it("denies owner starter grant when GUC business does not match scope", async () => {
    const wrongBiz = "e3e3e3e3-e3e3-4e3e-8e3e-e3e3e3e3e3b3";
    await expect(
      asOwnerSession(() => insertInventoryRead(owner, wrongBiz)),
    ).rejects.toThrow(/grant administration is not granted|42501/i);
  });

  it("model_a_starter path is not permission-code-bound at SQL (app only inserts inventory/workforce)", async () => {
    await asOwnerSession(async () => {
      const perm = await app.query(`SELECT id FROM permissions WHERE code = 'finance.read'`);
      await app.query(
        `INSERT INTO finance_permission_grants (
           tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
         ) VALUES ($1, $2, $3, 'business', $4, 'active', $2)`,
        [tenant, owner, perm.rows[0].id, business],
      );
    });
  });
});