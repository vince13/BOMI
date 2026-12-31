/**
 * Industry module permission grant revocation (disposable DB).
 */
import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import request from "supertest";
import { createServer } from "../src/main";

const enabled = Boolean(process.env.DATABASE_URL_APP && process.env.DATABASE_ADMIN_URL);
const describeDb = enabled ? describe : describe.skip;

const tenant = "d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d101";
const business = "d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1b1";
const legal = "d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1aa";
const adminUser = "d0d0d0d0-d0d0-4d0d-8d0d-d0d0d0d0d001";
const subjectUser = "d2d2d2d2-d2d2-4d2d-8d2d-d2d2d2d2d202";
const adminSub = "e0e0e0e0-e0e0-4e0e-8e0e-e0e0e0e0e001";
const otherTenant = "e1e1e1e1-e1e1-4e1e-8e1e-e1e1e1e1e102";
const secret = process.env.SUPABASE_JWT_SECRET ?? "industry-grant-revoke-secret";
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

describeDb("Industry permission grant revocation", () => {
  let app: INestApplication;
  let admin: Client;
  let grantId = "";
  let permReadId = "";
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

  async function seed() {
    await admin.query("BEGIN");
    await admin.query("SET session_replication_role = replica");
    await admin.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'Revoke Test', 'active'), ($2, 'Other', 'active') ON CONFLICT DO NOTHING`,
      [tenant, otherTenant],
    );
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1, $2, 'active'), ($3, $4, 'active') ON CONFLICT DO NOTHING`,
      [adminUser, adminSub, subjectUser, "f2f2f2f2-f2f2-4f2f-8f2f-f2f2f2f2f002"],
    );
    await admin.query(
      `INSERT INTO tenant_memberships (id, tenant_id, user_account_id, status) VALUES
        (gen_random_uuid(), $1, $2, 'active'),
        (gen_random_uuid(), $1, $3, 'active') ON CONFLICT DO NOTHING`,
      [tenant, adminUser, subjectUser],
    );
    await admin.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES ($1, $2, 'LE', 'active', $3) ON CONFLICT DO NOTHING`,
      [legal, tenant, adminUser],
    );
    await admin.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES ($1, $2, $3, 'Biz', 'active', $4) ON CONFLICT DO NOTHING`,
      [business, tenant, legal, adminUser],
    );
    await admin.query(
      `INSERT INTO industry_module_activations (tenant_id, module_code, scope_type, scope_id, status, owner_user_account_id)
       SELECT $1, 'food_and_beverage', 'business', $2, 'active', $3
        WHERE NOT EXISTS (
          SELECT 1 FROM industry_module_activations WHERE tenant_id = $1 AND module_code = 'food_and_beverage'
            AND scope_type = 'business' AND scope_id = $2 AND status = 'active'
        )`,
      [tenant, business, adminUser],
    );
    const perm = await admin.query<{ id: string }>(
      `SELECT id FROM permissions WHERE code = 'food_and_beverage.read' LIMIT 1`,
    );
    permReadId = perm.rows[0]?.id ?? "";
    const ins = await admin.query<{ id: string }>(
      `INSERT INTO fb_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $5) RETURNING id`,
      [tenant, subjectUser, permReadId, business, adminUser],
    );
    grantId = ins.rows[0]?.id ?? "";
    const managePerm = await admin.query<{ id: string }>(
      `SELECT id FROM permissions WHERE code = 'access.manage_grants' LIMIT 1`,
    );
    const managePermId = managePerm.rows[0]?.id;
    if (!managePermId) throw new Error("access.manage_grants missing from catalogue");
    await admin.query(
      `INSERT INTO access_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'tenant', NULL, 'active', $2)
       ON CONFLICT DO NOTHING`,
      [tenant, adminUser, managePermId],
    );
    await admin.query(
      `INSERT INTO access_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       VALUES ($1, $2, $3, 'business', $4, 'active', $2)
       ON CONFLICT DO NOTHING`,
      [tenant, adminUser, managePermId, business],
    );
    await admin.query("COMMIT");
  }

  const headers = () => ({
    authorization: `Bearer ${token(adminSub)}`,
    "x-tenant-id": tenant,
    "x-operating-business-id": business,
  });

  it("authorizes tenant grant admin to revoke active industry grant", async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/module-permission-grants/${grantId}`)
      .set(headers())
      .send({ status: "revoked" })
      .expect(200);
    expect(res.body.status).toBe("revoked");
    expect(res.body.alreadyRevoked).toBe(false);
    const row = await admin.query(`SELECT status FROM fb_permission_grants WHERE id = $1::uuid`, [
      grantId,
    ]);
    expect(row.rows[0]?.status).toBe("revoked");
  });

  it("is idempotent when grant already revoked", async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/organisation/module-permission-grants/${grantId}`)
      .set(headers())
      .send({ status: "revoked" })
      .expect(200);
    expect(res.body.alreadyRevoked).toBe(true);
  });

  it("returns 404 for missing grant", async () => {
    await request(app.getHttpServer())
      .patch(`/api/v1/organisation/module-permission-grants/00000000-0000-4000-8000-000000000099`)
      .set(headers())
      .send({ status: "revoked" })
      .expect(404);
  });

  it("revoked grant no longer appears in effective permissions", async () => {
    const res = await request(app.getHttpServer())
      .get(
        `/api/v1/organisation/directory/effective-permissions?actorUserAccountId=${subjectUser}&scopeType=business&scopeId=${business}`,
      )
      .set(headers())
      .expect(200);
    const codes = (res.body as Array<{ code: string }>).map((r) => r.code);
    expect(codes).not.toContain("food_and_beverage.read");
  });

  it("lists module permission grants including revoked rows", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/organisation/module-permission-grants")
      .set(headers())
      .expect(200);
    const row = (res.body as Array<{ id: string; status: string }>).find((r) => r.id === grantId);
    expect(row?.status).toBe("revoked");
  });
});