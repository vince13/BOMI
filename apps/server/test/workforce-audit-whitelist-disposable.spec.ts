import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import pg from "pg";
import { createServer } from "../src/main";

const { Client } = pg;
const databaseEnabled = Boolean(process.env.DATABASE_URL_APP);
const dbDescribe = databaseEnabled ? describe : describe.skip;

const tenantA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const userB = "33333333-3333-4333-8333-333333333333";
const subjectA = "44444444-4444-4444-8444-444444444444";
const subjectB = "55555555-5555-4555-8555-555555555555";
const business = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const accessManageGrantsId = "11111111-1111-4111-8111-111111111121";
const secret = process.env.SUPABASE_JWT_SECRET ?? "core-api-http-pg-secret";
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

const a = () => `Bearer ${token(subjectA)}`;

dbDescribe("Workforce audit whitelist and access-grant audit paths (disposable PostgreSQL)", () => {
  let app: INestApplication;
  const adminUrl = process.env.DATABASE_ADMIN_URL;

  beforeAll(async () => {
    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app.close().catch(() => undefined);
  });

  it("persists whitelisted workforce audit rows on PATCH", async () => {
    const dept = await request(app.getHttpServer())
      .post("/api/v1/workforce/departments")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ name: "AuditVerifyDept", scopeType: "business", scopeId: business })
      .expect(201);

    const deptId = dept.body.id as string;
    await request(app.getHttpServer())
      .patch(`/api/v1/workforce/departments/${deptId}`)
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ name: "AuditVerifyDeptRenamed" })
      .expect(200);

    const admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    const row = await admin.query<{
      action: string;
      object_type: string;
      object_id: string;
      tenant_id: string;
    }>(
      `SELECT action, object_type, object_id::text, tenant_id::text
         FROM audit_events
        WHERE object_id = $1::uuid AND action = 'workforce.department.updated'
        ORDER BY occurred_at DESC
        LIMIT 1`,
      [deptId],
    );
    await admin.end();
    expect(row.rows[0]).toMatchObject({
      action: "workforce.department.updated",
      object_type: "department",
      object_id: deptId,
      tenant_id: tenantA,
    });
  });

  it("records admin grant promotion via organisation trigger audit, not workforce function", async () => {
    const grant = await request(app.getHttpServer())
      .post("/api/v1/organisation/access-grants")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({
        actorUserAccountId: userB,
        permissionId: accessManageGrantsId,
        scopeType: "tenant",
        scopeId: null,
      })
      .expect(201);

    const grantId = grant.body.id as string;
    const admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    const row = await admin.query<{ action: string; object_type: string }>(
      `SELECT action, object_type
         FROM audit_events
        WHERE object_id = $1::uuid
        ORDER BY occurred_at DESC
        LIMIT 1`,
      [grantId],
    );
    await admin.end();
    expect(row.rows[0]).toEqual({
      action: "insert",
      object_type: "access_permission_grants",
    });
  });

  it("rejects forged workforce audit events at the database layer", async () => {
    const admin = new Client({ connectionString: adminUrl });
    await admin.connect();
    const dept = await admin.query<{ id: string }>(
      `SELECT id::text FROM departments WHERE tenant_id = $1::uuid LIMIT 1`,
      [tenantA],
    );
    const deptId = dept.rows[0]?.id;
    expect(deptId).toBeTruthy();
    await admin.query("BEGIN");
    try {
      await admin.query("SET LOCAL ROLE bomi_app");
      await admin.query("SELECT set_config('bomi.user_account_id', $1, true)", [
        "11111111-1111-4111-8111-111111111111",
      ]);
      await admin.query("SELECT set_config('bomi.tenant_id', $1, true)", [tenantA]);
      await expect(
        admin.query(`SELECT bomi.record_workforce_audit($1, $2, $3::uuid, '{}'::jsonb)`, [
          "workforce.evil.fabricated",
          "department",
          deptId,
        ]),
      ).rejects.toMatchObject({ code: "42501" });
      await admin.query("ROLLBACK");
    } catch (e) {
      await admin.query("ROLLBACK");
      throw e;
    }
    await admin.end();
  });
});