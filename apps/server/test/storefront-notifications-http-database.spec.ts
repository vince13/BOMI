import { createHash, createHmac, randomBytes } from "node:crypto";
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
const hashSecretConfigured = Boolean(process.env.NOTIFICATION_RECIPIENT_HASH_SECRET?.trim());
const describeNotifications =
  connectionString && keyConfigured && hashSecretConfigured ? describe : describe.skip;

const TENANT_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_A = "11111111-1111-4111-8111-111111111111";
const BUSINESS_A = "a2000000-0000-4000-8000-000000000001";
const BRANCH_A = "a3000000-0000-4000-8000-000000000001";
const SF_A1 = "a5000000-0000-4000-8000-000000000001";
const SF_A2 = "a5000000-0000-4000-8000-000000000002";
const STATE = "ab000000-0000-4000-8000-000000000001";
const LGA = "ac000000-0000-4000-8000-000000000001";
const LOCALITY = "ad000000-0000-4000-8000-000000000001";
const POLICY_PRIVACY = "ba000000-0000-4000-8000-000000000001";
const SUBJECT_A = "44444444-4444-4444-8444-444444444444";
const NO_PERM_USER = "c2000000-0000-4000-8000-000000000002";
const NO_PERM_SUBJECT = "77777777-7777-4777-8777-777777777777";
const CUSTOMER_ID = "ca000000-0000-4000-8000-000000000301";
const CUSTOMER_EMAIL = "notify.http.customer@example.test";
const JWT_SECRET = "storefront-notifications-jwt-secret";
const JWT_ISSUER = "https://project-ref.supabase.co/auth/v1";
const JWT_AUDIENCE = "authenticated";
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;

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

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function signedHeaders(
  credential: Credential,
  method: "GET" | "POST",
  path: string,
  body: unknown,
) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = randomBytes(16).toString("hex");
  const canonical = canonicalRequest({
    method,
    path,
    timestamp,
    nonce,
    body: body ?? null,
  });
  return {
    "x-storefront-key": credential.keyPrefix,
    "x-storefront-timestamp": timestamp,
    "x-storefront-nonce": nonce,
    "x-storefront-signature": signRequest(credential.secret, canonical),
    "x-forwarded-for": `203.0.113.${Math.floor(Math.random() * 100) + 50}`,
  };
}

describeNotifications("SC-NOT notification HTTP API, opt-out and order integration", () => {
  let app: INestApplication;
  let admin: pg.Client;
  const oldEnv = { ...process.env };

  let credentialA1: Credential;
  let credentialA2: Credential;
  let variantId: string;
  let productId: string;
  let priceListId: string;
  let orderSequence = 0;

  function op(
    method: "get" | "post" | "put",
    path: string,
    tenant: string,
    subject: string,
    body?: unknown,
  ) {
    const req = request(app.getHttpServer())
      [method](path)
      .set("authorization", `Bearer ${token(subject)}`)
      .set("x-tenant-id", tenant);
    return body === undefined ? req : req.send(body as object);
  }

  function publicReq(
    credential: Credential,
    method: "GET" | "POST",
    path: string,
    options: { body?: unknown; headers?: Record<string, string> } = {},
  ) {
    const headers = signedHeaders(credential, method, path, options.body ?? null);
    const req =
      method === "GET"
        ? request(app.getHttpServer()).get(path)
        : request(app.getHttpServer()).post(path);
    for (const [key, value] of Object.entries(headers)) req.set(key, value);
    for (const [key, value] of Object.entries(options.headers ?? {})) req.set(key, value);
    return options.body === undefined ? req : req.send(options.body as object);
  }

  async function placeNotificationOrder(): Promise<{ reference: string }> {
    const quote = await publicReq(credentialA1, "POST", "/api/v1/storefront/quotes", {
      body: {
        items: [{ productId, variantId, quantity: 1 }],
        fulfilment: {
          method: "delivery",
          address: {
            recipientName: "Notification Tester",
            phone: "08000000042",
            line1: "42 Notification Street",
            stateId: STATE,
            lgaId: LGA,
            localityId: LOCALITY,
          },
        },
      },
    }).expect(201);
    orderSequence += 1;
    const order = await publicReq(credentialA1, "POST", "/api/v1/storefront/orders", {
      body: {
        quoteId: quote.body.id as string,
        customer: {
          fullName: "Notification Tester",
          phone: "08000000042",
          email: CUSTOMER_EMAIL,
        },
        consents: [{ policyVersionId: POLICY_PRIVACY, consentType: "privacy", granted: true }],
      },
      headers: { "idempotency-key": `scnot-http-${STAMP}-${orderSequence}` },
    }).expect(201);
    return { reference: order.body.reference as string };
  }

  beforeAll(async () => {
    admin = new pg.Client({ connectionString });
    await admin.connect();
    await admin.query("UPDATE user_accounts SET supabase_user_id=$2::uuid WHERE id=$1::uuid", [
      USER_A,
      SUBJECT_A,
    ]);
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status)
       VALUES ($1::uuid, $2::uuid, 'active')
       ON CONFLICT (id) DO UPDATE SET supabase_user_id=EXCLUDED.supabase_user_id, status='active'`,
      [NO_PERM_USER, NO_PERM_SUBJECT],
    );
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status)
       VALUES ($1::uuid, $2::uuid, 'active')
       ON CONFLICT (tenant_id, user_account_id) DO UPDATE SET status='active'`,
      [TENANT_A, NO_PERM_USER],
    );
    await admin.query("SELECT set_config('bomi.tenant_id',$1,false)", [TENANT_A]);
    await admin.query(
      `INSERT INTO commerce_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       SELECT $1::uuid, $2::uuid, p.id, 'tenant', NULL, 'active', $2::uuid
         FROM permissions p
        WHERE p.code IN ('commerce.notification.read','commerce.notification.operate')
          AND NOT EXISTS (
            SELECT 1 FROM commerce_permission_grants g
             WHERE g.tenant_id=$1::uuid AND g.actor_user_account_id=$2::uuid
               AND g.permission_id=p.id AND g.scope_type='tenant' AND g.status='active'
          )`,
      [TENANT_A, USER_A],
    );
    await admin.query("SELECT set_config('bomi.tenant_id','',false)");
    await admin.query(
      `INSERT INTO commerce_customers (id,tenant_id,business_id,full_name,email,phone,status)
       VALUES ($1::uuid,$2::uuid,$3::uuid,'Notification HTTP Customer',$4,'08000000043','guest')
       ON CONFLICT (id) DO NOTHING`,
      [CUSTOMER_ID, TENANT_A, BUSINESS_A, CUSTOMER_EMAIL],
    );
    await admin.query(
      `INSERT INTO commerce_customer_storefronts (tenant_id,customer_id,storefront_id,status)
       VALUES ($1::uuid,$2::uuid,$3::uuid,'active')
       ON CONFLICT (customer_id,storefront_id) DO UPDATE SET status='active'`,
      [TENANT_A, CUSTOMER_ID, SF_A1],
    );

    priceListId = (
      await admin.query<{ id: string }>(
        "SELECT id FROM commerce_price_lists WHERE tenant_id=$1::uuid AND business_id=$2::uuid LIMIT 1",
        [TENANT_A, BUSINESS_A],
      )
    ).rows[0]!.id;
    productId = (
      await admin.query<{ id: string }>(
        `INSERT INTO commerce_products
           (tenant_id,business_id,slug,name,description,product_type,status,attributes,created_by)
         VALUES ($1::uuid,$2::uuid,$3,'SC-NOT Dish','Notification fixture','menu_item','active','{}'::jsonb,$4::uuid)
         RETURNING id`,
        [TENANT_A, BUSINESS_A, `scnot-dish-${STAMP}`, USER_A],
      )
    ).rows[0]!.id;
    variantId = (
      await admin.query<{ id: string }>(
        `INSERT INTO commerce_product_variants (tenant_id,product_id,sku,name,option_values,position,status)
         VALUES ($1::uuid,$2::uuid,$3,'Standard','{}'::jsonb,0,'active') RETURNING id`,
        [TENANT_A, productId, `SCNOT-${STAMP}`],
      )
    ).rows[0]!.id;
    await admin.query(
      `INSERT INTO commerce_prices (tenant_id,price_list_id,variant_id,amount_minor)
       VALUES ($1::uuid,$2::uuid,$3::uuid,100000)
       ON CONFLICT (price_list_id,variant_id) DO UPDATE SET amount_minor=100000`,
      [TENANT_A, priceListId, variantId],
    );
    await admin.query(
      `INSERT INTO commerce_availability (tenant_id,variant_id,availability_status,quantity)
       VALUES ($1::uuid,$2::uuid,'in_stock',100)
       ON CONFLICT (variant_id,(COALESCE(location_id,'00000000-0000-0000-0000-000000000000'::uuid)))
       DO UPDATE SET quantity=100, availability_status='in_stock'`,
      [TENANT_A, variantId],
    );
    await admin.query(
      `INSERT INTO commerce_storefront_catalogue (tenant_id,storefront_id,product_id,price_list_id,status,published_at)
       VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,'published',now())
       ON CONFLICT (storefront_id,product_id)
       DO UPDATE SET status='published', price_list_id=EXCLUDED.price_list_id, withdrawn_at=NULL`,
      [TENANT_A, SF_A1, productId, priceListId],
    );

    const issueCredential = async (storefrontId: string): Promise<Credential> => {
      const keyPrefix = generateCredentialKeyPrefix();
      const secret = randomBytes(32).toString("base64url");
      const encrypted = encryptSigningSecret(secret, 1);
      await admin.query(
        `INSERT INTO commerce_storefront_credentials
           (tenant_id,storefront_id,name,key_prefix,secret_hash,signing_ciphertext,signing_iv,signing_tag,key_version,created_by)
         VALUES ($1::uuid,$2::uuid,$3,$4,$5,$6,$7,$8,1,$9::uuid)`,
        [
          TENANT_A,
          storefrontId,
          `scnot-${STAMP}-${randomBytes(3).toString("hex")}`,
          keyPrefix,
          hashSecret(secret),
          encrypted.ciphertext,
          encrypted.iv,
          encrypted.tag,
          USER_A,
        ],
      );
      return { keyPrefix, secret };
    };
    credentialA1 = await issueCredential(SF_A1);
    credentialA2 = await issueCredential(SF_A2);

    process.env.DATABASE_URL_APP = appConnectionString;
    process.env.DATABASE_URL = appConnectionString;
    process.env.SUPABASE_JWT_SECRET = JWT_SECRET;
    process.env.SUPABASE_JWT_ISSUER = JWT_ISSUER;
    process.env.SUPABASE_JWT_AUDIENCE = JWT_AUDIENCE;
    process.env.STOREFRONT_TRUSTED_PROXY_CIDRS = "127.0.0.1/32,::1/128";
    delete process.env.DATABASE_URL_NOTIFICATION_WORKER;
    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app?.close().catch(() => undefined);
    await admin?.end().catch(() => undefined);
    process.env = oldEnv;
  });

  it("exposes read-only built-in templates and enforces notification permissions", async () => {
    const templates = await op("get", "/api/v1/commerce/notifications/templates", TENANT_A, SUBJECT_A).expect(200);
    expect(Array.isArray(templates.body)).toBe(true);
    expect(templates.body).toHaveLength(16);
    expect(
      templates.body.every(
        (entry: Record<string, unknown>) =>
          entry.version === "1" &&
          (entry.channel === "email" || entry.channel === "sms") &&
          typeof entry.code === "string" &&
          typeof entry.eventCode === "string" &&
          typeof entry.sampleSubject === "string" &&
          typeof entry.preview === "string",
      ),
    ).toBe(true);

    const denied = await op(
      "get",
      `/api/v1/commerce/notifications/settings?storefrontId=${SF_A1}`,
      TENANT_A,
      NO_PERM_SUBJECT,
    ).expect(403);
    expect(denied.body.code).toBe("permission_denied");

    const writeDenied = await op(
      "put",
      "/api/v1/commerce/notifications/settings",
      TENANT_A,
      NO_PERM_SUBJECT,
      { storefrontId: SF_A1, enabled: true, emailEnabled: true, smsEnabled: false },
    ).expect(403);
    expect(writeDenied.body.code).toBe("permission_denied");
  });

  it("validates and persists notification settings with safe runtime flags", async () => {
    await admin.query(
      "DELETE FROM commerce_notification_settings WHERE tenant_id=$1::uuid AND storefront_id=$2::uuid",
      [TENANT_A, SF_A1],
    );
    const initial = await op(
      "get",
      `/api/v1/commerce/notifications/settings?storefrontId=${SF_A1}`,
      TENANT_A,
      SUBJECT_A,
    ).expect(200);
    expect(initial.body).toMatchObject({
      storefrontId: SF_A1,
      enabled: false,
      emailEnabled: true,
      smsEnabled: false,
      providerMode: "mock",
      workerConfigured: false,
      recipientHashConfigured: true,
    });

    const unknownField = await op(
      "put",
      "/api/v1/commerce/notifications/settings",
      TENANT_A,
      SUBJECT_A,
      { storefrontId: SF_A1, enabled: true, emailEnabled: true, smsEnabled: false, extra: 1 },
    ).expect(400);
    expect(unknownField.status).toBe(400);

    const noChannels = await op(
      "put",
      "/api/v1/commerce/notifications/settings",
      TENANT_A,
      SUBJECT_A,
      { storefrontId: SF_A1, enabled: true, emailEnabled: false, smsEnabled: false },
    ).expect(400);
    expect(noChannels.body.code).toBe("notification_setting_invalid");

    const enabled = await op(
      "put",
      "/api/v1/commerce/notifications/settings",
      TENANT_A,
      SUBJECT_A,
      { storefrontId: SF_A1, enabled: true, emailEnabled: true, smsEnabled: false },
    ).expect(200);
    expect(enabled.body).toMatchObject({
      storefrontId: SF_A1,
      enabled: true,
      emailEnabled: true,
      smsEnabled: false,
      providerMode: "mock",
      workerConfigured: false,
      recipientHashConfigured: true,
    });

    const reRead = await op(
      "get",
      `/api/v1/commerce/notifications/settings?storefrontId=${SF_A1}`,
      TENANT_A,
      SUBJECT_A,
    ).expect(200);
    expect(reRead.body).toMatchObject({
      storefrontId: SF_A1,
      enabled: true,
      emailEnabled: true,
      smsEnabled: false,
    });
  });

  it("places an order with notification intent recorded atomically and masks recipients", async () => {
    await op(
      "put",
      "/api/v1/commerce/notifications/settings",
      TENANT_A,
      SUBJECT_A,
      { storefrontId: SF_A1, enabled: true, emailEnabled: true, smsEnabled: false },
    ).expect(200);

    const placed = await placeNotificationOrder();
    expect(placed.reference).toMatch(/^ORD-[A-F0-9]{8,16}$/);

    const listed = await op(
      "get",
      `/api/v1/commerce/notifications?storefrontId=${SF_A1}&orderReference=${placed.reference}`,
      TENANT_A,
      SUBJECT_A,
    ).expect(200);
    expect(listed.body).toHaveLength(1);
    const summary = listed.body[0] as Record<string, unknown>;
    expect(summary).toMatchObject({
      storefrontId: SF_A1,
      orderReference: placed.reference,
      eventCode: "order_placed",
      channel: "email",
      status: "queued",
      recipientMasked: "n***@example.test",
      templateCode: "order_status_email_v1",
      templateVersion: "1",
      attemptCount: 0,
      maxAttempts: 5,
      requeueCount: 0,
    });
    expect(JSON.stringify(listed.body)).not.toContain(CUSTOMER_EMAIL);
    expect(JSON.stringify(listed.body)).not.toContain("08000000043");

    const rawInTable = await admin.query<{ count: string }>(
      `SELECT count(*)::int AS count FROM commerce_notifications
        WHERE id=$1::uuid AND row_to_json(commerce_notifications)::text ILIKE $2`,
      [summary.id, `%${CUSTOMER_EMAIL}%`],
    );
    expect(Number(rawInTable.rows[0]!.count)).toBe(0);

    const detail = await op(
      "get",
      `/api/v1/commerce/notifications/${summary.id as string}`,
      TENANT_A,
      SUBJECT_A,
    ).expect(200);
    expect(detail.body).toMatchObject({ id: summary.id, status: "queued" });
    expect(Array.isArray(detail.body.attempts)).toBe(true);
    expect(detail.body.attempts).toHaveLength(0);
    expect(typeof detail.body.customerId).toBe("string");

    const cancelled = await op(
      "post",
      `/api/v1/commerce/notifications/${summary.id as string}/cancel`,
      TENANT_A,
      SUBJECT_A,
    ).expect(200);
    expect(cancelled.body).toMatchObject({ id: summary.id, status: "cancelled" });
    const notRetryable = await op(
      "post",
      `/api/v1/commerce/notifications/${summary.id as string}/retry`,
      TENANT_A,
      SUBJECT_A,
    ).expect(409);
    expect(notRetryable.body.code).toBe("notification_not_retryable");
    const notCancellable = await op(
      "post",
      `/api/v1/commerce/notifications/${summary.id as string}/cancel`,
      TENANT_A,
      SUBJECT_A,
    ).expect(409);
    expect(notCancellable.body.code).toBe("notification_not_cancellable");

    const second = await placeNotificationOrder();
    const secondList = await op(
      "get",
      `/api/v1/commerce/notifications?storefrontId=${SF_A1}&orderReference=${second.reference}`,
      TENANT_A,
      SUBJECT_A,
    ).expect(200);
    const secondId = secondList.body[0].id as string;
    await admin.query(
      `UPDATE commerce_notifications
          SET status='failed', attempt_count=5, failed_at=now(), safe_error_code='mock_permanent_failure'
        WHERE id=$1::uuid`,
      [secondId],
    );
    const retried = await op(
      "post",
      `/api/v1/commerce/notifications/${secondId}/retry`,
      TENANT_A,
      SUBJECT_A,
    ).expect(200);
    expect(retried.body).toMatchObject({
      id: secondId,
      status: "retry_scheduled",
      attemptCount: 0,
      requeueCount: 1,
    });
  });

  it("manages transactional preferences and manual suppressions without storing raw recipients", async () => {
    const preference = await op(
      "put",
      "/api/v1/commerce/notifications/preferences",
      TENANT_A,
      SUBJECT_A,
      {
        storefrontId: SF_A1,
        customerId: CUSTOMER_ID,
        channel: "email",
        category: "order_status",
        optedOut: true,
      },
    ).expect(200);
    expect(preference.body).toMatchObject({
      storefrontId: SF_A1,
      customerId: CUSTOMER_ID,
      channel: "email",
      category: "order_status",
      optedOut: true,
      source: "operator",
    });

    const preferences = await op(
      "get",
      `/api/v1/commerce/notifications/preferences?storefrontId=${SF_A1}&customerId=${CUSTOMER_ID}`,
      TENANT_A,
      SUBJECT_A,
    ).expect(200);
    expect(preferences.body).toHaveLength(1);
    expect(preferences.body[0]).toMatchObject({ channel: "email", optedOut: true });
    expect(JSON.stringify(preferences.body)).not.toContain(CUSTOMER_EMAIL);

    const suppression = await op(
      "post",
      "/api/v1/commerce/notifications/suppressions",
      TENANT_A,
      SUBJECT_A,
      { storefrontId: SF_A1, channel: "email", recipient: "blocked.recipient@example.test" },
    ).expect(201);
    expect(suppression.body).toMatchObject({
      channel: "email",
      recipientMasked: "b***@example.test",
      reason: "manual",
      status: "active",
    });
    expect(suppression.body.id).toBeTruthy();
    expect(JSON.stringify(suppression.body)).not.toContain("blocked.recipient");
    const suppressionId = suppression.body.id as string;

    const duplicate = await op(
      "post",
      "/api/v1/commerce/notifications/suppressions",
      TENANT_A,
      SUBJECT_A,
      { storefrontId: SF_A1, channel: "email", recipient: "blocked.recipient@example.test" },
    ).expect(201);
    expect(duplicate.body.id).toBe(suppressionId);

    const stored = await admin.query<{ count: string; hashes: number }>(
      `SELECT count(*)::int AS count,
              count(*) FILTER (WHERE recipient_hash ~ '^[a-f0-9]{64}$')::int AS hashes
         FROM commerce_notification_suppressions
        WHERE tenant_id=$1::uuid AND id=$2::uuid`,
      [TENANT_A, suppressionId],
    );
    expect(Number(stored.rows[0]!.count)).toBe(1);
    expect(Number(stored.rows[0]!.hashes)).toBe(1);
    const rawHash = await admin.query<{ count: string }>(
      `SELECT count(*)::int AS count FROM commerce_notification_suppressions
        WHERE row_to_json(commerce_notification_suppressions)::text ILIKE '%blocked.recipient%'`,
    );
    expect(Number(rawHash.rows[0]!.count)).toBe(0);

    const listed = await op(
      "get",
      `/api/v1/commerce/notifications/suppressions?storefrontId=${SF_A1}&status=active`,
      TENANT_A,
      SUBJECT_A,
    ).expect(200);
    expect(listed.body.some((row: { id: string }) => row.id === suppressionId)).toBe(true);

    const invalidReason = await op(
      "post",
      "/api/v1/commerce/notifications/suppressions",
      TENANT_A,
      SUBJECT_A,
      {
        storefrontId: SF_A1,
        channel: "email",
        recipient: "blocked.recipient@example.test",
        reason: "complaint",
      },
    ).expect(400);
    expect(invalidReason.status).toBe(400);

    const revoked = await op(
      "post",
      `/api/v1/commerce/notifications/suppressions/${suppressionId}/revoke`,
      TENANT_A,
      SUBJECT_A,
      { storefrontId: SF_A1 },
    ).expect(200);
    expect(revoked.body).toMatchObject({ id: suppressionId, status: "revoked" });
    const revokeAgain = await op(
      "post",
      `/api/v1/commerce/notifications/suppressions/${suppressionId}/revoke`,
      TENANT_A,
      SUBJECT_A,
      { storefrontId: SF_A1 },
    ).expect(409);
    expect(revokeAgain.body.code).toBe("notification_suppression_not_active");

    const denied = await op(
      "post",
      "/api/v1/commerce/notifications/suppressions",
      TENANT_A,
      NO_PERM_SUBJECT,
      { storefrontId: SF_A1, channel: "email", recipient: "other@example.test" },
    ).expect(403);
    expect(denied.body.code).toBe("permission_denied");
  });

  it("applies storefront-bound single-use opt-out tokens and never stores raw tokens", async () => {
    const validToken = randomBytes(32).toString("base64url");
    const expiredToken = randomBytes(32).toString("base64url");
    const otherStorefrontToken = randomBytes(32).toString("base64url");

    const insertToken = async (
      rawToken: string,
      storefrontId: string,
      options: { expiresInMs?: number; createdAtOffset?: string } = {},
    ) => {
      await admin.query(
        `INSERT INTO commerce_notification_opt_out_tokens
           (tenant_id,business_id,storefront_id,customer_id,channel,category,purpose,
            token_hash,expires_at,created_at)
         VALUES ($1::uuid,$2::uuid,$3::uuid,$4::uuid,'email','order_status',
                 'order_status_opt_out',$5,
                 now() + ($6 || ' milliseconds')::interval,
                 now() + ($7 || ' milliseconds')::interval)`,
        [
          TENANT_A,
          BUSINESS_A,
          storefrontId,
          CUSTOMER_ID,
          sha256Hex(rawToken),
          String(options.expiresInMs ?? 86_400_000),
          options.createdAtOffset ?? "-1000",
        ],
      );
    };
    await insertToken(validToken, SF_A1);
    await insertToken(expiredToken, SF_A1, { createdAtOffset: "-172800000", expiresInMs: -86_400_000 });
    await insertToken(otherStorefrontToken, SF_A2);

    const optedOut = await publicReq(credentialA1, "POST", "/api/v1/storefront/notifications/opt-out", {
      body: { token: validToken },
    }).expect(200);
    expect(optedOut.body).toEqual({ result: "opted_out", channel: "email" });

    const used = await publicReq(credentialA1, "POST", "/api/v1/storefront/notifications/opt-out", {
      body: { token: validToken },
    }).expect(200);
    expect(used.body).toEqual({ result: "used", channel: "email" });

    const invalid = await publicReq(credentialA1, "POST", "/api/v1/storefront/notifications/opt-out", {
      body: { token: "not-a-real-token" },
    }).expect(200);
    expect(invalid.body).toEqual({ result: "invalid", channel: null });

    const expired = await publicReq(credentialA1, "POST", "/api/v1/storefront/notifications/opt-out", {
      body: { token: expiredToken },
    }).expect(200);
    expect(expired.body).toEqual({ result: "expired", channel: "email" });

    const crossStorefront = await publicReq(
      credentialA1,
      "POST",
      "/api/v1/storefront/notifications/opt-out",
      { body: { token: otherStorefrontToken } },
    ).expect(200);
    expect(crossStorefront.body).toEqual({ result: "invalid", channel: null });

    const missingToken = await publicReq(
      credentialA1,
      "POST",
      "/api/v1/storefront/notifications/opt-out",
      { body: { token: "" } },
    ).expect(400);
    expect(missingToken.status).toBe(400);

    const tokenRow = await admin.query<{ used: boolean; raw: boolean }>(
      `SELECT used_at IS NOT NULL AS used,
              (row_to_json(commerce_notification_opt_out_tokens)::text LIKE $2) AS raw
         FROM commerce_notification_opt_out_tokens
        WHERE token_hash=$1`,
      [sha256Hex(validToken), `%${validToken}%`],
    );
    expect(tokenRow.rows[0]).toEqual({ used: true, raw: false });

    const pref = await admin.query<{ opted_out: boolean; source: string }>(
      `SELECT opted_out, source FROM commerce_notification_preferences
        WHERE tenant_id=$1::uuid AND storefront_id=$2::uuid AND customer_id=$3::uuid
          AND channel='email' AND category='order_status'`,
      [TENANT_A, SF_A1, CUSTOMER_ID],
    );
    expect(pref.rows[0]).toEqual({ opted_out: true, source: "customer_link" });

    const consent = await admin.query<{ granted: boolean }>(
      `SELECT granted FROM commerce_consents
        WHERE tenant_id=$1::uuid AND customer_id=$2::uuid AND storefront_id=$3::uuid
          AND consent_type='privacy' AND granted=false
        ORDER BY accepted_at DESC LIMIT 1`,
      [TENANT_A, CUSTOMER_ID, SF_A1],
    );
    expect(consent.rows[0]?.granted).toBe(false);
  });
});
