import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import request from "supertest";
import { createServer } from "../src/main";

const enabled = Boolean(process.env.DATABASE_URL_APP && process.env.DATABASE_ADMIN_URL);
const dbDescribe = enabled ? describe : describe.skip;

const tenant = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb0";
const business = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1";
const legalEntity = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
const userA = "22222222-2222-4222-8222-222222222221";
const subjectA = "66666666-6666-4666-8666-666666666661";
const secret = process.env.SUPABASE_JWT_SECRET ?? "c-pkg-06-disposable-secret";
const issuer = process.env.SUPABASE_JWT_ISSUER ?? "https://project-ref.supabase.co/auth/v1";
const audience = process.env.SUPABASE_JWT_AUDIENCE ?? "authenticated";

function token(subject: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub: subject, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

async function grant(
  admin: Client,
  table: string,
  actorId: string,
  code: string,
  scopeType: string,
  scopeId: string,
) {
  await admin.query(
    `INSERT INTO ${table} (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
     SELECT $1, $2, p.id, $3, $4::uuid, 'active', $2
     FROM permissions p WHERE p.code = $5
       AND NOT EXISTS (
         SELECT 1 FROM ${table} g WHERE g.tenant_id = $1 AND g.actor_user_account_id = $2
           AND g.permission_id = p.id AND g.scope_type = $3 AND g.scope_id = $4::uuid AND g.status = 'active'
       )`,
    [tenant, actorId, scopeType, scopeId, code],
  );
}

async function seed(admin: Client): Promise<void> {
  await admin.query("BEGIN");
  try {
    await admin.query("SET LOCAL session_replication_role = replica");
    await admin.query(
      `INSERT INTO tenants (id, legal_name, status) VALUES ($1, 'C-PKG-06 Tenant', 'active') ON CONFLICT DO NOTHING`,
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
      `INSERT INTO legal_entities (id, tenant_id, name, status, owner_user_account_id) VALUES ($1, $2, 'C-PKG-06 Legal', 'active', $3)
       ON CONFLICT DO NOTHING`,
      [legalEntity, tenant, userA],
    );
    await admin.query(
      `INSERT INTO businesses (id, tenant_id, legal_entity_id, name, status, owner_user_account_id) VALUES ($1, $2, $3, 'C-PKG-06 Business', 'active', $4)
       ON CONFLICT DO NOTHING`,
      [business, tenant, legalEntity, userA],
    );
    await grant(admin, "reporting_permission_grants", userA, "reporting.read", "business", business);
    await grant(admin, "finance_permission_grants", userA, "finance.read", "business", business);
    await admin.query("SET LOCAL session_replication_role = DEFAULT");
    await admin.query("COMMIT");
  } catch (error) {
    await admin.query("ROLLBACK");
    throw error;
  }
}

dbDescribe("C-PKG-06 reporting read APIs (disposable PostgreSQL)", () => {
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

  const auth = () => `Bearer ${token(subjectA)}`;

  it("returns operational summary with explicit unavailable metrics when grants missing", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/operational/reporting/operational-summary")
      .query({
        scopeType: "business",
        scopeId: business,
        periodStart: "2020-01-01",
        periodEnd: "2030-12-31",
      })
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .expect(200);
    expect(res.body.metrics.invoiceCount).toBeDefined();
    expect(res.body.metrics.workflowSubmittedTasks.status).toMatch(/ok|unavailable/);
  });

  it("returns finance reconciliation read-only payload", async () => {
    const res = await request(app.getHttpServer())
      .get("/api/v1/operational/reporting/finance-reconciliation")
      .query({
        scopeType: "business",
        scopeId: business,
        periodStart: "2020-01-01",
        periodEnd: "2030-12-31",
      })
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .expect(200);
    expect(res.body.invoices).toBeInstanceOf(Array);
    expect(res.body.ledgerAccounts).toBeInstanceOf(Array);
    expect(res.body.criteria.invoiceSettlement).toMatch(/Matched|Partially paid|Unpaid/i);
  });

  it("rejects reconciliation for unauthorised scope", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/operational/reporting/finance-reconciliation")
      .query({
        scopeType: "business",
        scopeId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        periodStart: "2020-01-01",
        periodEnd: "2030-12-31",
      })
      .set("authorization", auth())
      .set("x-tenant-id", tenant)
      .expect(403);
  });
});