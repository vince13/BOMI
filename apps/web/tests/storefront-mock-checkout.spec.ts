import { createServer, type Server, type ServerResponse } from "node:http";
import { expect, test } from "@playwright/test";

const SLUG = "acceptance-store";

let paymentStatus = "pending";

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function storefrontTemplatePayload(pathname: string): unknown | null {
  if (pathname === "/api/v1/storefront/catalogue") {
    return {
      storefront: {
        id: "sf-e2e",
        name: "Acceptance Kitchen",
        slug: SLUG,
        currencyCode: "NGN",
        timeZone: "Africa/Lagos",
        publicConfig: { heroTitle: "E2E checkout", accentColor: "#b95b35" },
      },
      mediaConfigured: false,
      revision: "2026-12-18T00:00:00.000Z",
      servicePeriods: [],
      products: [
        {
          id: "p-e2e",
          slug: "test-dish",
          name: "Test dish",
          description: "E2E item.",
          productType: "menu_item",
          status: "active",
          attributes: {},
          categoryId: null,
          categorySlug: null,
          categoryName: null,
          currencyCode: "NGN",
          priceListId: "pl-e2e",
          variants: [
            {
              id: "v-e2e",
              sku: "E2E-1",
              name: "Standard",
              optionValues: {},
              position: 0,
              status: "active",
              amountMinor: 2500,
              compareAtMinor: null,
              taxBehavior: "unspecified",
              availabilityStatus: "in_stock",
              quantity: null,
              leadTimeMinutes: null,
            },
          ],
          media: [],
        },
      ],
    };
  }
  if (pathname === "/api/v1/storefront/delivery/options") {
    return {
      storefrontId: "sf-e2e",
      timeZone: "Africa/Lagos",
      capabilities: { delivery: false, collection: true },
      delivery: {
        serviceEnabled: false,
        available: false,
        coverageConfigured: false,
        hasActiveSlots: false,
        reason: "capability_disabled",
      },
      collection: {
        available: true,
        reason: null,
        points: [{ id: "cp-1", name: "Counter", addressLine: "Test", instructions: null }],
      },
      zones: [],
    };
  }
  if (pathname === "/api/v1/storefront/policies") {
    return [
      {
        id: "privacy-e2e",
        policyType: "privacy",
        version: "1.0",
        effectiveAt: "2026-12-01T00:00:00.000Z",
        contentHash: "e2e-privacy",
        documentUrl: "https://example.test/privacy",
      },
    ];
  }
  if (pathname === "/api/v1/storefront/geography") {
    return {
      countries: [{ code: "NG", name: "Nigeria" }],
      states: [{ id: "state-ebonyi", countryCode: "NG", code: "EB", name: "Ebonyi" }],
      lgas: [{ id: "lga-abakaliki", stateId: "state-ebonyi", code: "EB-01", name: "Abakaliki" }],
      localities: [],
    };
  }
  return null;
}

test.describe("storefront mock checkout payment state", () => {
  let api: Server;

  test.beforeAll(async () => {
    paymentStatus = "pending";
    api = createServer(async (req, res) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      if (req.method === "GET") {
        const templateBody = storefrontTemplatePayload(url.pathname);
        if (templateBody) {
          send(res, 200, templateBody);
          return;
        }
      }
      if (req.method === "GET" && url.pathname === "/api/v1/storefront/payments/checkout-options") {
        send(res, 200, {
          paymentsEnabled: true,
          codAllowed: false,
          methods: ["online_prepaid"],
          onlineProviders: [{ providerKey: "mock", displayName: "Mock", isPreferred: true }],
          notes: { moniepointOnlineCheckout: "not_offered" },
        });
        return;
      }
      if (req.method === "POST" && url.pathname === "/api/v1/storefront/orders") {
        send(res, 201, {
          reference: "ORD-E2E0001",
          status: "pending",
          paymentStatus,
          paymentMethod: "online_prepaid",
          contactName: "E2E Guest",
          currencyCode: "NGN",
          subtotalMinor: 2500,
          deliveryFeeMinor: 0,
          discountMinor: 0,
          taxMinor: 0,
          totalMinor: 2500,
          fulfilmentMethod: "collection",
          placedAt: new Date().toISOString(),
          cancelledAt: null,
          lines: [
            {
              productName: "Test dish",
              variantName: "Standard",
              quantity: 1,
              unitPriceMinor: 2500,
              lineTotalMinor: 2500,
            },
          ],
          events: [],
        });
        return;
      }
      if (req.method === "POST" && url.pathname === "/api/v1/storefront/payments/intents") {
        send(res, 201, {
          providerReference: "mock_e2e_provider_ref",
          status: "processing",
          provider: "mock",
        });
        setTimeout(() => {
          paymentStatus = "paid";
        }, 2500);
        return;
      }
      if (req.method === "GET" && url.pathname.startsWith("/api/v1/storefront/orders/")) {
        send(res, 200, {
          reference: "ORD-E2E0001",
          status: "pending",
          paymentStatus,
          paymentMethod: "online_prepaid",
          contactName: "E2E Guest",
          currencyCode: "NGN",
          subtotalMinor: 2500,
          deliveryFeeMinor: 0,
          discountMinor: 0,
          taxMinor: 0,
          totalMinor: 2500,
          fulfilmentMethod: "collection",
          placedAt: new Date().toISOString(),
          cancelledAt: null,
          lines: [],
          events: [],
        });
        return;
      }
      send(res, 404, { message: "not found", path: url.pathname });
    });
    await new Promise<void>((resolve) => api.listen(4001, "127.0.0.1", resolve));
  });

  test.afterAll(async () => {
    await new Promise<void>((resolve, reject) => api.close((error) => (error ? reject(error) : resolve())));
  });

  test("confirmation reflects server payment status after poll", async ({ page }) => {
    let orderPollCount = 0;
    await page.route(`**/api/store/${SLUG}/payments/checkout-options**`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          paymentsEnabled: true,
          codAllowed: false,
          methods: ["online_prepaid"],
          onlineProviders: [{ providerKey: "mock", displayName: "Mock", isPreferred: true }],
        }),
      });
    });
    await page.route(`**/api/store/${SLUG}/quote**`, async (route) => {
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ id: "quote-e2e-1" }),
      });
    });
    await page.route(`**/api/store/${SLUG}/order**`, async (route) => {
      if (route.request().method() === "POST") {
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({
            reference: "ORD-E2E0001",
            status: "pending",
            paymentStatus: "pending",
            paymentMethod: "online_prepaid",
            contactName: "E2E Guest",
            currencyCode: "NGN",
            subtotalMinor: 2500,
            deliveryFeeMinor: 0,
            totalMinor: 2500,
            fulfilmentMethod: "collection",
            placedAt: new Date().toISOString(),
            lines: [],
          }),
        });
        return;
      }
      await route.continue();
    });
    await page.route(`**/api/store/${SLUG}/order/ORD-E2E0001**`, async (route) => {
      orderPollCount += 1;
      if (orderPollCount >= 2) {
        paymentStatus = "paid";
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          reference: "ORD-E2E0001",
          status: "pending",
          paymentStatus,
          currencyCode: "NGN",
          subtotalMinor: 2500,
          deliveryFeeMinor: 0,
          totalMinor: 2500,
          fulfilmentMethod: "collection",
          placedAt: new Date().toISOString(),
          lines: [],
        }),
      });
    });

    await page.goto(`/store/${SLUG}?view=confirmation&reference=ORD-E2E0001`);
    await expect(page.getByText("Payment", { exact: true })).toBeVisible();
    await expect(page.locator("p.sf-label:text-is('Payment') + p")).toHaveText(/pending/i);
    await expect
      .poll(async () => page.getByText(/paid/i).isVisible(), { timeout: 15_000, intervals: [500, 1000] })
      .toBe(true);
  });
});