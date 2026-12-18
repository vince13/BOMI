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

jest.setTimeout(180_000);

const connectionString = process.env.BOMI_STOREFRONT_TEST_URL;
const appConnectionString = process.env.BOMI_STOREFRONT_TEST_APP_URL ?? connectionString;
const keyConfigured = Boolean(process.env.STOREFRONT_CREDENTIAL_KEY?.trim());
const describeInt01r = connectionString && keyConfigured ? describe : describe.skip;

const TENANT_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_OPERATE = "d1000000-0000-4000-8000-000000000001";
const USER_EXCEPTION = "d2000000-0000-4000-8000-000000000002";
const BUSINESS_A = "a2000000-0000-4000-8000-000000000001";
const SF_A = "a5000000-0000-4000-8000-000000000001";
const BRANCH_A = "a3000000-0000-4000-8000-000000000001";
const ORDER_PREPAID = "cb000000-0000-4000-8000-0000000000d1";
const ORDER_POS = "cb000000-0000-4000-8000-0000000000d3";
const ORDER_MANUAL = "cb000000-0000-4000-8000-0000000000d4";
const ORDER_COD = "cb000000-0000-4000-8000-0000000000d2";
const CUSTOMER_A = "cc000000-0000-4000-8000-0000000000d1";
const SUBJECT_A = "33333333-3333-4333-8333-333333333333";
const SUBJECT_OPERATE = "d3333333-3333-4333-8333-333333333331";
const SUBJECT_EXCEPTION = "d3333333-3333-4333-8333-333333333332";
const JWT_SECRET = "int01r-jwt-secret";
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

describeInt01r("SC-PAY INT-01R residual HTTP verification", () => {
  let app: INestApplication;
  let admin: pg.Client;
  const oldEnv = { ...process.env };
  let credential: Credential;
  let privacyPolicyId: string;
  let catalogProductId: string;
  let catalogVariantId: string;

  async function activePrivacyPolicyId(): Promise<string> {
    const row = await admin.query<{ id: string }>(
      `SELECT id FROM commerce_policy_versions
        WHERE tenant_id=$1::uuid AND policy_type='privacy' AND status='active'
        ORDER BY effective_at DESC LIMIT 1`,
      [TENANT_A],
    );
    if (!row.rows[0]?.id) throw new Error("active privacy policy missing");
    return row.rows[0].id;
  }

  async function freshQuoteId(): Promise<string> {
    const quotePath = "/api/v1/storefront/quotes";
    const quoteBody = {
      items: [{ productId: catalogProductId, variantId: catalogVariantId, quantity: 1 }],
      fulfilment: {
        method: "collection" as const,
        collectionPointId: "f4000000-0000-4000-8000-000000000001",
      },
    };
    const res = await request(app.getHttpServer())
      .post(quotePath)
      .set(signedHeaders(credential, "POST", quotePath, quoteBody))
      .send(quoteBody)
      .expect(201);
    return res.body.id as string;
  }

  function op(method: "get" | "post", path: string, subject: string, body?: unknown) {
    const req = request(app.getHttpServer())
      [method](path)
      .set("authorization", `Bearer ${token(subject)}`)
      .set("x-tenant-id", TENANT_A);
    return body === undefined ? req : req.send(body as object);
  }

  beforeAll(async () => {
    admin = new pg.Client({ connectionString });
    await admin.connect();
    const keyPrefix = generateCredentialKeyPrefix();
    const secret = randomBytes(32).toString("base64url");
    const encrypted = encryptSigningSecret(secret, 1);
    await admin.query(
      `INSERT INTO commerce_storefront_credentials
         (tenant_id,storefront_id,name,key_prefix,secret_hash,signing_ciphertext,signing_iv,signing_tag,key_version,created_by)
       VALUES ($1::uuid,$2::uuid,'int01r',$3,$4,$5,$6,$7,1,$8::uuid)
       ON CONFLICT DO NOTHING`,
      [TENANT_A, SF_A, keyPrefix, hashSecret(secret), encrypted.ciphertext, encrypted.iv, encrypted.tag, USER_A],
    );
    credential = { keyPrefix, secret };

    for (const row of [
      [USER_A, SUBJECT_A],
      [USER_OPERATE, SUBJECT_OPERATE],
      [USER_EXCEPTION, SUBJECT_EXCEPTION],
    ]) {
      await admin.query(
        `INSERT INTO user_accounts (id, status, supabase_user_id) VALUES ($1::uuid,'active',$2::uuid)
         ON CONFLICT (id) DO UPDATE SET supabase_user_id=EXCLUDED.supabase_user_id`,
        row,
      );
      await admin.query(
        `INSERT INTO tenant_memberships (tenant_id, user_account_id, status)
         VALUES ($1::uuid,$2::uuid,'active') ON CONFLICT DO NOTHING`,
        [TENANT_A, row[0]],
      );
    }

    await admin.query("SELECT set_config('bomi.tenant_id',$1,false)", [TENANT_A]);
    await admin.query(
      `INSERT INTO commerce_permission_grants
         (tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id)
       SELECT $1::uuid,$2::uuid,p.id,'tenant',NULL,'active',$2::uuid
         FROM permissions p
        WHERE p.code IN ('commerce.order.manage','commerce.payment.operate','commerce.order.read')`,
      [TENANT_A, USER_OPERATE],
    );
    await admin.query(
      `INSERT INTO commerce_permission_grants
         (tenant_id,actor_user_account_id,permission_id,scope_type,scope_id,status,owner_user_account_id)
       SELECT $1::uuid,$2::uuid,p.id,'tenant',NULL,'active',$2::uuid
         FROM permissions p
        WHERE p.code IN ('commerce.order.manage','commerce.payment.exception','commerce.order.read')`,
      [TENANT_A, USER_EXCEPTION],
    );
    await admin.query("SELECT set_config('bomi.tenant_id','',false)");

    await admin.query(
      `INSERT INTO commerce_storefront_payment_settings
         (tenant_id, business_id, storefront_id, enabled, provider, preferred_provider)
       VALUES ($1::uuid,$2::uuid,$3::uuid,true,'mock','mock')
       ON CONFLICT (tenant_id, storefront_id) DO UPDATE SET enabled=true`,
      [TENANT_A, BUSINESS_A, SF_A],
    );
    await admin.query(
      `INSERT INTO commerce_storefront_payment_provider_enablements
         (tenant_id, business_id, storefront_id, provider, enabled)
       VALUES ($1::uuid,$2::uuid,$3::uuid,'mock',true) ON CONFLICT DO NOTHING`,
      [TENANT_A, BUSINESS_A, SF_A],
    );
    await admin.query(
      `INSERT INTO commerce_customers (id, tenant_id, business_id, full_name, email, status)
       VALUES ($1::uuid,$2::uuid,$3::uuid,'INT01R','int01r@example.test','guest') ON CONFLICT DO NOTHING`,
      [CUSTOMER_A, TENANT_A, BUSINESS_A],
    );
    await admin.query(
      `INSERT INTO commerce_orders
         (id, tenant_id, storefront_id, business_id, branch_id, customer_id, public_reference,
          status, payment_status, payment_method, currency_code, subtotal_minor, total_minor,
          fulfilment_method, contact_name, contact_email, guest_access_token_hash,
          guest_access_token_expires_at, request_fingerprint)
       VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6::uuid,'ORD-A1B2C3D6',
         'pending','pending','online_prepaid','NGN',5000,5000,'collection','P','p@example.test',
         repeat('a',64), now() + interval '1 day','int01r-prepaid'),
               ($8::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6::uuid,'ORD-A1B2C3D8',
         'pending','pending','pos_prepaid','NGN',4000,4000,'collection','POS','p@example.test',
         repeat('c',64), now() + interval '1 day','int01r-pos'),
               ($9::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6::uuid,'ORD-A1B2C3D9',
         'pending','pending','manual_offline','NGN',3500,3500,'collection','Manual','m@example.test',
         repeat('d',64), now() + interval '1 day','int01r-manual'),
               ($7::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6::uuid,'ORD-A1B2C3D7',
         'pending','not_required','not_required','NGN',3000,3000,'collection','C','c@example.test',
         repeat('b',64), now() + interval '1 day','int01r-cod')
       ON CONFLICT DO NOTHING`,
      [
        ORDER_PREPAID,
        TENANT_A,
        SF_A,
        BUSINESS_A,
        BRANCH_A,
        CUSTOMER_A,
        ORDER_COD,
        ORDER_POS,
        ORDER_MANUAL,
      ],
    );

    const existingPolicy = await admin.query<{ id: string }>(
      `SELECT id FROM commerce_policy_versions
        WHERE tenant_id=$1::uuid AND business_id=$2::uuid AND policy_type='privacy' AND version='1.0'
        LIMIT 1`,
      [TENANT_A, BUSINESS_A],
    );
    if (existingPolicy.rows[0]?.id) {
      privacyPolicyId = existingPolicy.rows[0].id;
    } else {
      privacyPolicyId = (
        await admin.query<{ id: string }>(
          `INSERT INTO commerce_policy_versions
             (tenant_id,business_id,policy_type,version,content_hash,document_url,effective_at,status,created_by)
           VALUES ($1::uuid,$2::uuid,'privacy','1.0','hash-int01r','https://example.test/p',now(),'active',$3::uuid)
           RETURNING id`,
          [TENANT_A, BUSINESS_A, USER_A],
        )
      ).rows[0]!.id;
    }

    process.env.DATABASE_URL_APP = appConnectionString;
    process.env.DATABASE_URL = appConnectionString;
    if (!process.env.DATABASE_URL_PAYMENT_WEBHOOK?.trim()) {
      throw new Error("DATABASE_URL_PAYMENT_WEBHOOK is required for payment webhook HTTP tests");
    }
    process.env.SUPABASE_JWT_SECRET = JWT_SECRET;
    process.env.SUPABASE_JWT_ISSUER = JWT_ISSUER;
    process.env.SUPABASE_JWT_AUDIENCE = JWT_AUDIENCE;
    process.env.STOREFRONT_TRUSTED_PROXY_CIDRS = "127.0.0.1/32,::1/128";
    process.env.PAYMENT_WEBHOOK_MOCK_MODE = "1";
    app = await createServer();
    await app.init();

    const variant = await admin.query<{ id: string; product_id: string }>(
      `SELECT v.id, v.product_id FROM commerce_product_variants v
         JOIN commerce_products p ON p.id = v.product_id
        WHERE p.tenant_id=$1::uuid LIMIT 1`,
      [TENANT_A],
    );
    if (!variant.rows[0]) {
      throw new Error("catalogue seed missing for INT01R HTTP tests");
    }
    catalogProductId = variant.rows[0].product_id;
    catalogVariantId = variant.rows[0].id;
  });

  afterAll(async () => {
    await app?.close().catch(() => undefined);
    await admin?.end().catch(() => undefined);
    process.env = oldEnv;
  });

  it("R2 rejects COD order when business policy disallows (default off)", async () => {
    await admin.query(
      `INSERT INTO commerce_business_payment_policy (tenant_id, business_id, cod_allowed)
       VALUES ($1::uuid,$2::uuid,false)
       ON CONFLICT (tenant_id, business_id) DO UPDATE SET cod_allowed=false`,
      [TENANT_A, BUSINESS_A],
    );
    await admin.query(
      `DELETE FROM commerce_storefront_payment_policy
        WHERE tenant_id=$1::uuid AND storefront_id=$2::uuid`,
      [TENANT_A, SF_A],
    );
    const path = "/api/v1/storefront/orders";
    const body = {
      quoteId: await freshQuoteId(),
      paymentMethod: "cash_on_collection",
      customer: { fullName: "COD Guest", email: "cod-guest@example.test" },
      consents: [{ policyVersionId: await activePrivacyPolicyId(), consentType: "privacy", granted: true }],
    };
    const res = await request(app.getHttpServer())
      .post(path)
      .set(signedHeaders(credential, "POST", path, body))
      .set("idempotency-key", `int01r-cod-off-${randomBytes(4).toString("hex")}`)
      .send(body)
      .expect(409);
    expect(res.body.code).toBe("cod_not_allowed");
  });

  it("R2 allows COD when business permits and storefront does not restrict", async () => {
    await admin.query(
      `INSERT INTO commerce_business_payment_policy (tenant_id, business_id, cod_allowed)
       VALUES ($1::uuid,$2::uuid,true)
       ON CONFLICT (tenant_id, business_id) DO UPDATE SET cod_allowed=true`,
      [TENANT_A, BUSINESS_A],
    );
    const path = "/api/v1/storefront/orders";
    const body = {
      quoteId: await freshQuoteId(),
      paymentMethod: "cash_on_collection",
      customer: { fullName: "COD Allowed", email: "cod-ok@example.test" },
      consents: [{ policyVersionId: await activePrivacyPolicyId(), consentType: "privacy", granted: true }],
    };
    const res = await request(app.getHttpServer())
      .post(path)
      .set(signedHeaders(credential, "POST", path, body))
      .set("idempotency-key", `int01r-cod-on-${randomBytes(4).toString("hex")}`)
      .send(body)
      .expect(201);
    expect(res.body.paymentMethod).toBe("cash_on_collection");
  });

  it("R2 rejects COD when storefront restricts despite business allow", async () => {
    await admin.query(
      `INSERT INTO commerce_storefront_payment_policy (tenant_id, storefront_id, cod_restricted)
       VALUES ($1::uuid,$2::uuid,true)
       ON CONFLICT (tenant_id, storefront_id) DO UPDATE SET cod_restricted=true`,
      [TENANT_A, SF_A],
    );
    const path = "/api/v1/storefront/orders";
    const body = {
      quoteId: await freshQuoteId(),
      paymentMethod: "cash_on_collection",
      customer: { fullName: "COD Restricted", email: "cod-no@example.test" },
      consents: [{ policyVersionId: await activePrivacyPolicyId(), consentType: "privacy", granted: true }],
    };
    const res = await request(app.getHttpServer())
      .post(path)
      .set(signedHeaders(credential, "POST", path, body))
      .set("idempotency-key", `int01r-cod-rest-${randomBytes(4).toString("hex")}`)
      .send(body)
      .expect(409);
    expect(res.body.code).toBe("cod_not_allowed");
  });

  it("R3 blocks prepaid fulfilment advance with 409 payment_required", async () => {
    const res = await op("post", `/api/v1/commerce/orders/${ORDER_PREPAID}/status`, SUBJECT_OPERATE, {
      status: "confirmed",
    }).expect(409);
    expect(res.body.code).toBe("payment_required");
  });

  it.each([
    ["pos_prepaid", ORDER_POS],
    ["manual_offline", ORDER_MANUAL],
  ])("R3 blocks %s fulfilment until paid", async (_method, orderId) => {
    const res = await op("post", `/api/v1/commerce/orders/${orderId}/status`, SUBJECT_OPERATE, {
      status: "confirmed",
    }).expect(409);
    expect(res.body.code).toBe("payment_required");
  });

  it("R3 allows fulfilment after authoritative mark paid via operate reconcile", async () => {
    await op("post", "/api/v1/commerce/payments/reconcile", SUBJECT_OPERATE, {
      orderId: ORDER_PREPAID,
      markPaid: true,
      reason: "INT01R test reconciliation",
    }).expect(200);
    const res = await op("post", `/api/v1/commerce/orders/${ORDER_PREPAID}/status`, SUBJECT_OPERATE, {
      status: "confirmed",
    }).expect(200);
    expect(res.body.status).toBe("confirmed");
  });

  it("R4 denies payment exception without commerce.payment.exception", async () => {
    const res = await op("post", "/api/v1/commerce/payments/exception", SUBJECT_OPERATE, {
      orderId: ORDER_COD,
      paymentStatus: "paid",
      reason: "should fail permission",
    }).expect(403);
    expect(res.body.code).toBe("permission_denied");
  });

  it("R4 denies reconcile without commerce.payment.operate", async () => {
    const res = await op("post", "/api/v1/commerce/payments/reconcile", SUBJECT_EXCEPTION, {
      orderId: ORDER_COD,
      markPaid: true,
      reason: "should fail permission",
    }).expect(403);
    expect(res.body.code).toBe("permission_denied");
  });

  it("R4 records audited exception with before/after state and no secrets", async () => {
    const res = await op("post", "/api/v1/commerce/payments/exception", SUBJECT_EXCEPTION, {
      orderId: ORDER_COD,
      paymentStatus: "paid",
      reason: "Break-glass INT01R verification",
    }).expect(200);
    expect(res.body.exception).toBe(true);
    const audit = await admin.query<{ payload: Record<string, unknown> }>(
      `SELECT payload FROM audit_events
        WHERE tenant_id=$1::uuid AND action='commerce.payment.exception_applied'
          AND object_id=$2::uuid
        ORDER BY occurred_at DESC LIMIT 1`,
      [TENANT_A, ORDER_COD],
    );
    const payload = audit.rows[0]?.payload;
    expect(payload?.beforePaymentStatus).toBeDefined();
    expect(payload?.afterPaymentStatus).toBe("paid");
    expect(payload?.reason).toBe("Break-glass INT01R verification");
    expect(JSON.stringify(payload)).not.toMatch(/sk_|whsec_|api_secret/i);
  });
});