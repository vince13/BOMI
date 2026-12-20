import { createServer, type Server } from "node:http";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type BrowserContext } from "@playwright/test";

test.setTimeout(90_000);
test.describe.configure({ mode: "serial" });

const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BUSINESS = "a2000000-0000-4000-8000-000000000001";
const BRANCH = "a3000000-0000-4000-8000-000000000001";
const STOREFRONT = "a5000000-0000-4000-8000-000000000001";
const MANAGER = "11111111-1111-4111-8111-111111111111";
const STATE = "ab000000-0000-4000-8000-000000000001";
const LGA = "ac000000-0000-4000-8000-000000000001";
const LOCALITY = "ad000000-0000-4000-8000-000000000001";
const PRODUCT = "a7000000-0000-4000-8000-000000000001";
const VARIANT = "a8000000-0000-4000-8000-000000000001";
const VARIANT_2 = "a8000000-0000-4000-8000-000000000002";
const PRICE_LIST = "a9000000-0000-4000-8000-000000000001";
const ZONE = "ae000000-0000-4000-8000-000000000001";
const POLICY = "ba000000-0000-4000-8000-000000000001";

const screenshotDir = path.resolve(
  process.cwd(),
  "../../docs/implementation/storefront-commerce/screenshots",
);

function fakeToken(): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      sub: MANAGER,
      email: "manager@example.test",
      name: "Bomi Manager",
      exp: 4_000_000_000,
    }),
  ).toString("base64url");
  return `${header}.${payload}.signature`;
}

async function addSession(context: BrowserContext) {
  await context.addCookies([
    { name: "bomi_access_token", value: fakeToken(), domain: "127.0.0.1", path: "/" },
    { name: "bomi_tenant_id", value: TENANT, domain: "127.0.0.1", path: "/" },
  ]);
}

function send(res: import("node:http").ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function fixtureData() {
  const now = "2026-12-14T10:00:00.000Z";
  const storefront = {
    id: STOREFRONT,
    businessId: BUSINESS,
    businessName: "Acceptance Foods",
    legalEntityName: "Acceptance Foods Ltd",
    branchId: BRANCH,
    name: "Acceptance Atelier",
    slug: "acceptance-atelier",
    status: "active",
    publicationState: "unpublished",
    defaultCurrency: "NGN",
    timeZone: "Africa/Lagos",
    publicConfig: {
      tagline: "A neighbourhood kitchen, cooked over flame.",
      description: "West African comfort food, cooked fresh in Abakaliki.",
      contactEmail: "hello@acceptance.test",
      contactPhone: "+234 800 000 0000",
      address: "12 Market Lane, Abakaliki, Ebonyi",
      heroTitle: "Food with a little fire in it.",
      heroBody: "Slow fire, bright produce, and a table with room for one more.",
      heroImage:
        "https://images.unsplash.com/photo-1556911220-bff31c812dba?auto=format&fit=crop&w=1400&q=85",
      storyTitle: "Slow fire. Honest ingredients.",
      storyBody: "We cook the dishes we grew up with over a live flame.",
      accentColor: "#b95b35",
      instagram: "@acceptance.test",
      deliveryNote: "Delivery across Abakaliki · 35–50 minutes",
      collectionNote: "Collect from the kitchen · 20 minutes",
    },
    capabilities: [
      { capability: "catalogue", enabled: true, config: {} },
      { capability: "delivery", enabled: true, config: {} },
      { capability: "collection", enabled: true, config: {} },
      { capability: "guest_checkout", enabled: true, config: {} },
      { capability: "registered_accounts", enabled: false, config: {} },
      { capability: "online_payment", enabled: false, config: {} },
      { capability: "order_tracking", enabled: true, config: {} },
      { capability: "consent", enabled: true, config: {} },
    ],
    domains: [
      { id: "domain-1", hostname: "atelier.example.test", isPrimary: true, status: "active" },
    ],
    createdAt: now,
    updatedAt: now,
  };
  const product = {
    id: PRODUCT,
    businessId: BUSINESS,
    categoryId: "cat-1",
    categorySlug: "mains",
    categoryName: "Mains",
    fbProductId: null,
    slug: "smoked-jollof-rice",
    name: "Smoked Jollof Rice",
    description: "Long-grain rice slow-cooked over open flame with roasted peppers.",
    productType: "menu_item",
    status: "active",
    attributes: {},
    variants: [
      {
        id: VARIANT,
        sku: "JOL-001",
        name: "Standard",
        optionValues: {},
        position: 0,
        status: "active",
        prices: [
          {
            priceListId: PRICE_LIST,
            priceListCode: "default",
            currencyCode: "NGN",
            amountMinor: 850000,
            compareAtMinor: null,
            taxBehavior: "unspecified",
          },
        ],
        availability: [
          {
            locationId: null,
            availabilityStatus: "in_stock",
            quantity: null,
            leadTimeMinutes: 25,
          },
        ],
      },
      {
        id: VARIANT_2,
        sku: "JOL-002",
        name: "With grilled chicken",
        optionValues: { option: "With grilled chicken" },
        position: 1,
        status: "active",
        prices: [
          {
            priceListId: PRICE_LIST,
            priceListCode: "default",
            currencyCode: "NGN",
            amountMinor: 1100000,
            compareAtMinor: null,
            taxBehavior: "unspecified",
          },
        ],
        availability: [
          {
            locationId: null,
            availabilityStatus: "in_stock",
            quantity: null,
            leadTimeMinutes: 30,
          },
        ],
      },
    ],
    media: [
      {
        linkId: "link-1",
        variantId: null,
        mediaId: "media-1",
        bucket: "external",
        objectKey: "external/jollof",
        publicPath:
          "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=1400&q=85",
        contentType: "image/jpeg",
        altText: "Smoked Jollof Rice",
        visibility: "public",
        status: "approved",
        position: 0,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
  return {
    storefront,
    products: [product],
    categories: [
      {
        id: "cat-1",
        business_id: BUSINESS,
        parent_id: null,
        slug: "mains",
        name: "Mains",
        description: "The heart of the table.",
        position: 0,
        status: "active",
      },
    ],
    priceLists: [
      {
        id: PRICE_LIST,
        business_id: BUSINESS,
        code: "default",
        name: "Default price list",
        currency_code: "NGN",
        status: "active",
        is_default: true,
      },
    ],
    zones: [
      {
        id: ZONE,
        tenant_id: TENANT,
        storefront_id: STOREFRONT,
        branch_id: BRANCH,
        name: "Abakaliki central",
        status: "active",
        currency_code: "NGN",
        delivery_enabled: true,
        collection_enabled: true,
        delivery_fee_minor: 50000,
        minimum_order_minor: 300000,
        free_delivery_threshold_minor: 1500000,
        lead_time_minutes: 35,
        capacity_per_slot: 8,
        areas: [
          {
            id: "area-1",
            zone_id: ZONE,
            coverage_level: "lga",
            state_id: STATE,
            lga_id: LGA,
            locality_id: null,
          },
        ],
        slots: [
          {
            id: "slot-1",
            zone_id: ZONE,
            day_of_week: 1,
            start_time: "09:00",
            end_time: "12:00",
            cutoff_minutes: 30,
            capacity: 4,
            status: "active",
          },
        ],
      },
    ],
    policies: [
      {
        id: POLICY,
        business_id: BUSINESS,
        policy_type: "privacy",
        version: "1.0",
        status: "active",
        effective_at: "2026-12-01T00:00:00.000Z",
        document_url: "https://acceptance.test/privacy",
      },
    ],
    periods: [
      {
        id: "period-1",
        name: "Lunch",
        dayOfWeek: 1,
        startTime: "11:30",
        endTime: "15:00",
        status: "active",
        position: 0,
      },
    ],
    catalogue: [
      {
        id: "cat-entry-1",
        productId: PRODUCT,
        slug: "smoked-jollof-rice",
        name: "Smoked Jollof Rice",
        productStatus: "active",
        priceListId: PRICE_LIST,
        priceListName: "Default price list",
        status: "published",
        position: 0,
        publishedAt: now,
      },
    ],
    media: [
      {
        id: "media-1",
        businessId: BUSINESS,
        bucket: "external",
        objectKey: "external/jollof",
        publicPath:
          "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=1400&q=85",
        contentType: "image/jpeg",
        byteSize: 120000,
        altText: "Smoked Jollof Rice",
        rightsNote: "Owned / licensed",
        visibility: "public",
        status: "approved",
        createdAt: now,
      },
    ],
    geography: {
      countries: [{ code: "NG", name: "Nigeria" }],
      states: [{ id: STATE, countryCode: "NG", code: "NGA.011", name: "Ebonyi" }],
      lgas: [{ id: LGA, stateId: STATE, code: "NGA.011.001", name: "Abakaliki" }],
      localities: [
        {
          id: LOCALITY,
          lgaId: LGA,
          parentId: null,
          level: "community",
          name: "Achara Nkaleke",
          aliases: [],
        },
      ],
    },
  };
}

test.describe("Storefront workspace documentation screenshots", () => {
  let server: Server;

  test.beforeAll(async () => {
    mkdirSync(screenshotDir, { recursive: true });
    const data = fixtureData();
    server = createServer(async (req, res) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1:4000");
      if (!req.headers.authorization) {
        return send(res, 401, { code: "unauthenticated", message: "Sign in." });
      }
      const permissionRows = [
        "commerce.storefront.write",
        "commerce.catalogue.read",
        "commerce.catalogue.write",
        "commerce.catalogue.publish",
        "commerce.price.write",
        "commerce.availability.write",
        "commerce.media.write",
        "commerce.delivery.write",
        "commerce.order.read",
        "commerce.order.manage",
      ].map((code) => ({
        code,
        scope_type: "business",
        scope_id: BUSINESS,
        source: "explicit",
      }));

      if (url.pathname === "/api/v1/auth/session") {
        return send(res, 200, {
          userAccountId: MANAGER,
          tenantId: TENANT,
          displayName: "Bomi Manager",
        });
      }
      if (url.pathname === "/api/v1/tenants") {
        return send(res, 200, [{ tenantId: TENANT, legalName: "Acceptance Tenant" }]);
      }
      if (url.pathname === "/api/v1/operational/effective-permissions") {
        return send(res, 200, permissionRows);
      }
      if (url.pathname === "/api/v1/organisation/legal-entities") {
        return send(res, 200, [{ id: "legal-1", name: "Acceptance Foods Ltd" }]);
      }
      if (url.pathname === "/api/v1/organisation/businesses") {
        return send(res, 200, [{ id: BUSINESS, name: "Acceptance Foods" }]);
      }
      if (url.pathname === "/api/v1/organisation/branches") {
        return send(res, 200, [{ id: BRANCH, name: "Abakaliki branch" }]);
      }
      if (url.pathname.startsWith("/api/v1/organisation/")) {
        return send(res, 200, []);
      }
      if (url.pathname === "/api/v1/commerce/storefronts" && req.method === "GET") {
        return send(res, 200, [data.storefront]);
      }
      if (url.pathname === `/api/v1/commerce/storefronts/${STOREFRONT}` && req.method === "GET") {
        return send(res, 200, data.storefront);
      }
      if (url.pathname === "/api/v1/commerce/products") return send(res, 200, data.products);
      if (url.pathname === "/api/v1/commerce/categories") return send(res, 200, data.categories);
      if (url.pathname === "/api/v1/commerce/price-lists") return send(res, 200, data.priceLists);
      if (url.pathname === "/api/v1/commerce/delivery-zones") return send(res, 200, data.zones);
      if (url.pathname === "/api/v1/commerce/policy-versions") return send(res, 200, data.policies);
      if (url.pathname === "/api/v1/commerce/service-periods") return send(res, 200, data.periods);
      if (url.pathname === `/api/v1/commerce/storefronts/${STOREFRONT}/catalogue`) {
        return send(res, 200, data.catalogue);
      }
      if (url.pathname === "/api/v1/commerce/media") return send(res, 200, data.media);
      if (url.pathname === "/api/v1/commerce/geography") return send(res, 200, data.geography);
      if (url.pathname === `/api/v1/commerce/storefronts/${STOREFRONT}/credentials`) {
        return send(res, 200, []);
      }
      return send(res, 404, { code: "not_found", message: "Not found" });
    });
    await new Promise<void>((resolve) => server.listen(4000, "127.0.0.1", () => resolve()));
  });

  test.afterAll(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  });

  test("captures actual workspace pages with synthetic acceptance data", async ({
    context,
    page,
  }) => {
    await addSession(context);
    await page.setViewportSize({ width: 1440, height: 980 });
    await page.route("https://images.unsplash.com/**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2e4da"/><stop offset="1" stop-color="#e7c8b5"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/></svg>',
      }),
    );

    await page.goto("/storefront", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: "Your storefront, beautifully ready." }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Acceptance Atelier" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Give it a home." })).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotDir, "workspace-storefront-list-desktop.png"),
      fullPage: false,
    });

    await page.goto(`/storefront/${STOREFRONT}`);
    await expect(page.getByRole("heading", { name: "Acceptance Atelier" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "The essentials." })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "The fine print, clearly versioned." }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Publish storefront" })).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotDir, "workspace-storefront-overview-desktop.png"),
      fullPage: false,
    });

    await page
      .getByRole("heading", { name: "The fine print, clearly versioned." })
      .scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    await page.screenshot({
      path: path.join(screenshotDir, "workspace-storefront-policy-desktop.png"),
      fullPage: false,
    });

    await page.goto(`/storefront/${STOREFRONT}/catalogue`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "The menu customers see." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Something new on the menu." })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Photography that sells the plate." }),
    ).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotDir, "workspace-storefront-catalogue-desktop.png"),
      fullPage: false,
    });

    await page.goto(`/storefront/${STOREFRONT}/delivery`, { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: "Make it easy to get your food." }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Where do you deliver?" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Zones and slots." })).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotDir, "workspace-storefront-delivery-desktop.png"),
      fullPage: false,
    });

    await page.goto(`/storefront/${STOREFRONT}/appearance`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Editorial Warm." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Set the mood." })).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotDir, "workspace-storefront-appearance-desktop.png"),
      fullPage: false,
    });

    await page.goto(`/storefront/${STOREFRONT}/preview`, { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Storefront preview — not yet published")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Your bag." })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Desktop" })).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotDir, "workspace-storefront-preview-desktop.png"),
      fullPage: false,
    });
  });

  test("keeps the workspace overview usable on a phone viewport", async ({ context, page }) => {
    await addSession(context);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("https://images.unsplash.com/**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2e4da"/><stop offset="1" stop-color="#e7c8b5"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/></svg>',
      }),
    );
    await page.goto(`/storefront/${STOREFRONT}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Acceptance Atelier" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "The essentials." })).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotDir, "workspace-storefront-overview-mobile.png"),
      fullPage: false,
    });
  });
});
