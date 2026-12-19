import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { createServer } from "../src/main";

const databaseEnabled = Boolean(process.env.DATABASE_URL_APP);
const dbDescribe = databaseEnabled ? describe : describe.skip;

const tenantA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const userB = "33333333-3333-4333-8333-333333333333";
const subjectA = "44444444-4444-4444-8444-444444444444";
const subjectB = "55555555-5555-4555-8555-555555555555";
const business = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const secret = process.env.SUPABASE_JWT_SECRET ?? "core-api-http-pg-secret";
const issuer = process.env.SUPABASE_JWT_ISSUER ?? "https://project-ref.supabase.co/auth/v1";
const audience = process.env.SUPABASE_JWT_AUDIENCE ?? "authenticated";

function token(subject: string, claims: Record<string, unknown> = {}): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub: subject, iss: issuer, aud: audience, exp: 4_000_000_000, ...claims }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

const a = () => `Bearer ${token(subjectA)}`;
const b = () => `Bearer ${token(subjectB)}`;

dbDescribe("Management workspace tranche 2 (disposable PostgreSQL)", () => {
  let app: INestApplication;
  const oldEnv = { ...process.env };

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

  it("returns tenant display timezone on auth session when 0051 applied", async () => {
    const session = await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .expect(200);
    expect(session.body.displayTimeZone).toBe("Africa/Lagos");
    expect(session.body.displayTimeZoneLabel).toBe("Nigeria");
  });

  it("rejects duplicate department names at the same scope with 409", async () => {
    const dept = await request(app.getHttpServer())
      .post("/api/v1/workforce/departments")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ name: "Kitchen", scopeType: "business", scopeId: business })
      .expect(201);
    const dup = await request(app.getHttpServer())
      .post("/api/v1/workforce/departments")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ name: "kitchen", scopeType: "business", scopeId: business })
      .expect(409);
    expect(dup.body.code).toBe("workforce_duplicate_name");
    expect(dept.body.id).toEqual(expect.any(String));
  });

  it("supports PATCH teams, positions, employments, assignments and audit scope payload", async () => {
    const dept = await request(app.getHttpServer())
      .post("/api/v1/workforce/departments")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ name: "Floor", scopeType: "business", scopeId: business })
      .expect(201);

    const team = await request(app.getHttpServer())
      .post("/api/v1/workforce/teams")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({
        name: "Service",
        departmentId: dept.body.id,
        scopeType: "business",
        scopeId: business,
      })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/workforce/teams/${team.body.id}`)
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ name: "Front of house" })
      .expect(200);

    await request(app.getHttpServer())
      .post("/api/v1/workforce/teams")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({
        name: "front of house",
        departmentId: dept.body.id,
        scopeType: "business",
        scopeId: business,
      })
      .expect(409);

    const position = await request(app.getHttpServer())
      .post("/api/v1/workforce/positions")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({
        name: "Server",
        responsibility: "Front of house service",
        scopeType: "business",
        scopeId: business,
      })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/workforce/positions/${position.body.id}`)
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ name: "Head server" })
      .expect(200);

    const member = await request(app.getHttpServer())
      .post("/api/v1/workforce/members")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ legalName: "Pat", status: "active", scopeType: "business", scopeId: business })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/workforce/members/${member.body.id}`)
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ legalName: "Pat Lee" })
      .expect(200);

    const employment = await request(app.getHttpServer())
      .post("/api/v1/workforce/employments")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({
        workforceMemberId: member.body.id,
        status: "active",
        scopeType: "business",
        scopeId: business,
      })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/workforce/employments/${employment.body.id}`)
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ status: "active" })
      .expect(200);

    const assignment = await request(app.getHttpServer())
      .post("/api/v1/workforce/assignments")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({
        employmentId: employment.body.id,
        scopeType: "business",
        scopeId: business,
        departmentId: dept.body.id,
        status: "active",
      })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/workforce/assignments/${assignment.body.id}`)
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ status: "active" })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/workforce/teams/${team.body.id}`)
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ status: "archived" })
      .expect(200);

    const audit = await request(app.getHttpServer())
      .get("/api/v1/audit/events")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .expect(200);

    const teamUpdated = audit.body.find(
      (row: { action: string; payload?: { scopeType?: string; scopeId?: string } }) =>
        row.action === "workforce.team.updated",
    );
    expect(teamUpdated?.payload?.scopeType).toBe("business");
    expect(teamUpdated?.payload?.scopeId).toBe(business);
  });

  it("denies workforce PATCH without grants (fail closed)", async () => {
    const dept = await request(app.getHttpServer())
      .post("/api/v1/workforce/departments")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ name: "Protected dept", scopeType: "business", scopeId: business })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/workforce/departments/${dept.body.id}`)
      .set("authorization", b())
      .set("x-tenant-id", tenantA)
      .send({ name: "Hijack" })
      .expect(403);
  });
});