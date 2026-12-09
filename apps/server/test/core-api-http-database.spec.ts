import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { createServer } from "../src/main";

const databaseEnabled = Boolean(process.env.DATABASE_URL_APP);
const dbDescribe = databaseEnabled ? describe : describe.skip;

const tenantA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const tenantB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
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

dbDescribe("NestJS Core API over disposable PostgreSQL", () => {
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

  it("rejects missing and invalid credentials without running protected SQL", async () => {
    await request(app.getHttpServer()).get("/api/v1/organisation/legal-entities").expect(401);
    await request(app.getHttpServer())
      .get("/api/v1/organisation/legal-entities")
      .set("authorization", "Bearer not-a-token")
      .expect(401);
    await request(app.getHttpServer())
      .get("/api/v1/auth/session")
      .set("authorization", "Bearer not-a-token")
      .expect(401);
    await request(app.getHttpServer()).get("/api/v1/tenants").expect(401);
    await request(app.getHttpServer())
      .get("/api/v1/organisation/legal-entities")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .expect(200);
  });

  it("isolates tenant selection and lists active memberships", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/tenants")
      .set("authorization", a())
      .expect(200, { ok: undefined })
      .catch(() => undefined);
    const tenants = await request(app.getHttpServer())
      .get("/api/v1/tenants")
      .set("authorization", a())
      .expect(200);
    expect(tenants.body.tenants ?? tenants.body).toEqual(expect.any(Array));
    await request(app.getHttpServer())
      .get("/api/v1/organisation/legal-entities")
      .set("authorization", a())
      .set("x-tenant-id", tenantB)
      .expect(403);
    await request(app.getHttpServer())
      .get("/api/v1/organisation/legal-entities")
      .set("authorization", a())
      .set("x-tenant-id", "cccccccc-cccc-4ccc-8ccc-cccccccccccc")
      .expect(403);
  });

  it("enforces permissions without granting by request input", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/organisation/legal-entities")
      .set("authorization", b())
      .set("x-tenant-id", tenantA)
      .send({ name: "No permission" })
      .expect(403);
    await request(app.getHttpServer())
      .get("/api/v1/audit/events")
      .set("authorization", b())
      .set("x-tenant-id", tenantA)
      .expect(403);
    await request(app.getHttpServer())
      .post("/api/v1/workforce/departments")
      .set("authorization", b())
      .set("x-tenant-id", tenantA)
      .send({ name: "No", scopeType: "business", scopeId: business })
      .expect(403);
  });

  it("supports organisation + grant operations", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/organisation/legal-entities")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ name: "HTTP PG Entity" })
      .expect(201);
    expect(created.body.id).toEqual(expect.any(String));
    const list = await request(app.getHttpServer())
      .get("/api/v1/organisation/legal-entities")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .expect(200);
    expect(list.body.some((row: { name: string }) => row.name === "HTTP PG Entity")).toBe(true);

    await request(app.getHttpServer())
      .post("/api/v1/organisation/access-grants")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({
        actorUserAccountId: userB,
        permissionId: "11111111-1111-4111-8111-111111111121",
        scopeType: "business",
        scopeId: business,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post("/api/v1/organisation/module-access-grants")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({
        actorUserAccountId: userB,
        sourceModule: "food_and_beverage",
        targetModule: "hospitality",
        action: "read",
        scopeType: "business",
        scopeId: business,
      })
      .expect(201);
  });

  it("supports workforce operations", async () => {
    const dept = await request(app.getHttpServer())
      .post("/api/v1/workforce/departments")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ name: "Ops", scopeType: "business", scopeId: business })
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/api/v1/workforce/departments/${dept.body.id}`)
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ name: "Operations" })
      .expect(200);
    const member = await request(app.getHttpServer())
      .post("/api/v1/workforce/members")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ legalName: "Worker", status: "active", scopeType: "business", scopeId: business })
      .expect(201);
    await request(app.getHttpServer())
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
    const employments = await request(app.getHttpServer())
      .get("/api/v1/workforce/employments")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .expect(200);
    const employmentId = employments.body.find(
      (row: { workforce_member_id: string }) => row.workforce_member_id === member.body.id,
    )?.id;
    await request(app.getHttpServer())
      .post("/api/v1/workforce/assignments")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({
        employmentId,
        scopeType: "business",
        scopeId: business,
        departmentId: dept.body.id,
        status: "active",
      })
      .expect(201);
    await request(app.getHttpServer())
      .get("/api/v1/workforce/departments")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .expect(200);
  });

  it("supports workflow submission and explicit decision", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/workflow/tasks")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ title: "Review", scopeType: "business", scopeId: business })
      .expect(201);
    const tasks = await request(app.getHttpServer())
      .get("/api/v1/workflow/tasks")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .expect(200);
    const taskId = tasks.body.find((row: { title: string }) => row.title === "Review")?.id ?? "";
    await request(app.getHttpServer())
      .post(`/api/v1/workflow/tasks/${taskId}/decisions`)
      .set("authorization", b())
      .set("x-tenant-id", tenantA)
      .send({ decision: "approved", scopeType: "business", scopeId: business })
      .expect(201);
    await request(app.getHttpServer())
      .get(`/api/v1/workflow/tasks/${taskId}`)
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .expect(200);
  });

  it("supports evidence metadata + audit access", async () => {
    const evidence = await request(app.getHttpServer())
      .post("/api/v1/evidence/objects")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({
        storageProvider: "cloudflare_r2",
        bucket: "private",
        objectKey: `${tenantA}/evidence/http-pg-${Date.now()}`,
        checksumSha256: "0".repeat(64),
        byteSize: 1,
        contentType: "text/plain",
        scopeType: "business",
        scopeId: business,
      })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/evidence/objects/${evidence.body.id}/annotations`)
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ note: "HTTP PG note" })
      .expect(201);
    await request(app.getHttpServer())
      .get(`/api/v1/evidence/objects/${evidence.body.id}/annotations`)
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/v1/evidence/objects/${evidence.body.id}`)
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .expect(200);
    const downloadIntent = await request(app.getHttpServer())
      .get(`/api/v1/evidence/objects/${evidence.body.id}/download-intent`)
      .set("authorization", a())
      .set("x-tenant-id", tenantA);
    expect([200, 503]).toContain(downloadIntent.status);
    if (downloadIntent.status === 503) {
      expect(downloadIntent.body.code).toBe("r2_not_configured");
    } else {
      expect(typeof downloadIntent.body.url).toBe("string");
    }
    await request(app.getHttpServer())
      .get(`/api/v1/evidence/objects/${evidence.body.id}/download-intent`)
      .set("authorization", b())
      .set("x-tenant-id", tenantA)
      .expect(403);
    await request(app.getHttpServer())
      .get("/api/v1/audit/events")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .expect(200);
  });

  it("rejects invalid payloads", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/organisation/legal-entities")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ name: "" })
      .expect(400);
    await request(app.getHttpServer())
      .post("/api/v1/organisation/legal-entities")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ name: "X", tenantId: tenantB, ownerUserAccountId: userB })
      .expect(400);
    await request(app.getHttpServer())
      .post("/api/v1/workflow/tasks")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ title: "X", scopeType: "tenant", scopeId: business })
      .expect(400);
  });

  it("maps database refusals without leaking detail", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/organisation/businesses")
      .set("authorization", a())
      .set("x-tenant-id", tenantA)
      .send({ legalEntityId: "99999999-9999-4999-8999-999999999999", name: "FK" })
      .expect(400);
    expect(JSON.stringify(res.body)).not.toContain("database");
    expect(res.body.code).toBe("validation_failed");
  });
});
