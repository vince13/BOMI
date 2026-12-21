import { createHmac, randomBytes } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { Client } from "pg";
import request from "supertest";
import {
  canonicalRequest,
  encryptSigningSecret,
  generateCredentialKeyPrefix,
  hashSecret,
  signRequest,
} from "../src/infrastructure/storefront/credential-crypto";
import { createServer } from "../src/main";

const enabled = process.env.BOMI_RECRUITMENT_DISPOSABLE === "1";
const dbDescribe = enabled ? describe : describe.skip;

const tenantA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const tenantB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const businessA = "a2000000-0000-4000-8000-000000000001";
const storefrontA = "a5000000-0000-4000-8000-000000000001";
const storefrontB = "b5000000-0000-4000-8000-000000000001";
const userA = "11111111-1111-4111-8111-111111111111";
const userB = "22222222-2222-4222-8222-222222222222";
const subjectA = "44444444-4444-4444-8444-444444444444";
const subjectB = "55555555-5555-4555-8555-555555555555";
const secret = "recruitment-http-pg-secret";
const issuer = "https://project-ref.supabase.co/auth/v1";
const audience = "authenticated";

function token(subject: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub: subject, iss: issuer, aud: audience, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

dbDescribe("Recruitment HTTP APIs over disposable PostgreSQL", () => {
  let app: INestApplication;
  let admin: Client;
  let keyPrefixA: string;
  let signingSecretA: string;
  let keyPrefixB: string;
  let signingSecretB: string;
  const oldEnv = { ...process.env };

  beforeAll(async () => {
    admin = new Client({ connectionString: process.env.DATABASE_ADMIN_URL });
    await admin.connect();
    await admin.query(`DELETE FROM recruitment_application_documents WHERE tenant_id IN ($1::uuid, $2::uuid)`, [
      tenantA,
      tenantB,
    ]);
    await admin.query(`DELETE FROM recruitment_application_notes WHERE tenant_id IN ($1::uuid, $2::uuid)`, [
      tenantA,
      tenantB,
    ]);
    await admin.query(`DELETE FROM recruitment_application_events WHERE tenant_id IN ($1::uuid, $2::uuid)`, [
      tenantA,
      tenantB,
    ]);
    await admin.query(`DELETE FROM recruitment_applications WHERE tenant_id IN ($1::uuid, $2::uuid)`, [
      tenantA,
      tenantB,
    ]);
    process.env.SUPABASE_JWT_SECRET = secret;
    process.env.SUPABASE_JWT_ISSUER = issuer;
    process.env.SUPABASE_JWT_AUDIENCE = audience;
    process.env.BOMI_RECRUITMENT_PUBLIC_INGRESS = "1";
    keyPrefixA = generateCredentialKeyPrefix();
    signingSecretA = randomBytes(32).toString("base64url");
    keyPrefixB = generateCredentialKeyPrefix();
    signingSecretB = randomBytes(32).toString("base64url");
    const encryptedA = encryptSigningSecret(signingSecretA);
    const encryptedB = encryptSigningSecret(signingSecretB);
    await admin.query(
      `INSERT INTO commerce_storefront_credentials
         (tenant_id, storefront_id, name, key_prefix, secret_hash, signing_ciphertext,
          signing_iv, signing_tag, key_version, created_by)
       VALUES
         ($1,$2,'recruitment-a',$3,$4,$5,$6,$7,$8,$9),
         ($10,$11,'recruitment-b',$12,$13,$14,$15,$16,$17,$18)`,
      [
        tenantA,
        storefrontA,
        keyPrefixA,
        hashSecret(signingSecretA),
        encryptedA.ciphertext,
        encryptedA.iv,
        encryptedA.tag,
        encryptedA.keyVersion,
        userA,
        tenantB,
        storefrontB,
        keyPrefixB,
        hashSecret(signingSecretB),
        encryptedB.ciphertext,
        encryptedB.iv,
        encryptedB.tag,
        encryptedB.keyVersion,
        userB,
      ],
    );
    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app?.close().catch(() => undefined);
    await admin?.end().catch(() => undefined);
    process.env = oldEnv;
  });

  function signed(
    method: "GET" | "POST",
    path: string,
    body: unknown,
    keyPrefix: string,
    signingSecret: string,
  ) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = randomBytes(16).toString("hex");
    const canonical = canonicalRequest({
      method,
      path,
      timestamp,
      nonce,
      body: method === "GET" ? null : body,
    });
    return {
      "x-storefront-key": keyPrefix,
      "x-storefront-timestamp": timestamp,
      "x-storefront-nonce": nonce,
      "x-storefront-signature": signRequest(signingSecret, canonical),
    };
  }

  it("lists only published openings and refuses draft or closed applications", async () => {
    const openings = await request(app.getHttpServer())
      .get("/api/v1/storefront/recruitment/openings")
      .set(signed("GET", "/api/v1/storefront/recruitment/openings", null, keyPrefixA, signingSecretA))
      .expect(200);
    expect(openings.body.map((row: { slug: string }) => row.slug)).toEqual(["fixture-published"]);

    const draft = await request(app.getHttpServer())
      .post("/api/v1/storefront/recruitment/applications")
      .set("idempotency-key", "draft-apply-key-01")
      .set(
        signed(
          "POST",
          "/api/v1/storefront/recruitment/applications",
          applicationBody("fixture-draft"),
          keyPrefixA,
          signingSecretA,
        ),
      )
      .send(applicationBody("fixture-draft"));
    expect(draft.status).toBe(400);

    const closed = await request(app.getHttpServer())
      .post("/api/v1/storefront/recruitment/applications")
      .set("idempotency-key", "closed-apply-key-01")
      .set(
        signed(
          "POST",
          "/api/v1/storefront/recruitment/applications",
          applicationBody("fixture-closed"),
          keyPrefixA,
          signingSecretA,
        ),
      )
      .send(applicationBody("fixture-closed"));
    expect(closed.status).toBe(400);
  });

  it("persists an application, replays the same acknowledgement and rejects duplicates", async () => {
    const body = applicationBody("fixture-published");
    const first = await request(app.getHttpServer())
      .post("/api/v1/storefront/recruitment/applications")
      .set("idempotency-key", "persist-apply-key-01")
      .set(
        signed("POST", "/api/v1/storefront/recruitment/applications", body, keyPrefixA, signingSecretA),
      )
      .send(body)
      .expect(201);
    expect(first.body.reference).toMatch(/^APP-[A-F0-9]{10,16}$/);

    const replay = await request(app.getHttpServer())
      .post("/api/v1/storefront/recruitment/applications")
      .set("idempotency-key", "persist-apply-key-01")
      .set(
        signed("POST", "/api/v1/storefront/recruitment/applications", body, keyPrefixA, signingSecretA),
      )
      .send(body)
      .expect(201);
    expect(replay.body.reference).toBe(first.body.reference);
    expect(replay.body.replayed).toBe(true);

    const duplicate = await request(app.getHttpServer())
      .post("/api/v1/storefront/recruitment/applications")
      .set("idempotency-key", "persist-apply-key-02")
      .set(
        signed("POST", "/api/v1/storefront/recruitment/applications", body, keyPrefixA, signingSecretA),
      )
      .send(body);
    expect(duplicate.status).toBe(409);

    const stored = await admin.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM recruitment_applications WHERE email_normalized = $1`,
      ["candidate@example.test"],
    );
    expect(stored.rows[0]?.count).toBe("1");

    const register = await request(app.getHttpServer())
      .get("/api/v1/recruitment/applications")
      .set("authorization", `Bearer ${token(subjectA)}`)
      .set("x-tenant-id", tenantA)
      .expect(200);
    expect(register.body.some((row: { public_reference?: string }) => row.public_reference === first.body.reference)).toBe(
      true,
    );
  });

  it("does not acknowledge success when intake is disabled", async () => {
    process.env.BOMI_RECRUITMENT_PUBLIC_INGRESS = "0";
    process.env.BOMI_RECRUITMENT_TEST_INGRESS = "0";
    const body = { ...applicationBody("fixture-published"), email: "other@example.test" };
    const failed = await request(app.getHttpServer())
      .post("/api/v1/storefront/recruitment/applications")
      .set("idempotency-key", "disabled-apply-key-01")
      .set(
        signed("POST", "/api/v1/storefront/recruitment/applications", body, keyPrefixA, signingSecretA),
      )
      .send(body);
    expect(failed.status).toBe(503);
    expect(failed.body.reference).toBeUndefined();
    process.env.BOMI_RECRUITMENT_PUBLIC_INGRESS = "1";
  });

  it("accepts a controlled test application while genuine intake stays disabled", async () => {
    process.env.BOMI_RECRUITMENT_PUBLIC_INGRESS = "0";
    process.env.BOMI_RECRUITMENT_TEST_INGRESS = "1";
    const genuine = { ...applicationBody("fixture-published"), email: "genuine@example.test" };
    const blocked = await request(app.getHttpServer())
      .post("/api/v1/storefront/recruitment/applications")
      .set("idempotency-key", "genuine-blocked-key-01")
      .set(
        signed("POST", "/api/v1/storefront/recruitment/applications", genuine, keyPrefixA, signingSecretA),
      )
      .send(genuine);
    expect(blocked.status).toBe(503);

    const testBody = {
      ...applicationBody("fixture-published"),
      email: "owner-test@example.test",
      testIntake: true as const,
    };
    const accepted = await request(app.getHttpServer())
      .post("/api/v1/storefront/recruitment/applications")
      .set("idempotency-key", "owner-test-apply-key-01")
      .set(
        signed("POST", "/api/v1/storefront/recruitment/applications", testBody, keyPrefixA, signingSecretA),
      )
      .send(testBody)
      .expect(201);
    expect(accepted.body.reference).toMatch(/^APP-[A-F0-9]{10,16}$/);

    const stored = await admin.query<{
      is_test: boolean;
      consent_recorded_at: Date | null;
      privacy_notice_version: string;
    }>(
      `SELECT is_test, consent_recorded_at, privacy_notice_version
         FROM recruitment_applications
        WHERE email_normalized = 'owner-test@example.test'`,
    );
    expect(stored.rows[0]?.is_test).toBe(true);
    expect(stored.rows[0]?.consent_recorded_at).toBeTruthy();
    expect(stored.rows[0]?.privacy_notice_version).toBe("draft-owner-review-63843-2026-12-21");
    process.env.BOMI_RECRUITMENT_PUBLIC_INGRESS = "1";
    process.env.BOMI_RECRUITMENT_TEST_INGRESS = "0";
  });

  it("keeps tenant B from reading tenant A applications", async () => {
    const listed = await request(app.getHttpServer())
      .get("/api/v1/recruitment/applications")
      .set("authorization", `Bearer ${token(subjectB)}`)
      .set("x-tenant-id", tenantB)
      .expect(200);
    expect(listed.body).toEqual([]);
  });

  it("rejects a CV whose bytes do not match the declared type", async () => {
    const created = await admin.query<{ public_reference: string }>(
      `SELECT public_reference FROM recruitment_applications WHERE email_normalized = 'candidate@example.test'`,
    );
    const reference = created.rows[0]?.public_reference ?? "";
    const body = {
      fileName: "cv.pdf",
      contentType: "application/pdf",
      contentBase64: Buffer.from("MZ disposable").toString("base64"),
    };
    const path = `/api/v1/storefront/recruitment/applications/${reference}/documents`;
    const rejected = await request(app.getHttpServer())
      .post(path)
      .set(signed("POST", path, body, keyPrefixA, signingSecretA))
      .send(body);
    expect(rejected.status).toBe(400);
  });

  it("does not create workforce records when an application is marked hired", async () => {
    const before = await admin.query<{ count: string }>(`SELECT count(*)::text AS count FROM workforce_members`);
    await admin.query(
      `UPDATE recruitment_applications SET stage = 'hired' WHERE email_normalized = 'candidate@example.test'`,
    );
    const after = await admin.query<{ hired_workforce_member_id: string | null; count: string }>(
      `SELECT hired_workforce_member_id::text, (SELECT count(*)::text FROM workforce_members) AS count
         FROM recruitment_applications WHERE email_normalized = 'candidate@example.test'`,
    );
    expect(after.rows[0]?.hired_workforce_member_id).toBeNull();
    expect(after.rows[0]?.count).toBe(before.rows[0]?.count);
  });
});

function applicationBody(openingSlug: string) {
  return {
    openingSlug,
    fullName: "Disposable Candidate",
    email: "candidate@example.test",
    phone: "08000000000",
    location: "Okposi",
    experience: "1-2 years",
    availability: "Immediately",
    message: "Disposable fixture used only to validate recruitment intake fields.",
    consent: true,
    privacyNoticeVersion: "draft-owner-review-63843-2026-12-21",
  };
}
