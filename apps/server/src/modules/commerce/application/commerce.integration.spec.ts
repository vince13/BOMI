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
const PRIVACY_POLICY = "ba000000-0000-4000-8000-000000000001";
const MARKETING_POLICY = "ba000000-0000-4000-8000-000000000002";

const describeDisposable = connectionString ? describe : describe.skip;

describeDisposable("storefront commerce application flow on disposable Postgres", () => {
  let database: pg.Client;
  let client: SessionQueryClient;
  let createdOrderId = "";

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
    createdOrderId = order.id;

    const replay = await publicSession(async () =>
      createOrder(client, orderInput, {
        ip: "127.0.0.1",
        userAgent: "jest",
        idempotencyKey: "jest-idem-0001",
      }),
    );
    expect(replay.id).toBe(order.id);
    expect(replay.idempotentReplay).toBe(true);
    expect(replay.guestAccessToken).toBeUndefined();

    const tracked = await publicSession(async () =>
      getGuestOrder(client, order.reference, order.guestAccessToken),
    );
    expect(tracked.id).toBe(order.id);

    await expect(
      publicSession(async () => getGuestOrder(client, order.reference, "wrong-token-value-0000")),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("prices and creates an order with a delivery slot", async () => {
    const slot = await database.query<{ id: string }>(
      "SELECT id FROM commerce_delivery_slots WHERE zone_id=$1::uuid AND status='active' LIMIT 1",
      [ZONE],
    );
    expect(slot.rows[0]?.id).toBeTruthy();
    const quote = await publicSession(async () =>
      createQuote(
        client,
        {
          ...quoteInput,
          requestedFor: "2026-12-21T10:00:00+01:00",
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
    expect(order.deliverySlotId).toBe(slot.rows[0].id);
    expect(order.requestedFor).toBe("2026-12-21T09:00:00.000Z");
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
