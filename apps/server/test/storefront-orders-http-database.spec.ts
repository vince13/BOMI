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
const describeOrders = connectionString && keyConfigured ? describe : describe.skip;

const TENANT_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_A = "11111111-1111-4111-8111-111111111111";
const BUSINESS_A = "a2000000-0000-4000-8000-000000000001";
const BRANCH_A = "a3000000-0000-4000-8000-000000000001";
const SF_A1 = "a5000000-0000-4000-8000-000000000001";
const SF_A2 = "a5000000-0000-4000-8000-000000000002";
const STATE = "ab000000-0000-4000-8000-000000000001";
const LGA = "ac000000-0000-4000-8000-000000000001";
const LOCALITY = "ad000000-0000-4000-8000-000000000001";
const SUBJECT_A = "44444444-4444-4444-8444-444444444444";
const SUBJECT_B = "55555555-5555-4555-8555-555555555555";
const READ_ONLY_USER = "c1000000-0000-4000-8000-000000000001";
const READ_ONLY_SUBJECT = "66666666-6666-4666-8666-666666666666";
const JWT_SECRET = "storefront-orders-jwt-secret";
const JWT_ISSUER = "https://project-ref.supabase.co/auth/v1";
const JWT_AUDIENCE = "authenticated";
const STAMP = Date.now().toString(36);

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
    "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 40) + 120}`,
  };
}

function nextMondayAt(hour: number, zone: "13:00" | "14:00" = "14:00"): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 1);
  while (date.getUTCDay() !== 1) date.setUTCDate(date.getUTCDate() + 1);
  const day = date.toISOString().slice(0, 10);
  return `${day}T${zone}:00+01:00`;
}

describeOrders("SC-ORD order operations, concurrency and tracking security over HTTP", () => {
  let app: INestApplication;
  let admin: pg.Client;
  const oldEnv = { ...process.env };

  let credentialA: Credential;
  let siblingCredential: Credential;
  let variantId: string;
  let productId: string;
  let priceListId: string;
  let zoneId: string;
  let collectionPointId: string;
  let slotId: string;
  let privacyPolicyId: string;
  let orderSequence = 0;

  function op(
    method: "get" | "post",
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
    method: "GET" | "POST",
    path: string,
    credential: Credential,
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

  const address = {
    recipientName: "Order Tester",
    phone: "08000000042",
    line1: "42 Acceptance Street",
    stateId: STATE,
    lgaId: LGA,
    localityId: LOCALITY,
  };

  async function createDeliveryQuote(options: { slot?: boolean } = {}) {
    const response = await publicReq("POST", "/api/v1/storefront/quotes", credentialA, {
      body: {
        items: [{ productId, variantId, quantity: 1 }],
        ...(options.slot
          ? {
              requestedFor: nextMondayAt(14, "14:00"),
              fulfilment: { method: "delivery", zoneId, slotId, address },
            }
          : { fulfilment: { method: "delivery", address } }),
      },
    }).expect(201);
    return response.body as { id: string; totalMinor: number };
  }

  async function createCollectionQuote() {
    const response = await publicReq("POST", "/api/v1/storefront/quotes", credentialA, {
      body: {
        items: [{ productId, variantId, quantity: 1 }],
        fulfilment: { method: "collection", collectionPointId },
      },
    }).expect(201);
    return response.body as { id: string; totalMinor: number };
  }

  function orderBody(quoteId: string) {
    return {
      quoteId,
      customer: {
        fullName: "Order Tester",
        phone: "08000000042",
        email: "orders@example.test",
      },
      consents: [{ policyVersionId: privacyPolicyId, consentType: "privacy", granted: true }],
    };
  }

  async function placeOrder(
    quoteId: string,
    key = `scord-${STAMP}-${++orderSequence}`,
  ): Promise<Record<string, unknown>> {
    const response = await publicReq("POST", "/api/v1/storefront/orders", credentialA, {
      body: orderBody(quoteId),
      headers: { "idempotency-key": key },
    }).expect(201);
    return response.body as Record<string, unknown>;
  }

  beforeAll(async () => {
    admin = new pg.Client({ connectionString });
    await admin.connect();
    await admin.query("UPDATE user_accounts SET supabase_user_id=$2::uuid WHERE id=$1::uuid", [
      USER_A,
      SUBJECT_A,
    ]);
    await admin.query("UPDATE user_accounts SET supabase_user_id=$2::uuid WHERE id=$1::uuid", [
      "22222222-2222-4222-8222-222222222222",
      SUBJECT_B,
    ]);
    await admin.query(
      `INSERT INTO user_accounts (id, supabase_user_id, status)
       VALUES ($1::uuid, $2::uuid, 'active')
       ON CONFLICT (id) DO UPDATE SET supabase_user_id=EXCLUDED.supabase_user_id, status='active'`,
      [READ_ONLY_USER, READ_ONLY_SUBJECT],
    );
    await admin.query(
      `INSERT INTO tenant_memberships (tenant_id, user_account_id, status)
       VALUES ($1::uuid, $2::uuid, 'active')
       ON CONFLICT (tenant_id, user_account_id) DO UPDATE SET status='active'`,
      [TENANT_A, READ_ONLY_USER],
    );
    await admin.query("SELECT set_config('bomi.tenant_id',$1,false)", [TENANT_A]);
    await admin.query(
      `INSERT INTO commerce_permission_grants
         (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
       SELECT $1::uuid, $2::uuid, p.id, 'tenant', NULL, 'active', $2::uuid
         FROM permissions p
        WHERE p.code = 'commerce.order.read'
          AND NOT EXISTS (
            SELECT 1 FROM commerce_permission_grants g
             WHERE g.tenant_id=$1::uuid AND g.actor_user_account_id=$2::uuid
               AND g.permission_id=p.id AND g.scope_type='tenant' AND g.status='active'
          )`,
      [TENANT_A, READ_ONLY_USER],
    );
    await admin.query("SELECT set_config('bomi.tenant_id','',false)");

    priceListId = (
      await admin.query<{ id: string }>(
        "SELECT id FROM commerce_price_lists WHERE tenant_id=$1::uuid AND business_id=$2::uuid LIMIT 1",
        [TENANT_A, BUSINESS_A],
      )
    ).rows[0]!.id;
    const createdProduct = await admin.query<{ id: string }>(
      `INSERT INTO commerce_products
         (tenant_id,business_id,slug,name,description,product_type,status,attributes,created_by)
       VALUES ($1::uuid,$2::uuid,$3,'SC-ORD Stock Dish','Concurrency fixture','menu_item','active','{}'::jsonb,$4::uuid)
       RETURNING id`,
      [TENANT_A, BUSINESS_A, `scord-dish-${STAMP}`, USER_A],
    );
    productId = createdProduct.rows[0]!.id;
    const createdVariant = await admin.query<{ id: string }>(
      `INSERT INTO commerce_product_variants (tenant_id,product_id,sku,name,option_values,position,status)
       VALUES ($1::uuid,$2::uuid,$3,'Standard','{}'::jsonb,0,'active') RETURNING id`,
      [TENANT_A, productId, `SCORD-${STAMP}`],
    );
    variantId = createdVariant.rows[0]!.id;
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
    zoneId = (
      await admin.query<{ id: string }>(
        "SELECT id FROM commerce_delivery_zones WHERE tenant_id=$1::uuid AND storefront_id=$2::uuid LIMIT 1",
        [TENANT_A, SF_A1],
      )
    ).rows[0]!.id;
    collectionPointId = (
      await admin.query<{ id: string }>(
        "SELECT id FROM commerce_collection_points WHERE tenant_id=$1::uuid AND storefront_id=$2::uuid LIMIT 1",
        [TENANT_A, SF_A1],
      )
    ).rows[0]!.id;
    slotId = (
      await admin.query<{ id: string }>(
        `INSERT INTO commerce_delivery_slots (tenant_id,zone_id,day_of_week,start_time,end_time,cutoff_minutes,capacity)
         VALUES ($1::uuid,$2::uuid,1,'13:00','16:00',0,1) RETURNING id`,
        [TENANT_A, zoneId],
      )
    ).rows[0]!.id;
    privacyPolicyId = (
      await admin.query<{ id: string }>(
        `SELECT id FROM commerce_policy_versions
          WHERE tenant_id=$1::uuid AND policy_type='privacy' AND status='active'
            AND (business_id IS NULL OR business_id=$2::uuid)
          ORDER BY effective_at DESC LIMIT 1`,
        [TENANT_A, BUSINESS_A],
      )
    ).rows[0]!.id;

    const insertCredential = async (storefrontId: string) => {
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
          `scord-${STAMP}-${randomBytes(3).toString("hex")}`,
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
    credentialA = await insertCredential(SF_A1);
    siblingCredential = await insertCredential(SF_A2);

    process.env.DATABASE_URL_APP = appConnectionString;
    process.env.DATABASE_URL = appConnectionString;
    process.env.SUPABASE_JWT_SECRET = JWT_SECRET;
    process.env.SUPABASE_JWT_ISSUER = JWT_ISSUER;
    process.env.SUPABASE_JWT_AUDIENCE = JWT_AUDIENCE;
    process.env.STOREFRONT_TRUSTED_PROXY_CIDRS = "127.0.0.1/32,::1/128";
    app = await createServer();
    await app.init();
  });

  afterAll(async () => {
    await app?.close().catch(() => undefined);
    await admin?.end().catch(() => undefined);
    process.env = oldEnv;
  });

  it("enforces the lifecycle state machine and column-safe operator detail", async () => {
    const quote = await createDeliveryQuote();
    const created = await placeOrder(quote.id);
    expect(created.id).toBeUndefined();
    const found = await op(
      "get",
      `/api/v1/commerce/orders?q=${encodeURIComponent(created.reference as string)}&status=pending&storefrontId=${SF_A1}&branchId=${BRANCH_A}&fulfilmentMethod=delivery&fromDate=2020-01-01&toDate=2099-12-31`,
      TENANT_A,
      SUBJECT_A,
    ).expect(200);
    expect(found.body).toHaveLength(1);
    const orderId = found.body[0].id as string;
    expect(found.body[0].storefrontName).toBe("Store A One");
    expect(found.body[0].branchName).toBe("Branch A");
    expect(found.body[0].assignedUserAccountId).toBeNull();

    const future = await op(
      "get",
      "/api/v1/commerce/orders?fromDate=2099-01-01",
      TENANT_A,
      SUBJECT_A,
    ).expect(200);
    expect(future.body.some((row: { id: string }) => row.id === orderId)).toBe(false);

    await op("post", `/api/v1/commerce/orders/${orderId}/status`, TENANT_A, SUBJECT_A, {
      status: "ready",
    }).expect(409);
    const confirmed = await op(
      "post",
      `/api/v1/commerce/orders/${orderId}/status`,
      TENANT_A,
      SUBJECT_A,
      { status: "confirmed", reason: "kitchen accepted" },
    ).expect(200);
    expect(confirmed.body.status).toBe("confirmed");
    expect(confirmed.body.allowedTransitions).toEqual(
      expect.arrayContaining(["preparing", "cancelled"]),
    );
    const event = confirmed.body.events.find(
      (entry: { eventType: string }) => entry.eventType === "status_confirmed",
    );
    expect(event).toMatchObject({
      fromStatus: "pending",
      toStatus: "confirmed",
      reason: "kitchen accepted",
      actorType: "operator",
    });

    await op("post", `/api/v1/commerce/orders/${orderId}/status`, TENANT_A, SUBJECT_A, {
      status: "preparing",
    }).expect(200);
    await op("post", `/api/v1/commerce/orders/${orderId}/status`, TENANT_A, SUBJECT_A, {
      status: "ready",
    }).expect(200);
    await op("post", `/api/v1/commerce/orders/${orderId}/status`, TENANT_A, SUBJECT_A, {
      status: "completed",
    }).expect(409);
    await op("post", `/api/v1/commerce/orders/${orderId}/status`, TENANT_A, SUBJECT_A, {
      status: "out_for_delivery",
    }).expect(200);
    const completed = await op(
      "post",
      `/api/v1/commerce/orders/${orderId}/status`,
      TENANT_A,
      SUBJECT_A,
      { status: "completed" },
    ).expect(200);
    expect(completed.body.status).toBe("completed");
    expect(completed.body.allowedTransitions).toEqual([]);

    const collectionQuote = await createCollectionQuote();
    const collectionOrder = await placeOrder(collectionQuote.id);
    const collectionFound = await op(
      "get",
      `/api/v1/commerce/orders?q=${encodeURIComponent(collectionOrder.reference as string)}`,
      TENANT_A,
      SUBJECT_A,
    ).expect(200);
    const collectionId = collectionFound.body[0].id as string;
    await op("post", `/api/v1/commerce/orders/${collectionId}/status`, TENANT_A, SUBJECT_A, {
      status: "confirmed",
    }).expect(200);
    await op("post", `/api/v1/commerce/orders/${collectionId}/status`, TENANT_A, SUBJECT_A, {
      status: "preparing",
    }).expect(200);
    await op("post", `/api/v1/commerce/orders/${collectionId}/status`, TENANT_A, SUBJECT_A, {
      status: "ready",
    }).expect(200);
    await op("post", `/api/v1/commerce/orders/${collectionId}/status`, TENANT_A, SUBJECT_A, {
      status: "out_for_delivery",
    }).expect(409);
    await op("post", `/api/v1/commerce/orders/${collectionId}/status`, TENANT_A, SUBJECT_A, {
      status: "completed",
    }).expect(200);
  });

  it("serializes concurrent attempts for the last stock item and last delivery slot", async () => {
    await admin.query(
      `UPDATE commerce_availability AS availability
          SET quantity = (
            SELECT COALESCE(sum(line.quantity), 0)::int + 1
              FROM commerce_order_lines AS line
              JOIN commerce_orders AS customer_order
                ON customer_order.id = line.order_id
               AND customer_order.tenant_id = line.tenant_id
             WHERE line.tenant_id = $2::uuid
               AND line.variant_id = $1::uuid
               AND customer_order.status NOT IN ('cancelled', 'rejected')
          )
        WHERE availability.variant_id=$1::uuid`,
      [variantId, TENANT_A],
    );
    const quoteOne = await createCollectionQuote();
    const quoteTwo = await createCollectionQuote();
    const [first, second] = await Promise.all([
      publicReq("POST", "/api/v1/storefront/orders", credentialA, {
        body: orderBody(quoteOne.id),
        headers: { "idempotency-key": `scord-stock-${STAMP}-1` },
      }),
      publicReq("POST", "/api/v1/storefront/orders", credentialA, {
        body: orderBody(quoteTwo.id),
        headers: { "idempotency-key": `scord-stock-${STAMP}-2` },
      }),
    ]);
    expect([first.status, second.status].sort()).toEqual([201, 409]);
    const failed = first.status === 409 ? first : second;
    expect(failed.body.code).toBe("item_unavailable");

    await admin.query("UPDATE commerce_availability SET quantity=NULL WHERE variant_id=$1::uuid", [
      variantId,
    ]);
    const requestedFor = nextMondayAt(14, "14:00");
    const makeSlotQuote = async () => {
      const response = await publicReq("POST", "/api/v1/storefront/quotes", credentialA, {
        body: {
          items: [{ productId, variantId, quantity: 1 }],
          requestedFor,
          fulfilment: { method: "delivery", zoneId, slotId, address },
        },
      }).expect(201);
      return response.body.id as string;
    };
    const slotQuoteOne = await makeSlotQuote();
    const slotQuoteTwo = await makeSlotQuote();
    const [slotFirst, slotSecond] = await Promise.all([
      publicReq("POST", "/api/v1/storefront/orders", credentialA, {
        body: orderBody(slotQuoteOne),
        headers: { "idempotency-key": `scord-slot-${STAMP}-1` },
      }),
      publicReq("POST", "/api/v1/storefront/orders", credentialA, {
        body: orderBody(slotQuoteTwo),
        headers: { "idempotency-key": `scord-slot-${STAMP}-2` },
      }),
    ]);
    expect([slotFirst.status, slotSecond.status].sort()).toEqual([201, 409]);
    const slotFailed = slotFirst.status === 409 ? slotFirst : slotSecond;
    expect(slotFailed.body.code).toBe("slot_full");
  });

  it("handles concurrent idempotent retries without duplicate orders or events", async () => {
    const quote = await createCollectionQuote();
    const key = `scord-idem-${STAMP}`;
    const [first, second] = await Promise.all([
      publicReq("POST", "/api/v1/storefront/orders", credentialA, {
        body: orderBody(quote.id),
        headers: { "idempotency-key": key },
      }),
      publicReq("POST", "/api/v1/storefront/orders", credentialA, {
        body: orderBody(quote.id),
        headers: { "idempotency-key": key },
      }),
    ]);
    expect([first.status, second.status]).toEqual([201, 201]);
    expect(first.body.reference).toBe(second.body.reference);
    const tokens = [first.body.guestAccessToken, second.body.guestAccessToken].filter(Boolean);
    expect(tokens).toHaveLength(1);
    expect(
      [first.body.idempotentReplay, second.body.idempotentReplay].filter(Boolean),
    ).toHaveLength(1);

    const stored = await admin.query<{ orders: number; events: number }>(
      `SELECT
         (SELECT count(*)::int FROM commerce_orders WHERE storefront_id=$1::uuid AND idempotency_key=$2) AS orders,
         (SELECT count(*)::int FROM commerce_order_events e
            JOIN commerce_orders o ON o.id=e.order_id AND o.tenant_id=e.tenant_id
           WHERE o.storefront_id=$1::uuid AND o.idempotency_key=$2 AND e.event_type='order_placed') AS events`,
      [SF_A1, key],
    );
    expect(stored.rows[0]).toEqual({ orders: 1, events: 1 });

    const conflict = await publicReq("POST", "/api/v1/storefront/orders", credentialA, {
      body: {
        ...orderBody(quote.id),
        customer: { fullName: "Other Guest", phone: "08000000099" },
      },
      headers: { "idempotency-key": key },
    }).expect(409);
    expect(conflict.body.code).toBe("idempotency_conflict");

    const reused = await publicReq("POST", "/api/v1/storefront/orders", credentialA, {
      body: orderBody(quote.id),
      headers: { "idempotency-key": `${key}-other` },
    }).expect(409);
    expect(reused.body.code).toBe("quote_expired");
  });

  it("serializes duplicate operator actions and cancellation races with one event", async () => {
    const quoteOne = await createCollectionQuote();
    const orderOne = await placeOrder(quoteOne.id);
    const foundOne = await op(
      "get",
      `/api/v1/commerce/orders?q=${encodeURIComponent(orderOne.reference as string)}`,
      TENANT_A,
      SUBJECT_A,
    ).expect(200);
    const orderId = foundOne.body[0].id as string;
    const [confirmA, confirmB] = await Promise.all([
      op("post", `/api/v1/commerce/orders/${orderId}/status`, TENANT_A, SUBJECT_A, {
        status: "confirmed",
      }),
      op("post", `/api/v1/commerce/orders/${orderId}/status`, TENANT_A, SUBJECT_A, {
        status: "confirmed",
      }),
    ]);
    expect([confirmA.status, confirmB.status].sort()).toEqual([200, 409]);
    const confirmedEvents = await admin.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM commerce_order_events WHERE order_id=$1::uuid AND event_type='status_confirmed'",
      [orderId],
    );
    expect(confirmedEvents.rows[0]?.count).toBe(1);

    const quoteTwo = await createCollectionQuote();
    const orderTwo = await placeOrder(quoteTwo.id);
    const foundTwo = await op(
      "get",
      `/api/v1/commerce/orders?q=${encodeURIComponent(orderTwo.reference as string)}`,
      TENANT_A,
      SUBJECT_A,
    ).expect(200);
    const cancelId = foundTwo.body[0].id as string;
    const [cancelA, cancelB] = await Promise.all([
      op("post", `/api/v1/commerce/orders/${cancelId}/status`, TENANT_A, SUBJECT_A, {
        status: "cancelled",
        reason: "customer changed mind",
      }),
      op("post", `/api/v1/commerce/orders/${cancelId}/status`, TENANT_A, SUBJECT_A, {
        status: "cancelled",
      }),
    ]);
    expect([cancelA.status, cancelB.status].sort()).toEqual([200, 409]);
    const cancelEvents = await admin.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM commerce_order_events WHERE order_id=$1::uuid AND event_type='status_cancelled'",
      [cancelId],
    );
    expect(cancelEvents.rows[0]?.count).toBe(1);
  });

  it("protects guest tracking, enforces permissions and supports operator assignment", async () => {
    const quote = await createCollectionQuote();
    const created = await placeOrder(quote.id);
    const guestToken = created.guestAccessToken as string;
    const reference = created.reference as string;
    const guestPath = `/api/v1/storefront/orders/${reference}`;

    const tracked = await publicReq("GET", guestPath, credentialA, {
      headers: { "x-guest-token": guestToken },
    }).expect(200);
    for (const forbidden of [
      "id",
      "customerId",
      "storefrontId",
      "businessId",
      "contactEmail",
      "contactPhone",
      "deliveryAddress",
      "assignedUserAccountId",
      "deliveryZoneId",
      "deliverySlotId",
      "collectionPointId",
      "guestAccessToken",
    ]) {
      expect(Object.prototype.hasOwnProperty.call(tracked.body, forbidden)).toBe(false);
    }
    expect(
      tracked.body.events.every(
        (event: { eventType: string }) =>
          event.eventType === "order_placed" || event.eventType.startsWith("status_"),
      ),
    ).toBe(true);
    expect(
      tracked.body.events.every(
        (event: Record<string, unknown>) =>
          Object.keys(event).sort().join(",") === "eventType,occurredAt",
      ),
    ).toBe(true);

    await publicReq("GET", guestPath, credentialA).expect(404);
    await publicReq("GET", guestPath, credentialA, {
      headers: { "x-guest-token": "wrong-token-value-123456" },
    }).expect(404);
    await publicReq("GET", guestPath, siblingCredential, {
      headers: { "x-guest-token": guestToken },
    }).expect(404);

    const found = await op(
      "get",
      `/api/v1/commerce/orders?q=${encodeURIComponent(reference)}`,
      TENANT_A,
      SUBJECT_A,
    ).expect(200);
    const orderId = found.body[0].id as string;

    await op("post", `/api/v1/commerce/orders/${orderId}/status`, TENANT_A, READ_ONLY_SUBJECT, {
      status: "confirmed",
    }).expect(403);
    await op("post", `/api/v1/commerce/orders/${orderId}/assign`, TENANT_A, READ_ONLY_SUBJECT, {
      assignedUserAccountId: READ_ONLY_USER,
    }).expect(403);
    await op(
      "get",
      `/api/v1/commerce/order-operators?businessId=${BUSINESS_A}`,
      TENANT_A,
      READ_ONLY_SUBJECT,
    ).expect(403);
    await op("get", "/api/v1/commerce/orders", TENANT_A, READ_ONLY_SUBJECT).expect(200);

    const readOnlyOrder = await op(
      "get",
      `/api/v1/commerce/orders/${orderId}`,
      TENANT_A,
      READ_ONLY_SUBJECT,
    ).expect(200);
    expect(readOnlyOrder.body.reference).toBe(reference);

    const operators = await op(
      "get",
      `/api/v1/commerce/order-operators?businessId=${BUSINESS_A}`,
      TENANT_A,
      SUBJECT_A,
    ).expect(200);
    expect(operators.body.some((row: { id: string }) => row.id === USER_A)).toBe(true);
    expect(operators.body.some((row: { id: string }) => row.id === READ_ONLY_USER)).toBe(true);
    expect(
      operators.body.some(
        (row: { id: string }) => row.id === "22222222-2222-4222-8222-222222222222",
      ),
    ).toBe(false);

    await op("post", `/api/v1/commerce/orders/${orderId}/assign`, TENANT_A, SUBJECT_A, {
      assignedUserAccountId: "00000000-0000-4000-8000-000000000099",
    }).expect(400);
    const assigned = await op(
      "post",
      `/api/v1/commerce/orders/${orderId}/assign`,
      TENANT_A,
      SUBJECT_A,
      { assignedUserAccountId: READ_ONLY_USER },
    ).expect(200);
    expect(assigned.body.assignedUserAccountId).toBe(READ_ONLY_USER);
    expect(assigned.body.assignedToName).toBeTruthy();
    const duplicate = await op(
      "post",
      `/api/v1/commerce/orders/${orderId}/assign`,
      TENANT_A,
      SUBJECT_A,
      { assignedUserAccountId: READ_ONLY_USER },
    ).expect(200);
    expect(
      duplicate.body.events.filter(
        (event: { eventType: string }) => event.eventType === "order_assigned",
      ),
    ).toHaveLength(1);
    const unassigned = await op(
      "post",
      `/api/v1/commerce/orders/${orderId}/assign`,
      TENANT_A,
      SUBJECT_A,
      { assignedUserAccountId: null },
    ).expect(200);
    expect(unassigned.body.assignedUserAccountId).toBeNull();

    await admin.query(
      "UPDATE commerce_orders SET guest_access_token_expires_at = now() - interval '1 day' WHERE id=$1::uuid",
      [orderId],
    );
    await publicReq("GET", guestPath, credentialA, {
      headers: { "x-guest-token": guestToken },
    }).expect(404);
  });
});
