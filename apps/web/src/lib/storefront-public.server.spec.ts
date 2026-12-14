import {
  StorefrontTemplateNotConfiguredError,
  loadPublicStorefrontData,
} from "./storefront-public.server";

const env = {
  STOREFRONT_TEMPLATE_SLUG: "acceptance-store",
  STOREFRONT_TEMPLATE_KEY_PREFIX: "sf_00000000000000aa",
  STOREFRONT_TEMPLATE_SIGNING_SECRET: "test-secret",
  BOMI_API_URL: "https://api.example.test",
};

function payload(path: string) {
  if (path.includes("/catalogue")) {
    return {
      storefront: {
        id: "sf-1",
        name: "Acceptance Kitchen",
        slug: "acceptance-store",
        currencyCode: "NGN",
        timeZone: "Africa/Lagos",
        publicConfig: { heroTitle: "Cooked over fire", accentColor: "#123456" },
      },
      mediaConfigured: true,
      revision: "2026-12-14T10:00:00.000Z",
      servicePeriods: [
        {
          id: "sp-1",
          name: "Dinner",
          dayOfWeek: 1,
          startTime: "17:00",
          endTime: "21:00",
          status: "active",
          position: 0,
        },
      ],
      products: [
        {
          id: "p-1",
          slug: "jollof",
          name: "Jollof",
          description: "Smoked",
          productType: "menu_item",
          status: "active",
          attributes: {},
          categoryId: "c-1",
          categorySlug: "mains",
          categoryName: "Mains",
          currencyCode: "NGN",
          priceListId: "pl-1",
          variants: [
            {
              id: "v-1",
              sku: "JOL-1",
              name: "Standard",
              optionValues: {},
              position: 0,
              status: "active",
              amountMinor: 850000,
              compareAtMinor: null,
              taxBehavior: "unspecified",
              availabilityStatus: "out_of_stock",
              quantity: null,
              leadTimeMinutes: null,
            },
            {
              id: "v-2",
              sku: "JOL-2",
              name: "Large",
              optionValues: {},
              position: 1,
              status: "active",
              amountMinor: 1200000,
              compareAtMinor: null,
              taxBehavior: "unspecified",
              availabilityStatus: "preorder",
              quantity: null,
              leadTimeMinutes: 30,
            },
          ],
          media: [
            {
              id: "m-1",
              url: "https://cdn.example.test/jollof.jpg",
              altText: "Jollof",
              contentType: "image/jpeg",
            },
          ],
        },
      ],
    };
  }
  if (path.includes("/delivery/options")) {
    return {
      storefrontId: "sf-1",
      timeZone: "Africa/Lagos",
      zones: [
        {
          id: "z-1",
          name: "Delivery zone",
          currencyCode: "NGN",
          deliveryEnabled: true,
          collectionEnabled: false,
          deliveryFeeMinor: 50000,
          minimumOrderMinor: 300000,
          freeDeliveryThresholdMinor: 1500000,
          leadTimeMinutes: 35,
          capacityPerSlot: 4,
          slots: [],
          collectionPoints: [],
        },
        {
          id: "z-2",
          name: "Pickup zone",
          currencyCode: "NGN",
          deliveryEnabled: false,
          collectionEnabled: true,
          deliveryFeeMinor: 0,
          minimumOrderMinor: 0,
          freeDeliveryThresholdMinor: null,
          leadTimeMinutes: 0,
          capacityPerSlot: null,
          slots: [],
          collectionPoints: [
            {
              id: "point-2",
              name: "Kitchen counter",
              addressLine: "12 Market Lane",
              instructions: null,
            },
          ],
        },
      ],
    };
  }
  if (path.includes("/policies")) {
    return [
      {
        id: "privacy-1",
        policyType: "privacy",
        version: "1.0",
        effectiveAt: "2026-12-01T00:00:00.000Z",
        contentHash: "abcdefgh",
        documentUrl: "https://example.test/privacy",
      },
    ];
  }
  return { countries: [{ code: "NG", name: "Nigeria" }], states: [], lgas: [], localities: [] };
}

describe("public storefront data mapping", () => {
  const original = { ...process.env };

  beforeEach(() => {
    Object.assign(process.env, env);
    jest.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      return new Response(JSON.stringify(payload(url)), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    process.env = { ...original };
  });

  it("uses the first available variant and preserves per-option availability", async () => {
    const data = await loadPublicStorefrontData("acceptance-store");
    expect(data).not.toBeNull();
    const product = data!.products[0];
    expect(product.priceMinor).toBe(1200000);
    expect(product.availability).toBe("preorder");
    expect(product.prepTime).toBe("30 min");
    expect(product.variants.map((variant) => [variant.name, variant.availability])).toEqual([
      ["Standard", "out_of_stock"],
      ["Large", "preorder"],
    ]);
    expect(product.badges).toContain("Pre-order");
  });

  it("aggregates delivery and collection across active zones and keeps public config", async () => {
    const data = await loadPublicStorefrontData("acceptance-store");
    expect(data!.delivery).toMatchObject({
      enabled: true,
      collectionEnabled: true,
      collectionPointId: "point-2",
      zoneId: "z-2",
      feeMinor: 50000,
      minimumOrderMinor: 300000,
      freeDeliveryThresholdMinor: 1500000,
      leadTimeMinutes: 35,
    });
    expect(data!.delivery.areas).toEqual(["Delivery zone", "Pickup zone"]);
    expect(data!.brand.heroTitle).toBe("Cooked over fire");
    expect(data!.brand.accent).toBe("#123456");
    expect(data!.servicePeriods).toHaveLength(1);
  });

  it("reports a not-configured state instead of a missing storefront when template env is absent", async () => {
    delete process.env.STOREFRONT_TEMPLATE_SLUG;
    await expect(loadPublicStorefrontData("acceptance-store")).rejects.toBeInstanceOf(
      StorefrontTemplateNotConfiguredError,
    );
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
