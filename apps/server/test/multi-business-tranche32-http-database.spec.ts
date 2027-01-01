/**
 * Tranche 3.2 — Finance, evidence, reporting drill-down, hospitality list, finance mutations.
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
const user = "c0c0c0c0-c0c0-4c0c-8c0c-c0c0c0c0c001";
const userAOnly = "d8d8d8d8-d8d8-4d8d-8d8d-d8d8d8d8d801";
const subject = "d0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d001";
const subjectAOnly = "e8e8e8e8-e8e8-4e8e-8e8e-e8e8e8e8e801";
const invoiceA = "f1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1";
const invoiceB = "f2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2b2b2";
const evidenceA = "e1e1e1e1-e1e1-4e1e-8e1e-e1e1e1e1e1a1";
const evidenceB = "e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2b2";
const hospRoomA = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a101";
const hospRoomB = "a2a2a2a2-a2a2-4a2a-8a2a-a2a2a2a2a202";
const constructProjA = "b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b101";
const constructProjB = "b2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2b202";
const secret = process.env.SUPABASE_JWT_SECRET ?? "multi-business-tranche3-secret";
const issuer = process.env.SUPABASE_JWT_ISSUER ?? "https://project-ref.supabase.co/auth/v1";
const audience = process.env.SUPABASE_JWT_AUDIENCE ?? "authenticated";

function token(sub: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

const auth = () => `Bearer ${token(subject)}`;
const authAOnly = () => `Bearer ${token(subjectAOnly)}`;

describeDb("Multi-business Tranche 3.2 (Finance, evidence, reporting)", () => {
  let app: INestApplication;
  let admin: Client;
  const oldEnv = { ...process.env };

  jest.setTimeout(120_000);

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

  async function grantModule(
    actorId: string,
    table: string,
    code: string,
    businessId: string,
  ): Promise<void> {
    const perm = await admin.query(`SELECT id FROM permissions WHERE code = $1`, [code]);
    const permId = perm.rows[0]?.id;
    if (!permId) return;
    await admin.query(
      `INSERT INTO ${table} (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2) ON CONFLICT DO NOTHING`,
      [tenant, actorId, permId, businessId],
    );
  }

  async function seed() {
    await admin.query("BEGIN");
    await admin.query("SET session_replication_role = replica");
    await admin.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'Group Co', 'active'), ($2, 'Independent Co', 'active') ON CONFLICT DO NOTHING`,
      [tenant, tenantB],
    );
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1, $2, 'active'), ($3, $4, 'active') ON CONFLICT DO NOTHING`,
      [user, subject, userAOnly, subjectAOnly],
    );
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1, $2, 'active'), ($1, $3, 'active') ON CONFLICT DO NOTHING`,
      [tenant, user, userAOnly],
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
    await admin.query(
      `INSERT INTO finance_invoices (id, tenant_id, amount, currency_code, description, scope_type, scope_id, owner_user_account_id)
       VALUES ($1, $2, 100, 'GBP', 'Invoice A', 'business', $3, $4),
              ($5, $2, 200, 'GBP', 'Invoice B', 'business', $6, $4) ON CONFLICT DO NOTHING`,
      [invoiceA, tenant, businessA, user, invoiceB, businessB],
    );
    await admin.query(
      `INSERT INTO evidence_objects (id, tenant_id, storage_provider, bucket, object_key, scope_type, scope_id, created_by)
       VALUES ($1, $2, 'r2', 'b', 'a/key', 'business', $3, $4),
              ($5, $2, 'r2', 'b', 'b/key', 'business', $6, $4) ON CONFLICT DO NOTHING`,
      [evidenceA, tenant, businessA, user, evidenceB, businessB],
    );
    await admin.query(
      `INSERT INTO industry_module_activations (tenant_id, module_code, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, 'hospitality', 'business', $2, 'active', $3),
              ($1, 'construction', 'business', $2, 'active', $3) ON CONFLICT DO NOTHING`,
      [tenant, businessA, user],
    );
    const catA = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1";
    const catB = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c2";
    await admin.query(
      `INSERT INTO hospitality_room_categories (id, tenant_id, name, scope_type, scope_id, owner_user_account_id)
       VALUES ($1, $2, 'Cat A', 'business', $3, $4), ($5, $2, 'Cat B', 'business', $6, $4) ON CONFLICT DO NOTHING`,
      [catA, tenant, businessA, user, catB, businessB],
    );
    await admin.query(
      `INSERT INTO hospitality_rooms (id, tenant_id, category_id, room_number, occupancy, scope_type, scope_id, owner_user_account_id)
       VALUES ($1, $2, $7, '101', 2, 'business', $3, $4),
              ($5, $2, $8, '201', 2, 'business', $6, $4) ON CONFLICT DO NOTHING`,
      [hospRoomA, tenant, businessA, user, hospRoomB, businessB, catA, catB],
    );
    await admin.query(
      `INSERT INTO construction_projects (id, tenant_id, project_code, name, client_label, project_type, scope_type, scope_id, owner_user_account_id)
       VALUES ($1, $2, 'PRJ-A', 'Project A', 'Client', 'build', 'business', $3, $4),
              ($5, $2, 'PRJ-B', 'Project B', 'Client', 'build', 'business', $6, $4) ON CONFLICT DO NOTHING`,
      [constructProjA, tenant, businessA, user, constructProjB, businessB],
    );
    for (const [actor, biz] of [
      [user, businessA],
      [user, businessB],
      [userAOnly, businessA],
    ] as const) {
      await grantModule(actor, "finance_permission_grants", "finance.read", biz);
      await grantModule(actor, "finance_permission_grants", "finance.record_payment", biz);
      await grantModule(actor, "evidence_permission_grants", "evidence.read", biz);
      await grantModule(actor, "hospitality_permission_grants", "hospitality.read", biz);
      await grantModule(actor, "construction_permission_grants", "construction.read", biz);
      await grantModule(actor, "reporting_permission_grants", "reporting.read", biz);
    }
    const groupPerm = await admin.query(`SELECT id FROM permissions WHERE code = 'shared.view_group_reporting'`);
    const groupId = groupPerm.rows[0]?.id;
    if (groupId) {
      await admin.query(
        `INSERT INTO access_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id, provisioned_by)
         VALUES ($1, $2, $3, 'tenant', NULL, 'active', $2, 'provisioning') ON CONFLICT DO NOTHING`,
        [tenant, userAOnly, groupId],
      );
    }
  await admin.query("SET session_replication_role = origin");
    await admin.query("COMMIT");
  }

  it("Finance lists — operating business A excludes business B invoices", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/operational/finance/invoices")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(200);
    const ids = (res.body as Array<{ id: string }>).map((r) => r.id);
    expect(ids).toContain(invoiceA);
    expect(ids).not.toContain(invoiceB);
  });

  it("Finance mutation — forged business B scope denied under operating A", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/business-control/finance/payments")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .send({
        amount: "10.00",
        currencyCode: "GBP",
        description: "test",
        scopeType: "business",
        scopeId: businessB,
      })
      .expect(403);
  });

  it("Finance mutation — same-business payment allowed", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/business-control/finance/payments")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .send({
        amount: "5.00",
        currencyCode: "GBP",
        description: "scoped payment",
        scopeType: "business",
        scopeId: businessA,
      })
      .expect(201);
  });

  it("Evidence list/detail — operating filter and cross-business deny", async () => {
    const list = await request(app.getHttpServer())
      .get("/api/v1/evidence/objects")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(200);
    const ids = (list.body as Array<{ id: string }>).map((r) => r.id);
    expect(ids).toContain(evidenceA);
    expect(ids).not.toContain(evidenceB);
    await request(app.getHttpServer())
      .get(`/api/v1/evidence/objects/${evidenceB}`)
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(403);
  });

  it("Construction operational list respects operating business", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/operational/cons/projects")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(200);
    const ids = (res.body as Array<{ id: string }>).map((r) => r.id);
    expect(ids).toContain(constructProjA);
    expect(ids).not.toContain(constructProjB);
  });

  it("Hospitality operational list respects operating business", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/operational/hosp/rooms")
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(200);
    const ids = (res.body as Array<{ id: string }>).map((r) => r.id);
    expect(ids).toContain(hospRoomA);
    expect(ids).not.toContain(hospRoomB);
  });

  it("Group reporting — aggregate includes only finance-readable businesses", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/operational/reporting/group-operational-summary")
      .query({ periodStart: "2026-01-01", periodEnd: "2026-12-31" })
      .set("authorization", authAOnly())
      .set("x-tenant-id", tenant)
      .expect(200);
    const body = res.body as { businessesIncluded: string[] };
    expect(body.businessesIncluded).toContain("Business A");
    expect(body.businessesIncluded).not.toContain("Business B");
  });

  it("Group drill-down — user with finance only on A cannot query business B summary", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/operational/reporting/operational-summary")
      .query({
        scopeType: "business",
        scopeId: businessB,
        periodStart: "2026-01-01",
        periodEnd: "2026-12-31",
      })
      .set("authorization", authAOnly())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(403);
  });

  it("Reporting drill-down — operational summary for business B denied under operating A", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/operational/reporting/operational-summary")
      .query({
        scopeType: "business",
        scopeId: businessB,
        periodStart: "2026-01-01",
        periodEnd: "2026-12-31",
      })
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessA)
      .expect(403);
  });

  it("Reporting drill-down — authorised business B under operating B", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/operational/reporting/operational-summary")
      .query({
        scopeType: "business",
        scopeId: businessB,
        periodStart: "2026-01-01",
        periodEnd: "2026-12-31",
      })
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .set("x-operating-business-id", businessB)
      .expect(200);
  });

  it("Cross-tenant — finance list not visible on foreign tenant header", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/operational/finance/invoices")
      .set("authorization", auth())
      .set("x-tenant-id", tenantB)
      .set("x-operating-business-id", businessA)
      .expect(403);
  });
});