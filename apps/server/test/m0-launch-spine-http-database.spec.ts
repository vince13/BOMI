import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { createServer } from "../src/main";

const databaseEnabled = Boolean(process.env.DATABASE_URL_APP);
const dbDescribe = databaseEnabled ? describe : describe.skip;

const tenantId = "a0aaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const submitterUserId = "a0bbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const submitterSubject = "a0cccccc-cccc-4ccc-8ccc-cccccccccccc";
const operatorSubject = "a0eeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const staffUserId = "a0f00001-0000-4000-8000-000000000001";

const secret = process.env.SUPABASE_JWT_SECRET ?? "m0-launch-spine-jwt-secret";
const issuer = process.env.SUPABASE_JWT_ISSUER ?? "https://m0.local/auth/v1";
const audience = process.env.SUPABASE_JWT_AUDIENCE ?? "authenticated";

function token(subject: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub: subject, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

const submitterAuth = () => `Bearer ${token(submitterSubject)}`;
const operatorAuth = () => `Bearer ${token(operatorSubject)}`;

function withTenant(auth: string) {
  return { Authorization: auth, "x-tenant-id": tenantId };
}

dbDescribe("M0 launch spine (IMPL-018)", () => {
  let app: INestApplication;
  const oldEnv = { ...process.env };

  jest.setTimeout(60_000);

  beforeAll(async () => {
    process.env.SUPABASE_JWT_SECRET = secret;
    process.env.SUPABASE_JWT_ISSUER = issuer;
    process.env.SUPABASE_JWT_AUDIENCE = audience;
    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app.close().catch(() => undefined);
    process.env = oldEnv;
  });

  it("runs new tenant → onboard → activate → staff + grants → core ops without SQL scripts", async () => {
    const draft = {
      business: { legalName: "M0 Pilot Bakery Ltd", operatingName: "M0 Bakery" },
      proposedLocation: { name: "High Street" },
      activation: { bootstrapAdminUserAccountId: submitterUserId },
    };

    const created = await request(app.getHttpServer())
      .post("/api/v1/onboarding")
      .set(withTenant(submitterAuth()))
      .send({ scopeType: "tenant", draftContent: draft })
      .expect(201);
    const sessionId = String(created.body.id);
    const revisionAfterCreate = Number(created.body.revision);

    const submitted = await request(app.getHttpServer())
      .post(`/api/v1/onboarding/${sessionId}/submit`)
      .set(withTenant(submitterAuth()))
      .send({ expectedRevision: revisionAfterCreate })
      .expect(201);
    const revisionId = String(submitted.body.revisionId);

    await request(app.getHttpServer())
      .post(`/api/v1/onboarding/${sessionId}/approve`)
      .set(withTenant(operatorAuth()))
      .send({ revisionId })
      .expect(201);

    const sessionAfterApprove = await request(app.getHttpServer())
      .get(`/api/v1/onboarding/${sessionId}`)
      .set(withTenant(operatorAuth()))
      .expect(200);
    const revisionForActivate = Number(sessionAfterApprove.body.revision);

    const activated = await request(app.getHttpServer())
      .post(`/api/v1/onboarding/${sessionId}/activate`)
      .set(withTenant(operatorAuth()))
      .send({ expectedRevision: revisionForActivate })
      .expect(200);
    const businessId = String(activated.body.businessId);
    expect(businessId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );

    const businesses = await request(app.getHttpServer())
      .get("/api/v1/organisation/businesses")
      .set(withTenant(submitterAuth()))
      .expect(200);
    expect(businesses.body.some((row: { id: string }) => row.id === businessId)).toBe(true);

    const member = await request(app.getHttpServer())
      .post("/api/v1/workforce/members")
      .set(withTenant(submitterAuth()))
      .send({
        legalName: "M0 Kitchen Staff",
        userAccountId: staffUserId,
        status: "active",
        scopeType: "business",
        scopeId: businessId,
      })
      .expect(201);
    const workforceMemberId = String(member.body.id);

    await request(app.getHttpServer())
      .post("/api/v1/workforce/employments")
      .set(withTenant(submitterAuth()))
      .send({
        workforceMemberId,
        status: "active",
        scopeType: "business",
        scopeId: businessId,
      })
      .expect(201);

    const templateApply = await request(app.getHttpServer())
      .post("/api/v1/organisation/role-templates/business_fb_kitchen_operator/apply")
      .set(withTenant(submitterAuth()))
      .send({
        actorUserAccountId: staffUserId,
        scopeType: "business",
        scopeId: businessId,
      })
      .expect(200);
    expect(templateApply.body.inserted).toBeGreaterThan(0);

    const preview = await request(app.getHttpServer())
      .get("/api/v1/organisation/directory/effective-permissions")
      .query({ actorUserAccountId: staffUserId, scopeType: "business", scopeId: businessId })
      .set(withTenant(submitterAuth()))
      .expect(200);
    expect(
      preview.body.some((row: { code: string }) => row.code === "food_and_beverage.read"),
    ).toBe(true);

    await request(app.getHttpServer())
      .post("/api/v1/workforce/departments")
      .set(withTenant(submitterAuth()))
      .send({
        name: "Kitchen",
        scopeType: "business",
        scopeId: businessId,
      })
      .expect(201);

    const grants = await request(app.getHttpServer())
      .get("/api/v1/organisation/access-grants")
      .set(withTenant(submitterAuth()))
      .expect(200);
    expect(Array.isArray(grants.body)).toBe(true);
    expect(grants.body.length).toBeGreaterThan(0);
  });
});