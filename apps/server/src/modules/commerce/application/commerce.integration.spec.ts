import pg from "pg";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import type {
  CommercePublicOrderCreateInput,
  CommercePublicQuoteCreateInput,
} from "@bomi/validation";
import { createQuote } from "./quotes";
import { createOrder, getGuestOrder, updateOrderStatus } from "./orders";
import * as storefronts from "./storefronts";
import * as catalogue from "./catalogue";
import * as security from "./security";
import * as catalogueOperations from "./catalogue-operations";
import {
  decryptSigningSecret,
  encryptSigningSecret,
  hashSecret,
} from "../../../infrastructure/storefront/credential-crypto";

const connectionString = process.env.BOMI_STOREFRONT_TEST_URL;
const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const STOREFRONT = "a5000000-0000-4000-8000-000000000001";
const OPERATOR = "11111111-1111-4111-8111-111111111111";
const BUSINESS = "a2000000-0000-4000-8000-000000000001";
const PRODUCT = "a7000000-0000-4000-8000-000000000001";
const VARIANT = "a8000000-0000-4000-8000-000000000001";
const STATE = "ab000000-0000-4000-8000-000000000001";
const LGA = "ac000000-0000-4000-8000-000000000001";
const LOCALITY = "ad000000-0000-4000-8000-000000000001";
const ZONE = "ae000000-0000-4000-8000-000000000001";
const COLLECTION_POINT = "af000000-0000-4000-8000-000000000001";
const OTHER_LOCALITY = "ad000000-0000-4000-8000-000000000099";
const PRIVACY_POLICY = "ba000000-0000-4000-8000-000000000001";
const MARKETING_POLICY = "ba000000-0000-4000-8000-000000000002";

const describeDisposable = connectionString ? describe : describe.skip;

jest.setTimeout(15_000);

describeDisposable("storefront commerce application flow on disposable Postgres", () => {
  let database: pg.Client;
  let client: SessionQueryClient;
  let createdOrderId = "";
  let rotationCredentialId = "";

  beforeAll(async () => {
    database = new pg.Client({ connectionString });
    await database.connect();
    client = {
      async query<Row extends Record<string, unknown>>(sql: string, params?: readonly unknown[]) {
        const result = await database.query(sql, [...(params ?? [])]);
        return { rows: result.rows as Row[], rowCount: result.rowCount };
      },
    };
  });

  afterAll(async () => {
    await database.end().catch(() => {});
  });

  async function publicSession<T>(work: () => Promise<T>): Promise<T> {
    await database.query("BEGIN");
    await database.query("SET LOCAL ROLE bomi_app");
    await database.query("SELECT set_config('bomi.tenant_id',$1,true)", [TENANT]);
    await database.query("SELECT set_config('bomi.storefront_id',$1,true)", [STOREFRONT]);
    try {
      const result = await work();
      await database.query("COMMIT");
      return result;
    } catch (error) {
      await database.query("ROLLBACK").catch(() => {});
      throw error;
    }
  }

  async function operatorSession<T>(work: () => Promise<T>): Promise<T> {
    await database.query("BEGIN");
    await database.query("SET LOCAL ROLE bomi_app");
    await database.query("SELECT set_config('bomi.tenant_id',$1,true)", [TENANT]);
    await database.query("SELECT set_config('bomi.user_account_id',$1,true)", [OPERATOR]);
    try {
      const result = await work();
      await database.query("COMMIT");
      return result;
    } catch (error) {
      await database.query("ROLLBACK").catch(() => {});
      throw error;
    }
  }

  const quoteInput: CommercePublicQuoteCreateInput = {
    items: [{ productId: PRODUCT, variantId: VARIANT, quantity: 1 }],
    fulfilment: {
      method: "delivery",
      address: {
        recipientName: "Ada Guest",
        phone: "08000000000",
        line1: "1 Test Road",
        stateId: STATE,
        lgaId: LGA,
        localityId: LOCALITY,
      },
    },
  };

  it("creates a server-priced quote, order, guest token and consent evidence", async () => {
    const quote = await publicSession(async () =>
      createQuote(client, quoteInput, { ip: "127.0.0.1", userAgent: "jest" }),
    );
    expect(quote.totalMinor).toBe(325_000);
    expect(quote.lines[0].unitPriceMinor).toBe(275_000);

    const orderInput: CommercePublicOrderCreateInput = {
      quoteId: quote.id,
      customer: { fullName: "Ada Guest", phone: "08000000000" },
      consents: [
        { policyVersionId: PRIVACY_POLICY, consentType: "privacy", granted: true },
        { policyVersionId: MARKETING_POLICY, consentType: "marketing", granted: false },
      ],
    };
    const order = await publicSession(async () =>
      createOrder(client, orderInput, {
        ip: "127.0.0.1",
        userAgent: "jest",
        idempotencyKey: "jest-idem-0001",
      }),
    );
    expect(order.totalMinor).toBe(325_000);
    expect(order.status).toBe("pending");
    expect(order.guestAccessToken).toBeTruthy();
    expect("id" in order).toBe(false);
    expect("customerId" in order).toBe(false);
    expect("storefrontId" in order).toBe(false);
    const createdOrder = await database.query<{ id: string }>(
      "SELECT id FROM commerce_orders WHERE public_reference = $1",
      [order.reference],
    );
    createdOrderId = createdOrder.rows[0]!.id;

    const replay = await publicSession(async () =>
      createOrder(client, orderInput, {
        ip: "127.0.0.1",
        userAgent: "jest",
        idempotencyKey: "jest-idem-0001",
      }),
    );
    expect(replay.reference).toBe(order.reference);
    expect(replay.idempotentReplay).toBe(true);
    expect(replay.guestAccessToken).toBeUndefined();

    const tracked = await publicSession(async () =>
      getGuestOrder(client, order.reference, order.guestAccessToken),
    );
    expect(tracked.reference).toBe(order.reference);
    expect(tracked.events.length).toBeGreaterThanOrEqual(1);
    expect("customerId" in tracked).toBe(false);
    expect("id" in tracked).toBe(false);

    await expect(
      publicSession(async () => getGuestOrder(client, order.reference, "wrong-token-value-0000")),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("keeps quote fulfilment authority aligned with storefront capabilities, coverage, slots and collection points", async () => {
    const collectionInput: CommercePublicQuoteCreateInput = {
      items: quoteInput.items,
      fulfilment: { method: "collection", collectionPointId: COLLECTION_POINT },
    };
    const quoteDelivery = () =>
      publicSession(async () =>
        createQuote(client, quoteInput, { ip: "127.0.0.1", userAgent: "jest" }),
      );
    const quoteCollection = () =>
      publicSession(async () =>
        createQuote(client, collectionInput, { ip: "127.0.0.1", userAgent: "jest" }),
      );

    await database.query(
      "UPDATE commerce_storefront_capabilities SET enabled=false WHERE storefront_id=$1::uuid AND capability='collection'",
      [STOREFRONT],
    );
    try {
      await expect(quoteCollection()).rejects.toMatchObject({ code: "collection_unavailable" });
    } finally {
      await database.query(
        "UPDATE commerce_storefront_capabilities SET enabled=true WHERE storefront_id=$1::uuid AND capability='collection'",
        [STOREFRONT],
      );
    }

    await database.query(
      "UPDATE commerce_collection_points SET status='withdrawn' WHERE id=$1::uuid",
      [COLLECTION_POINT],
    );
    try {
      await expect(quoteCollection()).rejects.toMatchObject({ code: "collection_unavailable" });
    } finally {
      await database.query(
        "UPDATE commerce_collection_points SET status='active' WHERE id=$1::uuid",
        [COLLECTION_POINT],
      );
    }

    await database.query(
      "UPDATE commerce_storefront_capabilities SET enabled=false WHERE storefront_id=$1::uuid AND capability='delivery'",
      [STOREFRONT],
    );
    try {
      await expect(quoteDelivery()).rejects.toMatchObject({ code: "delivery_unavailable" });
    } finally {
      await database.query(
        "UPDATE commerce_storefront_capabilities SET enabled=true WHERE storefront_id=$1::uuid AND capability='delivery'",
        [STOREFRONT],
      );
    }

    await database.query(
      "UPDATE commerce_delivery_slots SET status='withdrawn' WHERE zone_id=$1::uuid",
      [ZONE],
    );
    try {
      await expect(quoteDelivery()).rejects.toMatchObject({ code: "slot_unavailable" });
    } finally {
      await database.query(
        "UPDATE commerce_delivery_slots SET status='active' WHERE zone_id=$1::uuid",
        [ZONE],
      );
    }

    const outsideAddress = {
      ...quoteInput,
      fulfilment: {
        method: "delivery" as const,
        address: {
          recipientName: "Ada Guest",
          phone: "08000000000",
          line1: "1 Test Road",
          stateId: STATE,
          lgaId: LGA,
          localityId: OTHER_LOCALITY,
        },
      },
    };
    await expect(
      publicSession(async () =>
        createQuote(client, outsideAddress, { ip: "127.0.0.1", userAgent: "jest" }),
      ),
    ).rejects.toMatchObject({ code: "delivery_unavailable" });
  });

  it("prices and creates an order with a delivery slot", async () => {
    const slot = await database.query<{ id: string }>(
      "SELECT id FROM commerce_delivery_slots WHERE zone_id=$1::uuid AND status='active' LIMIT 1",
      [ZONE],
    );
    expect(slot.rows[0]?.id).toBeTruthy();
    const nextMonday = new Date();
    nextMonday.setUTCDate(nextMonday.getUTCDate() + 1);
    while (nextMonday.getUTCDay() !== 1) {
      nextMonday.setUTCDate(nextMonday.getUTCDate() + 1);
    }
    const requestedDate = nextMonday.toISOString().slice(0, 10);
    const requestedFor = `${requestedDate}T10:00:00+01:00`;
    const expectedUtc = `${requestedDate}T09:00:00.000Z`;
    const quote = await publicSession(async () =>
      createQuote(
        client,
        {
          ...quoteInput,
          requestedFor,
          fulfilment: {
            method: "delivery",
            zoneId: ZONE,
            slotId: slot.rows[0].id,
            address: quoteInput.fulfilment.address,
          },
        },
        { ip: "127.0.0.1", userAgent: "jest" },
      ),
    );
    expect(quote.deliverySlotId).toBe(slot.rows[0].id);
    const order = await publicSession(async () =>
      createOrder(
        client,
        {
          quoteId: quote.id,
          customer: { fullName: "Ada Guest", phone: "08000000000" },
          consents: [{ policyVersionId: PRIVACY_POLICY, consentType: "privacy", granted: true }],
        },
        {
          ip: "127.0.0.1",
          userAgent: "jest",
          idempotencyKey: "jest-idem-slot-0001",
        },
      ),
    );
    const stored = await database.query<{ delivery_slot_id: string }>(
      "SELECT delivery_slot_id FROM commerce_orders WHERE public_reference = $1",
      [order.reference],
    );
    expect(stored.rows[0]?.delivery_slot_id).toBe(slot.rows[0].id);
    expect(order.requestedFor).toBe(expectedUtc);
  });

  it("rotates credential encryption and reports authentication posture", async () => {
    const secret = "rotation-test-secret-v1";
    const encrypted = encryptSigningSecret(secret, 1);
    const inserted = await database.query<{ id: string }>(
      `INSERT INTO commerce_storefront_credentials
         (tenant_id,storefront_id,name,key_prefix,secret_hash,signing_ciphertext,
          signing_iv,signing_tag,key_version,created_by)
       VALUES ($1,$2,'rotation-test','sf_00000000000000ac',$3,$4,$5,$6,1,$7)
       RETURNING id`,
      [
        TENANT,
        STOREFRONT,
        hashSecret(secret),
        encrypted.ciphertext,
        encrypted.iv,
        encrypted.tag,
        OPERATOR,
      ],
    );
    rotationCredentialId = inserted.rows[0].id;

    const rotated = await operatorSession(async () =>
      security.rotateCredentialEncryption(client, STOREFRONT),
    );
    expect(rotated.currentKeyVersion).toBe(2);
    expect(rotated.rotated).toBeGreaterThanOrEqual(1);
    const row = await database.query<{
      key_version: number;
      signing_ciphertext: string;
      signing_iv: string;
      signing_tag: string;
    }>(
      "SELECT key_version, signing_ciphertext, signing_iv, signing_tag FROM commerce_storefront_credentials WHERE id=$1::uuid",
      [rotationCredentialId],
    );
    expect(row.rows[0].key_version).toBe(2);
    expect(
      decryptSigningSecret({
        ciphertext: row.rows[0].signing_ciphertext,
        iv: row.rows[0].signing_iv,
        tag: row.rows[0].signing_tag,
        keyVersion: row.rows[0].key_version,
      }),
    ).toBe(secret);

    const idempotent = await operatorSession(async () =>
      security.rotateCredentialEncryption(client, STOREFRONT),
    );
    expect(idempotent.rotated).toBe(0);

    await publicSession(async () => {
      await client.query(
        "SELECT bomi.storefront_record_auth_event($1::uuid,'denied','signature_invalid','127.0.0.1','/api/v1/storefront/catalogue')",
        [rotationCredentialId],
      );
    });
    const posture = await operatorSession(async () => security.authenticationPosture(client, 60));
    expect(posture.credentials.active).toBeGreaterThanOrEqual(1);
    expect(
      posture.authEvents.some((event) => event.reason === "signature_invalid" && event.count >= 1),
    ).toBe(true);
  });

  it("cleans expired nonces, rate counters and authentication events", async () => {
    const credentialId = rotationCredentialId;
    await database.query(
      `INSERT INTO commerce_storefront_request_nonces (credential_id,nonce,expires_at)
       VALUES ($1::uuid,'cleanup-old-nonce',now()-interval '3 days'),
              ($1::uuid,'cleanup-recent-nonce',now()+interval '1 day')`,
      [credentialId],
    );
    await database.query(
      `INSERT INTO commerce_rate_limit_counters (bucket_key,window_start,hit_count)
       VALUES ('cleanup-old-bucket',now()-interval '4 days',1),
              ('cleanup-recent-bucket',now(),1)`,
    );
    await database.query(
      `INSERT INTO commerce_storefront_auth_events
         (tenant_id,storefront_id,credential_id,outcome,reason,ip,path,occurred_at)
       VALUES ($1,$2,$3,'denied','cleanup_old','127.0.0.1','/cleanup',now()-interval '40 days'),
              ($1,$2,$3,'denied','cleanup_recent','127.0.0.1','/cleanup',now())`,
      [TENANT, STOREFRONT, credentialId],
    );

    const cleaned = await publicSession(async () =>
      security.cleanupStorefrontSecurityState(client, {
        nonceRetentionHours: 24,
        rateLimitRetentionHours: 48,
        authEventRetentionDays: 30,
      }),
    );
    expect(cleaned.deletedNonces).toBeGreaterThanOrEqual(1);
    expect(cleaned.deletedRateLimits).toBeGreaterThanOrEqual(1);
    expect(cleaned.deletedAuthEvents).toBeGreaterThanOrEqual(1);

    const remaining = await database.query<{
      old_nonce: number;
      recent_nonce: number;
      old_rate: number;
      recent_rate: number;
      old_auth: number;
      recent_auth: number;
    }>(
      `SELECT
         (SELECT count(*)::int FROM commerce_storefront_request_nonces WHERE nonce='cleanup-old-nonce') AS old_nonce,
         (SELECT count(*)::int FROM commerce_storefront_request_nonces WHERE nonce='cleanup-recent-nonce') AS recent_nonce,
         (SELECT count(*)::int FROM commerce_rate_limit_counters WHERE bucket_key='cleanup-old-bucket') AS old_rate,
         (SELECT count(*)::int FROM commerce_rate_limit_counters WHERE bucket_key='cleanup-recent-bucket') AS recent_rate,
         (SELECT count(*)::int FROM commerce_storefront_auth_events WHERE reason='cleanup_old') AS old_auth,
         (SELECT count(*)::int FROM commerce_storefront_auth_events WHERE reason='cleanup_recent') AS recent_auth`,
    );
    expect(remaining.rows[0]).toEqual({
      old_nonce: 0,
      recent_nonce: 1,
      old_rate: 0,
      recent_rate: 1,
      old_auth: 0,
      recent_auth: 1,
    });
  });

  it("supports operator storefront, product and order updates", async () => {
    await operatorSession(async () => {
      const updated = await storefronts.updateStorefront(client, STOREFRONT, {
        publicConfig: { brand: "Integration Test" },
      });
      expect(updated.publicConfig.brand).toBe("Integration Test");

      const product = await catalogue.updateProduct(client, PRODUCT, {
        attributes: { spice: "mild" },
      });
      expect(product.attributes.spice).toBe("mild");

      const confirmed = await updateOrderStatus(client, createdOrderId, {
        status: "confirmed",
        reason: "integration test",
      });
      expect(confirmed.status).toBe("confirmed");
      await expect(
        updateOrderStatus(client, createdOrderId, { status: "completed" }),
      ).rejects.toMatchObject({ code: "order_status_not_allowed" });
    });
  });

  it("creates a storefront and issues/revokes a service credential", async () => {
    const created = await operatorSession(async () =>
      storefronts.createStorefront(client, {
        businessId: BUSINESS,
        name: "Integration Store",
        slug: "integration-store",
        defaultCurrency: "NGN",
        timeZone: "Africa/Lagos",
        publicConfig: {},
      }),
    );
    expect(created.slug).toBe("integration-store");
    expect(created.capabilities).toHaveLength(8);

    const issued = await operatorSession(async () =>
      storefronts.issueStorefrontCredential(client, created.id, { name: "integration-key" }),
    );
    expect(issued.secret.length).toBeGreaterThanOrEqual(32);
    expect(issued.credential.keyPrefix).toMatch(/^sf_[a-f0-9]{16}$/);

    await operatorSession(async () =>
      storefronts.revokeStorefrontCredential(client, created.id, issued.credential.id),
    );
    const credentials = await operatorSession(async () =>
      storefronts.listStorefrontCredentials(client, created.id),
    );
    expect(credentials[0]?.status).toBe("revoked");
  });

  it("rejects a stale quote after a server price change", async () => {
    const quote = await publicSession(async () =>
      createQuote(client, quoteInput, { ip: "127.0.0.1", userAgent: "jest" }),
    );
    await database.query(
      "UPDATE commerce_prices SET amount_minor=300000 WHERE variant_id=$1::uuid",
      [VARIANT],
    );
    try {
      await expect(
        publicSession(async () =>
          createOrder(
            client,
            {
              quoteId: quote.id,
              customer: { fullName: "Ada Guest", phone: "08000000000" },
              consents: [
                { policyVersionId: PRIVACY_POLICY, consentType: "privacy", granted: true },
              ],
            },
            {
              ip: "127.0.0.1",
              userAgent: "jest",
              idempotencyKey: "jest-idem-0002",
            },
          ),
        ),
      ).rejects.toMatchObject({ code: "quote_changed" });
    } finally {
      await database.query(
        "UPDATE commerce_prices SET amount_minor=275000 WHERE variant_id=$1::uuid",
        [VARIANT],
      );
    }
  });

  it("requires privacy consent even when marketing consent is provided", async () => {
    const quote = await publicSession(async () =>
      createQuote(client, quoteInput, { ip: "127.0.0.1", userAgent: "jest" }),
    );
    await expect(
      publicSession(async () =>
        createOrder(
          client,
          {
            quoteId: quote.id,
            customer: { fullName: "Ada Guest", phone: "08000000000" },
            consents: [
              { policyVersionId: MARKETING_POLICY, consentType: "marketing", granted: true },
            ],
          },
          {
            ip: "127.0.0.1",
            userAgent: "jest",
            idempotencyKey: "jest-idem-0003",
          },
        ),
      ),
    ).rejects.toMatchObject({ code: "privacy_consent_required" });
  });

  it("lists geography, configures service periods and imports products with per-row isolation", async () => {
    const geography = await operatorSession(async () =>
      catalogueOperations.listGeography(client, {}),
    );
    expect(geography.states.length).toBeGreaterThanOrEqual(1);
    expect(geography.lgas.length).toBeGreaterThanOrEqual(1);
    expect(geography.localities.length).toBeGreaterThanOrEqual(1);

    const period = await operatorSession(async () =>
      catalogueOperations.createServicePeriod(client, {
        storefrontId: STOREFRONT,
        name: "Integration lunch",
        dayOfWeek: 3,
        startTime: "12:00",
        endTime: "14:00",
        position: 5,
      }),
    );
    expect(period.id).toBeTruthy();
    const publicPeriods = await publicSession(async () =>
      catalogueOperations.publicServicePeriods(client),
    );
    expect(publicPeriods.some((item) => item.id === period.id)).toBe(true);
    const updated = await operatorSession(async () =>
      catalogueOperations.updateServicePeriod(client, period.id, { status: "withdrawn" }),
    );
    expect(updated.status).toBe("withdrawn");

    const imported = await operatorSession(async () =>
      catalogueOperations.importProducts(client, {
        products: [
          {
            businessId: BUSINESS,
            slug: "import-test-dish",
            name: "Import Test Dish",
            description: "First import row",
            productType: "menu_item",
            status: "active",
            attributes: {},
            variants: [
              { sku: "IMP-001", name: "Standard", optionValues: {}, position: 0, status: "active" },
            ],
          },
          {
            businessId: BUSINESS,
            slug: "import-test-dish",
            name: "Duplicate Import Dish",
            productType: "menu_item",
            status: "active",
            attributes: {},
            variants: [
              { sku: "IMP-002", name: "Standard", optionValues: {}, position: 0, status: "active" },
            ],
          },
        ],
      }),
    );
    expect(imported.created).toHaveLength(1);
    expect(imported.failed).toHaveLength(1);
    expect(imported.failed[0]?.index).toBe(1);
  });

  it("writes public quote and order audit events through the storefront audit function", async () => {
    const audit = await database.query(
      `SELECT action, count(*)::int AS count
         FROM audit_events
        WHERE tenant_id=$1::uuid AND action IN ('commerce.quote_created','commerce.order_placed')
        GROUP BY action`,
      [TENANT],
    );
    const counts = new Map(
      audit.rows.map((row: { action: string; count: number }) => [row.action, row.count]),
    );
    expect(counts.get("commerce.quote_created")).toBeGreaterThanOrEqual(1);
    expect(counts.get("commerce.order_placed")).toBeGreaterThanOrEqual(1);
  });
});
