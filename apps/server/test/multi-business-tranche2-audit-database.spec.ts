/**
 * Migration 0093 — record_business_activation_audit security (disposable DB).
 */
import { Client } from "pg";

const enabled = Boolean(process.env.DATABASE_URL_APP && process.env.DATABASE_ADMIN_URL);
const describeDb = enabled ? describe : describe.skip;

const tenant = "a2a2a2a2-a2a2-4a2a-8a2a-a2a2a2a2a201";
const user = "a3a3a3a3-a3a3-4a3a-8a3a-a3a3a3a3a301";
const userNoInit = "a4a4a4a4-a4a4-4a4a-8a4a-a4a4a4a4a401";
const supabaseInit = "a5a5a5a5-a5a5-4a5a-8a5a-a5a5a5a5a501";
const supabaseNoInit = "a6a6a6a6-a6a6-4a6a-8a6a-a6a6a6a6a601";
const requestId = "f1f1f1f1-f1f1-4f1f-8f1f-f1f1f1f1f1f1";

async function withAppSession(
  client: Client,
  actor: string,
  work: () => Promise<void>,
): Promise<void> {
  await client.query("BEGIN");
  await client.query("SET LOCAL ROLE bomi_app");
  await client.query(`SELECT set_config('bomi.tenant_id', $1, true)`, [tenant]);
  await client.query(`SELECT set_config('bomi.user_account_id', $1, true)`, [actor]);
  try {
    await work();
    await client.query("RESET ROLE");
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

describeDb("record_business_activation_audit — database security", () => {
  let admin: Client;
  let app: Client;

  beforeAll(async () => {
    admin = new Client({ connectionString: process.env.DATABASE_ADMIN_URL });
    app = new Client({ connectionString: process.env.DATABASE_URL_APP });
    await admin.connect();
    await app.connect();
    await admin.query("BEGIN");
    await admin.query("SET session_replication_role = replica");
    await admin.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'Group Co', 'active') ON CONFLICT DO NOTHING`,
      [tenant],
    );
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1, $3::uuid, 'active'), ($2, $4::uuid, 'active') ON CONFLICT (id) DO NOTHING`,
      [user, userNoInit, supabaseInit, supabaseNoInit],
    );
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1, $2, 'active'), ($1, $3, 'active') ON CONFLICT DO NOTHING`,
      [tenant, user, userNoInit],
    );
    const permInit = await admin.query(
      `SELECT id FROM permissions WHERE code = 'shared.initiate_business_activation'`,
    );
    const permInitId = permInit.rows[0]?.id;
    if (permInitId) {
      await admin.query(
        `INSERT INTO access_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id, provisioned_by)
         SELECT $1, $2, $3, 'tenant', NULL, 'active', $2, 'provisioning'
         WHERE NOT EXISTS (
           SELECT 1 FROM access_permission_grants AS g
            WHERE g.tenant_id = $1 AND g.actor_user_account_id = $2 AND g.permission_id = $3
              AND g.scope_type = 'tenant' AND g.scope_id IS NULL AND g.status = 'active'
         )`,
        [tenant, user, permInitId],
      );
    }
    await admin.query(
      `INSERT INTO business_activation_requests (
         id, initiator_user_account_id, arrangement, host_tenant_id, status,
         owner_confirmed_at, owner_confirmed_by
       ) VALUES ($1, $2, 'model_a', $3, 'awaiting_review', now(), $2)`,
      [requestId, user, tenant],
    );
    await admin.query("SET session_replication_role = origin");
    await admin.query("COMMIT");
  });

  afterAll(async () => {
    await app?.end().catch(() => undefined);
    await admin?.end().catch(() => undefined);
  });

  it("allows audit only for owner-confirmed request with initiation grant", async () => {
    await withAppSession(app, user, async () => {
      await app.query(`SELECT bomi.record_business_activation_audit($1::uuid)`, [requestId]);
    });
    const row = await admin.query<{ action: string; payload: { arrangement: string } }>(
      `SELECT action, payload FROM audit_events
        WHERE object_id = $1 AND action = 'business_activation_owner_confirmed'`,
      [requestId],
    );
    expect(row.rows[0]?.action).toBe("business_activation_owner_confirmed");
    expect(row.rows[0]?.payload.arrangement).toBe("model_a");
  });

  it("is idempotent for the same request id", async () => {
    await withAppSession(app, user, async () => {
      await app.query(`SELECT bomi.record_business_activation_audit($1::uuid)`, [requestId]);
    });
    const count = await admin.query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM audit_events
        WHERE object_id = $1 AND action = 'business_activation_owner_confirmed'`,
      [requestId],
    );
    expect(count.rows[0]?.n).toBe("1");
  });

  it("denies actor without initiation grant", async () => {
    await expect(
      withAppSession(app, userNoInit, async () => {
        await app.query(`SELECT bomi.record_business_activation_audit($1::uuid)`, [requestId]);
      }),
    ).rejects.toThrow(/initiation grant|42501/);
  });

  it("denies unconfirmed activation request", async () => {
    const draftId = "f2f2f2f2-f2f2-4f2f-8f2f-f2f2f2f2f2f2";
    await admin.query(
      `INSERT INTO business_activation_requests (id, initiator_user_account_id, arrangement, host_tenant_id, status)
       VALUES ($1, $2, 'model_b', $3, 'draft')`,
      [draftId, user, tenant],
    );
    await expect(
      withAppSession(app, user, async () => {
        await app.query(`SELECT bomi.record_business_activation_audit($1::uuid)`, [draftId]);
      }),
    ).rejects.toThrow(/not owner-confirmed|42501/);
  });

  it("blocks direct audit_events insert for bomi_app", async () => {
    await expect(
      withAppSession(app, user, async () => {
        await app.query(
          `INSERT INTO audit_events (tenant_id, actor_user_account_id, action, object_type, object_id, payload)
           VALUES ($1, $2, 'forged', 'business_activation_request', $3, '{"arrangement":"model_b"}')`,
          [tenant, user, requestId],
        );
      }),
    ).rejects.toThrow(/change trigger|permission denied for table audit_events|42501/);
  });
});