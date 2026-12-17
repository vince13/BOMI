import { createHmac, randomBytes } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import pg from "pg";
import request from "supertest";
import { createServer } from "../src/main";
import {
  canonicalRequest,
  encryptSigningSecret,
  generateCredentialKeyPrefix,
  hashSecret,
  signRequest,
} from "../src/infrastructure/storefront/credential-crypto";
import { PAYMENT_WEBHOOK_MOCK_HEADER, PAYMENT_WEBHOOK_MOCK_VALUE } from "../src/modules/commerce/application/payment-webhook-security";

jest.setTimeout(180_000);

const connectionString = process.env.BOMI_STOREFRONT_TEST_URL;
const appConnectionString = process.env.BOMI_STOREFRONT_TEST_APP_URL ?? connectionString;
const keyConfigured = Boolean(process.env.STOREFRONT_CREDENTIAL_KEY?.trim());
const describePayments = connectionString && keyConfigured ? describe : describe.skip;

const TENANT_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_NOPERM = "c2000000-0000-4000-8000-000000000002";
const BUSINESS_A = "a2000000-0000-4000-8000-000000000001";
const SF_A = "a5000000-0000-4000-8000-000000000001";
const ORDER_A = "cb000000-0000-4000-8000-0000000000a1";
const ORDER_REF = "ORD-A1B2C3D4";
const CUSTOMER_A = "cc000000-0000-4000-8000-0000000000a1";
const BRANCH_A = "a3000000-0000-4000-8000-000000000001";
const SUBJECT_A = "33333333-3333-4333-8333-333333333333";
const SUBJECT_NOPERM = "77777777-7777-4777-8777-777777777777";
const JWT_SECRET = "storefront-payments-jwt-secret";
const JWT_ISSUER = "https://project-ref.supabase.co/auth/v1";
const JWT_AUDIENCE = "authenticated";

interface Credential {
  keyPrefix: string;
  secret: string;
}

function token(subject: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({ sub: subject, iss: JWT_ISSUER, aud: JWT_AUDIENCE, exp: 4_000_000_000 }),
  ).toString("base64url");
  const signature = createHmac("sha256", JWT_SECRET)
    .update(`${header}.${body}`)
    .digest("base64url");
  return `${header}.${body}.${signature}`;
}

function signedHeaders(credential: Credential, method: "GET" | "POST", path: string, body: unknown) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = randomBytes(16).toString("hex");
  const canonical = canonicalRequest({ method, path, timestamp, nonce, body: body ?? null });
  return {
    "x-storefront-key": credential.keyPrefix,
    "x-storefront-timestamp": timestamp,
    "x-storefront-nonce": nonce,
    "x-storefront-signature": signRequest(credential.secret, canonical),
    "x-forwarded-for": `203.0.113.${Math.floor(Math.random() * 80) + 10}`,
  };
}

describePayments("SC-PAY WP2 payment HTTP + database integration", () => {
  let app: INestApplication;
  let admin: pg.Client;
  const oldEnv = { ...process.env };
  let credential: Credential;

  function op(
    method: "get" | "put" | "post",
    path: string,
    subject: string,
    body?: unknown,
  ) {
    const req = request(app.getHttpServer())
      [method](path)
      .set("authorization", `Bearer ${token(subject)}`)
      .set("x-tenant-id", TENANT_A);
    return body === undefined ? req : req.send(body as object);
  }

  beforeAll(async () => {
    admin = new pg.Client({ connectionString });
    await admin.connect();
    await admin.query("GRANT bomi_payment_webhook TO bomi_app").catch(() => undefined);

    const keyPrefix = generateCredentialKeyPrefix();
    const secret = randomBytes(32).toString("base64url");
    const encrypted = encryptSigningSecret(secret, 1);
    await admin.query(
      `INSERT INTO commerce_storefront_credentials
         (tenant_id,storefront_id,name,key_prefix,secret_hash,signing_ciphertext,signing_iv,signing_tag,key_version,created_by)
       VALUES ($1::uuid,$2::uuid,'sc-pay-wp2',$3,$4,$5,$6,$7,1,$8::uuid)
       ON CONFLICT DO NOTHING`,
      [
        TENANT_A,
        SF_A,
        keyPrefix,
        hashSecret(secret),
        encrypted.ciphertext,
        encrypted.iv,
        encrypted.tag,
        USER_A,
      ],
    );
    credential = { keyPrefix, secret };

    await admin.query(
      `INSERT INTO commerce_storefront_payment_settings
         (tenant_id, business_id, storefront_id, enabled, provider, preferred_provider)
       VALUES ($1::uuid,$2::uuid,$3::uuid,true,'mock','mock')
       ON CONFLICT (tenant_id, storefront_id) DO UPDATE SET enabled=true, preferred_provider='mock'`,
      [TENANT_A, BUSINESS_A, SF_A],
    );
    await admin.query(
      `INSERT INTO commerce_storefront_payment_provider_enablements
         (tenant_id, business_id, storefront_id, provider, enabled)
       VALUES ($1::uuid,$2::uuid,$3::uuid,'mock',true)
       ON CONFLICT (tenant_id, storefront_id, provider) DO UPDATE SET enabled=true`,
      [TENANT_A, BUSINESS_A, SF_A],
    );
    await admin.query(
      `INSERT INTO commerce_customers (id, tenant_id, business_id, full_name, email, status)
       VALUES ($1::uuid,$2::uuid,$3::uuid,'SC-PAY WP2 Customer','pay@example.test','guest')
       ON CONFLICT DO NOTHING`,
      [CUSTOMER_A, TENANT_A, BUSINESS_A],
    );
    await admin.query(
      `INSERT INTO commerce_orders
         (id, tenant_id, storefront_id, business_id, branch_id, customer_id, public_reference,
          status, payment_status, currency_code, subtotal_minor, total_minor, fulfilment_method,
          contact_name, contact_email, guest_access_token_hash, guest_access_token_expires_at, request_fingerprint)
       VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6::uuid,$7,
         'pending','pending','NGN',42000,42000,'collection',
         'Payer','pay@example.test',
         repeat('a',64), now() + interval '1 day','sc-pay-wp2-http')
       ON CONFLICT DO NOTHING`,
      [ORDER_A, TENANT_A, SF_A, BUSINESS_A, BRANCH_A, CUSTOMER_A, ORDER_REF],
    );

    await admin.query("UPDATE user_accounts SET supabase_user_id=$2::uuid WHERE id=$1::uuid", [
      USER_A,
      SUBJECT_A,
    ]);
    await admin.query(
      `INSERT INTO user_accounts (id, status) VALUES ($1::uuid,'active')
       ON CONFLICT (id) DO NOTHING`,
      [USER_NOPERM],
    );
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status)
       VALUES ($1::uuid,$2::uuid,'active') ON CONFLICT DO NOTHING`,
      [TENANT_A, USER_NOPERM],
    );
    await admin.query("UPDATE user_accounts SET supabase_user_id=$2::uuid WHERE id=$1::uuid", [
      USER_NOPERM,
      SUBJECT_NOPERM,
    ]);

    process.env.DATABASE_URL_APP = appConnectionString;
    process.env.DATABASE_URL = appConnectionString;
    process.env.SUPABASE_JWT_SECRET = JWT_SECRET;
    process.env.SUPABASE_JWT_ISSUER = JWT_ISSUER;
    process.env.SUPABASE_JWT_AUDIENCE = JWT_AUDIENCE;
    process.env.STOREFRONT_TRUSTED_PROXY_CIDRS = "127.0.0.1/32,::1/128";
    process.env.PAYMENT_WEBHOOK_MOCK_MODE = "1";
    delete process.env.PAYSTACK_WEBHOOK_SECRET;
    delete process.env.MONIEPOINT_WEBHOOK_SECRET;
    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app?.close().catch(() => undefined);
    await admin?.end().catch(() => undefined);
    process.env = oldEnv;
  });

  it("allows payment configuration with commerce.payment.configure", async () => {
    const res = await op("put", "/api/v1/commerce/payments/settings", SUBJECT_A, {
      storefrontId: SF_A,
      enabled: true,
      preferredProvider: "mock",
      providerEnablements: [{ provider: "mock", enabled: true, config: {} }],
    }).expect(200);
    expect(res.body.enabled).toBe(true);
    expect(res.body.preferredProvider).toBe("mock");
  });

  it("denies configuration without payment permission", async () => {
    const res = await op("put", "/api/v1/commerce/payments/settings", SUBJECT_NOPERM, {
      storefrontId: SF_A,
      enabled: true,
      preferredProvider: "mock",
      providerEnablements: [{ provider: "mock", enabled: true }],
    }).expect(403);
    expect(res.body.code).toBe("permission_denied");
  });

  it("signed public catalogue probe", async () => {
    const path = "/api/v1/storefront/catalogue";
    const headers = signedHeaders(credential, "GET", path, null);
    const res = await request(app.getHttpServer()).get(path).set(headers).expect(200);
    expect(res.body.storefront?.id ?? res.body.storefrontId).toBeTruthy();
  });

  it("signed public delivery options probe", async () => {
    const path = "/api/v1/storefront/delivery/options";
    const headers = signedHeaders(credential, "GET", path, null);
    await request(app.getHttpServer()).get(path).set(headers).expect(200);
  });

  it("signed public geography probe", async () => {
    const path = "/api/v1/storefront/geography";
    const headers = signedHeaders(credential, "GET", path, null);
    await request(app.getHttpServer()).get(path).set(headers).expect(200);
  });

  it("creates payment intent with server-derived order amount", async () => {
    const path = "/api/v1/storefront/payments/intents";
    const body = { orderId: ORDER_A, checkoutMode: "inline", paymentMethod: "mock" };
    const headers = signedHeaders(credential, "POST", path, body);
    const res = await request(app.getHttpServer())
      .post(path)
      .set(headers)
      .set("idempotency-key", "wp2-http-intent-1")
      .send(body)
      .expect(201);
    expect(res.body.amountMinor).toBe(42000);
    expect(res.body.currencyCode).toBe("NGN");
    expect(res.body.provider).toBe("mock");
    expect(res.body.providerReference).toMatch(/^mock_/);
  });

  it("returns same intent for duplicate idempotency key", async () => {
    const path = "/api/v1/storefront/payments/intents";
    const body = { orderId: ORDER_A, checkoutMode: "inline", paymentMethod: "mock" };
    const headers = signedHeaders(credential, "POST", path, body);
    const first = await request(app.getHttpServer())
      .post(path)
      .set(headers)
      .set("idempotency-key", "wp2-http-intent-dup")
      .send(body)
      .expect(201);
    const second = await request(app.getHttpServer())
      .post(path)
      .set(signedHeaders(credential, "POST", path, body))
      .set("idempotency-key", "wp2-http-intent-dup")
      .send(body)
      .expect(201);
    expect(second.body.id).toBe(first.body.id);
  });

  it("rejects webhook without mock mode or secret", async () => {
    const prev = process.env.PAYMENT_WEBHOOK_MOCK_MODE;
    delete process.env.PAYMENT_WEBHOOK_MOCK_MODE;
    const payload = { providerReference: "x", providerEventId: "e", normalizedStatus: "succeeded", amountMinor: 1, currencyCode: "NGN" };
    await request(app.getHttpServer())
      .post("/api/v1/commerce/webhooks/payments/mock")
      .send(payload)
      .expect(401);
    process.env.PAYMENT_WEBHOOK_MOCK_MODE = prev;
  });

  it("applies valid mock webhook and duplicate without downgrade", async () => {
    const path = "/api/v1/storefront/payments/intents";
    const body = { orderId: ORDER_A, checkoutMode: "inline", paymentMethod: "mock" };
    const created = await request(app.getHttpServer())
      .post(path)
      .set(signedHeaders(credential, "POST", path, body))
      .set("idempotency-key", `wp2-wh-${randomBytes(4).toString("hex")}`)
      .send(body)
      .expect(201);
    const ref = created.body.providerReference as string;
    const payload = {
      providerReference: ref,
      providerEventId: "wp2-evt-success",
      normalizedStatus: "succeeded",
      amountMinor: 42000,
      currencyCode: "NGN",
    };
    await request(app.getHttpServer())
      .post("/api/v1/commerce/webhooks/payments/mock")
      .set(PAYMENT_WEBHOOK_MOCK_HEADER, PAYMENT_WEBHOOK_MOCK_VALUE)
      .send(payload)
      .expect(200);
    const dup = await request(app.getHttpServer())
      .post("/api/v1/commerce/webhooks/payments/mock")
      .set(PAYMENT_WEBHOOK_MOCK_HEADER, PAYMENT_WEBHOOK_MOCK_VALUE)
      .send(payload)
      .expect(200);
    expect(dup.body.applyResult).toMatch(/applied|duplicate/);
    const order = await admin.query<{ payment_status: string }>(
      `SELECT payment_status FROM commerce_orders WHERE id=$1::uuid`,
      [ORDER_A],
    );
    expect(order.rows[0]?.payment_status).toBe("paid");
    const stale = {
      ...payload,
      providerEventId: "wp2-evt-stale-fail",
      normalizedStatus: "failed",
    };
    await request(app.getHttpServer())
      .post("/api/v1/commerce/webhooks/payments/mock")
      .set(PAYMENT_WEBHOOK_MOCK_HEADER, PAYMENT_WEBHOOK_MOCK_VALUE)
      .send(stale)
      .expect(400);
    const orderAfter = await admin.query<{ payment_status: string }>(
      `SELECT payment_status FROM commerce_orders WHERE id=$1::uuid`,
      [ORDER_A],
    );
    expect(orderAfter.rows[0]?.payment_status).toBe("paid");
  });

  it("rejects provider reference mismatch", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/commerce/webhooks/payments/mock")
      .set(PAYMENT_WEBHOOK_MOCK_HEADER, PAYMENT_WEBHOOK_MOCK_VALUE)
      .send({
        providerReference: "mock_nonexistent_ref",
        providerEventId: "wp2-miss",
        normalizedStatus: "succeeded",
        amountMinor: 42000,
        currencyCode: "NGN",
      })
      .expect(400);
  });
});