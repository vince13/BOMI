import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { createServer } from "../src/main";

const secret = "core-api-test-secret";
const issuer = "https://project-ref.supabase.co/auth/v1";
const audience = "authenticated";
const subject = "44444444-4444-4444-8444-444444444444";

function token(): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub: subject, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

describe("Core API boundary", () => {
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
    await app.close();
    process.env = oldEnv;
  });

  it("rejects missing and invalid credentials before any protected database work", async () => {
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
  });

  it("validates request bodies after authentication and before permission work", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/organisation/legal-entities")
      .set("authorization", `Bearer ${token()}`)
      .set("x-tenant-id", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")
      .send({
        name: "",
        tenantId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        ownerUserAccountId: subject,
      })
      .expect(400);
  });

  it("serves OpenAPI documentation", async () => {
    const res = await request(app.getHttpServer()).get("/docs-json").expect(200);
    expect(String(res.text)).toContain("BOMI API");
  });
});
