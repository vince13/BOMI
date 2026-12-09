import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import request from "supertest";
import { createServer } from "../src/main";

const enabled = Boolean(process.env.DATABASE_URL_APP && process.env.DATABASE_ADMIN_URL);
const dbDescribe = enabled ? describe : describe.skip;

const tenant = "cccccccc-cccc-4ccc-8ccc-ccccccccccc0";
const business = "cccccccc-cccc-4ccc-8ccc-ccccccccccc1";
const legalEntity = "cccccccc-cccc-4ccc-8ccc-ccccccccccc2";
const userA = "33333333-3333-4333-8333-333333333331";
const subjectA = "77777777-7777-4777-8777-777777777771";
const secret = process.env.SUPABASE_JWT_SECRET ?? "bl-05-disposable-secret";

function token(subject: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({
      sub: subject,
      iss: "https://project-ref.supabase.co/auth/v1",
      aud: "authenticated",
      exp: 4_000_000_000,
    }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

async function seed(admin: Client): Promise<void> {
  await admin.query("BEGIN");
  try {
    await admin.query("SET LOCAL session_replication_role = replica");
    await admin.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'BL-05 Tenant', 'active') ON CONFLICT DO NOTHING`,
      [tenant],
    );
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status) VALUES ($1, $2, 'active') ON CONFLICT DO NOTHING`,
      [userA, subjectA],
    );
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status) VALUES ($1, $2, 'active') ON CONFLICT DO NOTHING`,
      [tenant, userA],
    );
    await admin.query(
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES ($1, $2, 'BL-05 Legal', 'active', $3)
       ON CONFLICT DO NOTHING`,
      [legalEntity, tenant, userA],
    );
    await admin.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES ($1, $2, $3, 'BL-05 Business', 'active', $4)
       ON CONFLICT DO NOTHING`,
      [business, tenant, legalEntity, userA],
    );
    await admin.query(
      `INSERT INTO procurement_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       SELECT $1, $2, p.id, 'business', $3::uuid, 'active', $2
       FROM permissions p WHERE p.code = 'procurement.read'
         AND NOT EXISTS (
           SELECT 1 FROM procurement_permission_grants g WHERE g.tenant_id = $1 AND g.actor_user_account_id = $2
             AND g.permission_id = p.id AND g.scope_type = 'business' AND g.scope_id = $3::uuid AND g.status = 'active'
         )`,
      [tenant, userA, business],
    );
    await admin.query(
      `INSERT INTO procurement_suppliers (id, tenant_id, name, scope_type, scope_id, owner_user_account_id)
       VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', $1, 'Alpha Mills Ltd', 'business', $3, $2),
              ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', $1, 'Beta Traders', 'business', $3, $2)
       ON CONFLICT DO NOTHING`,
      [tenant, userA, business],
    );
    await admin.query("SET LOCAL session_replication_role = DEFAULT");
    await admin.query("COMMIT");
  } catch (error) {
    await admin.query("ROLLBACK");
    throw error;
  }
}

dbDescribe("BL-05 operational list ?q= search", () => {
  let app: INestApplication;
  let admin: Client;

  beforeAll(async () => {
    admin = new Client({ connectionString: process.env.DATABASE_ADMIN_URL });
    await admin.connect();
    await seed(admin);
    process.env.SUPABASE_JWT_SECRET = secret;
    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app?.close().catch(() => undefined);
    await admin?.end().catch(() => undefined);
  });

  it("filters suppliers by q= parameter at scope", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/operational/procurement/suppliers")
      .query({ scopeType: "business", scopeId: business, q: "Alpha" })
      .set("authorization", `Bearer ${token(subjectA)}`)
      .set("x-tenant-id", tenant)
      .expect(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].name).toBe("Alpha Mills Ltd");
  });
});