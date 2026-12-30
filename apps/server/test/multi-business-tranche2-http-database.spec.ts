/**
 * Multi-business Tranche 2 — scenarios A–E (disposable DB when DATABASE_URL_APP is set).
 */
import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import request from "supertest";
import { createServer } from "../src/main";

const enabled = Boolean(process.env.DATABASE_URL_APP && process.env.DATABASE_ADMIN_URL);
const describeDb = enabled ? describe : describe.skip;

const tenant = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c101";
const tenantB = "c2c2c2c2-c2c2-4c2c-8c2c-c2c2c2c2c201";
const businessA = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1a1";
const businessB = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1b2";
const branchB = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1b3";
const locationB = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1b4";
const invLocA = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1a3";
const invLocB = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1b6";
const itemA = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1a2";
const itemB = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1b5";
const user = "c0c0c0c0-c0c0-4c0c-8c0c-c0c0c0c0c001";
const userRevoked = "c4c4c4c4-c4c4-4c4c-8c4c-c4c4c4c4c401";
const subject = "d0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d001";
const subjectRevoked = "d4d4d4d4-d4d4-4d4d-8d4d-d4d4d4d4d401";
const forgedBusiness = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const secret = process.env.SUPABASE_JWT_SECRET ?? "multi-business-tranche2-secret";
const issuer = "https://project-ref.supabase.co/auth/v1";
const audience = "authenticated";

function token(sub: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

const auth = () => `Bearer ${token(subject)}`;

describeDb("Multi-business Tranche 2 HTTP + RLS", () => {
  let app: INestApplication;
  let admin: Client;
  const oldEnv = { ...process.env };

  beforeAll(async () => {
    admin = new Client({ connectionString: process.env.DATABASE_ADMIN_URL });
    await admin.connect();
    await seed();
    process.env.SUPABASE_JWT_SECRET = secret;
    process.env.SUPABASE_JWT_ISSUER = issuer;
    process.env.SUPABASE_JWT_AUDIENCE = audience;
    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app?.close().catch(() => undefined);
    await admin?.end().catch(() => undefined);
    process.env = oldEnv;
  });

  async function seed() {
    await admin.query("BEGIN");
    await admin.query("SET session_replication_role = replica");
    await admin.query(`INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'Group Co', 'active'), ($2, 'Independent Co', 'active') ON CONFLICT DO NOTHING`, [tenant, tenantB]);
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1, $2, 'active'), ($3, $4, 'active') ON CONFLICT DO NOTHING`,
      [user, subject, userRevoked, subjectRevoked],
    );
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1, $3, 'active'), ($2, $3, 'active'), ($1, $4, 'suspended') ON CONFLICT DO NOTHING`,
      [tenant, tenantB, user, userRevoked],
    );
    const legal = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1aa";
    await admin.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id)
       VALUES ($1, $2, 'Group LE', 'active', $3) ON CONFLICT DO NOTHING`,
      [legal, tenant, user],
    );
    await admin.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id)
       VALUES ($1, $2, $4, 'Business A', 'active', $3), ($5, $2, $4, 'Business B', 'active', $3) ON CONFLICT DO NOTHING`,
      [businessA, tenant, user, legal, businessB],
    );
    const brand = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1bb";
    await admin.query(
      `INSERT INTO brands (id, tenant_id, business_id, name, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'B Brand', 'active', $4) ON CONFLICT DO NOTHING`,
      [brand, tenant, businessB, user],
    );
    await admin.query(
      `INSERT INTO branches (id, tenant_id, business_id, brand_id, name, status, owner_user_account_id)
       VALUES ($1, $2, $3, $4, 'B Branch', 'active', $5) ON CONFLICT DO NOTHING`,
      [branchB, tenant, businessB, brand, user],
    );
    await admin.query(
      `INSERT INTO locations (id, tenant_id, branch_id, name, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'B Location', 'active', $4) ON CONFLICT DO NOTHING`,
      [locationB, tenant, branchB, user],
    );
    await admin.query(
      `INSERT INTO inventory_items (id, tenant_id, name, scope_type, scope_id, owner_user_account_id)
       VALUES ($1, $2, 'Item A', 'business', $3, $4), ($5, $2, 'Item B', 'business', $6, $4) ON CONFLICT DO NOTHING`,
      [itemA, tenant, businessA, user, itemB, businessB],
    );
    await admin.query(
      `INSERT INTO inventory_locations (id, tenant_id, name, scope_type, scope_id, owner_user_account_id)
       VALUES ($1, $2, 'Loc A', 'business', $3, $4), ($5, $2, 'Loc B', 'business', $6, $4) ON CONFLICT DO NOTHING`,
      [invLocA, tenant, businessA, user, invLocB, businessB],
    );
    const permInit = await admin.query(`SELECT id FROM permissions WHERE code = 'shared.initiate_business_activation'`);
    const permInv = await admin.query(`SELECT id FROM permissions WHERE code = 'inventory.read'`);
    const permInitId = permInit.rows[0]?.id;
    const permInvId = permInv.rows[0]?.id;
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
    if (permInvId) {
      await admin.query(
        `INSERT INTO inventory_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, $3, 'business', $4, 'active', $2)
         ON CONFLICT DO NOTHING`,
        [tenant, user, permInvId, businessA],
      );
      await admin.query(
        `INSERT INTO inventory_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
         VALUES ($1, $2, $3, 'business', $4, 'active', $2), ($1, $2, $3, 'branch', $5, 'active', $2)
         ON CONFLICT DO NOTHING`,
        [tenant, user, permInvId, businessB, branchB],
      );
    }
    await admin.query("SET session_replication_role = origin");
    await admin.query("COMMIT");
  }

  it("Scenario A/C — lists both businesses; branch grant resolves to Business B", async () => {
    const contexts = await request(app.getHttpServer())
      .get("/api/v1/auth/operating-contexts")
      .set("authorization", auth())
      .expect(200);
    const rows = contexts.body as Array<{ businessId: string }>;
    expect(rows.some((r) => r.businessId === businessA)).toBe(true);
    expect(rows.some((r) => r.businessId === businessB)).toBe(true);
  });

  it("Scenario A — operating business header blocks cross-business scope", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/operational/inventory/stock-levels")
      .query({ scopeType: "business", scopeId: businessB })
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(403);
  });

  it("Scenario B — cross-tenant isolation", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set("authorization", auth())
      .set("x-tenant-id", tenantB)
      .set("x-operating-business-id", businessA)
      .expect(403);
  });

  it("Scenario D — activation create and owner confirm", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/business-activations")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .send({ arrangement: "model_a" })
      .expect(201);
    const id = created.body.id as string;
    await request(app.getHttpServer())
      .post(`/api/v1/business-activations/${id}/confirm-owner`)
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .expect(200);
  });

  it("Scenario E — group reporting denied without authority", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/operational/reporting/group-operational-summary")
      .query({ periodStart: "2026-01-01", periodEnd: "2026-01-31" })
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .expect(403);
  });

  it("Scenario F — branch grant allows operating Business B via descendant scope", async () => {
    const stock = await request(app.getHttpServer())
      .get("/api/v1/operational/inventory/stock-levels")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessB)
      .expect(200);
    const rows = stock.body as Array<{ item_id?: string }>;
    expect(rows.some((r) => r.item_id === itemB)).toBe(true);
    expect(rows.every((r) => r.item_id !== itemA)).toBe(true);
  });

  it("Scenario G — sibling business scope denied under operating Business A", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/operational/inventory/stock-levels")
      .query({ scopeType: "branch", scopeId: branchB })
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(403);
  });

  it("Scenario H — forged operating-business header rejected", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", forgedBusiness)
      .expect(403);
  });

  it("Scenario I — revoked membership cannot open tenant session", async () => {
    const revokedAuth = () => `Bearer ${token(subjectRevoked)}`;
    await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set("authorization", revokedAuth())
      .set("x-tenant-id", tenant)
      .expect(403);
  });

  it("Scenario J — activation audit attribution after owner confirm", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/business-activations")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .send({ arrangement: "model_b" })
      .expect(201);
    const id = created.body.id as string;
    await request(app.getHttpServer())
      .post(`/api/v1/business-activations/${id}/confirm-owner`)
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .expect(200);
    const audit = await admin.query<{ tenant_id: string; actor_user_account_id: string; payload: unknown }>(
      `SELECT tenant_id::text, actor_user_account_id::text, payload
         FROM audit_events
        WHERE object_id = $1::uuid AND action = 'business_activation_owner_confirmed'`,
      [id],
    );
    expect(audit.rows[0]?.tenant_id).toBe(tenant);
    expect(audit.rows[0]?.actor_user_account_id).toBe(user);
    expect(audit.rows[0]?.payload).toMatchObject({ arrangement: "model_b" });
  });

  it("Scenario K — group reporting allowed with view_group_reporting grant", async () => {
    const permGroup = await admin.query(`SELECT id FROM permissions WHERE code = 'shared.view_group_reporting'`);
    const permGroupId = permGroup.rows[0]?.id;
    expect(permGroupId).toBeTruthy();
    await admin.query("BEGIN");
    await admin.query("SET session_replication_role = replica");
    await admin.query(
      `INSERT INTO access_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id, provisioned_by)
       VALUES ($1, $2, $3, 'tenant', NULL, 'active', $2, 'provisioning')`,
      [tenant, user, permGroupId],
    );
    await admin.query("SET session_replication_role = origin");
    await admin.query("COMMIT");
    await request(app.getHttpServer())
      .get("/api/v1/operational/reporting/group-operational-summary")
      .query({ periodStart: "2026-01-01", periodEnd: "2026-01-31" })
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .expect(200);
  });

  it("Scenario L — operating business switch changes list filtering", async () => {
    const asA = await request(app.getHttpServer())
      .get("/api/v1/operational/inventory/item-insights")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(200);
    const rowsA = asA.body as Array<{ item_id: string }>;
    expect(rowsA.some((r) => r.item_id === itemA)).toBe(true);
    expect(rowsA.some((r) => r.item_id === itemB)).toBe(false);
    const asB = await request(app.getHttpServer())
      .get("/api/v1/operational/inventory/item-insights")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessB)
      .expect(200);
    const rowsB = asB.body as Array<{ item_id: string }>;
    expect(rowsB.some((r) => r.item_id === itemB)).toBe(true);
  });

  it("Scenario M — Model B provision creates independent tenant membership", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/business-activations")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .send({ arrangement: "model_b" })
      .expect(201);
    const id = created.body.id as string;
    await request(app.getHttpServer())
      .post(`/api/v1/business-activations/${id}/confirm-owner`)
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .expect(200);
    const provisioned = await request(app.getHttpServer())
      .post(`/api/v1/business-activations/${id}/provision-independent`)
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .send({ legalName: "Provisioned Independent Co" })
      .expect(200);
    const newTenant = provisioned.body.provisionedTenantId as string;
    expect(newTenant).toBeTruthy();
    expect(newTenant).not.toBe(tenant);
    const membership = await admin.query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM tenant_memberships
        WHERE tenant_id = $1 AND user_account_id = $2 AND status = 'active'`,
      [newTenant, user],
    );
    expect(membership.rows[0]?.n).toBe("1");
  });
});