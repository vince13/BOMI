import {
  DEFAULT_STOREFRONT_TEMPLATE_API_RETRY_COUNT,
  DEFAULT_STOREFRONT_TEMPLATE_API_TIMEOUT_MS,
  StorefrontTemplateNotConfiguredError,
  loadPublicStorefrontData,
  requestStorefrontPublic,
  storefrontTemplateApiRetryCount,
  storefrontTemplateApiTimeoutMs,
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
      capabilities: { delivery: true, collection: true },
      delivery: {
        serviceEnabled: true,
        available: true,
        coverageConfigured: true,
        hasActiveSlots: true,
        reason: null,
      },
      collection: {
        available: true,
        reason: null,
        points: [
          {
            id: "point-2",
            name: "Kitchen counter",
            addressLine: "12 Market Lane",
            instructions: null,
          },
        ],
      },
      zones: [
        {
          id: "z-1",
          name: "Delivery zone",
          currencyCode: "NGN",
          deliveryEnabled: true,
          deliveryAvailable: true,
          coverageConfigured: true,
          hasActiveSlots: true,
          collectionEnabled: false,
          deliveryFeeMinor: 50000,
          minimumOrderMinor: 300000,
          freeDeliveryThresholdMinor: 1500000,
          leadTimeMinutes: 35,
          capacityPerSlot: 4,
          coverageAreas: [
            {
              coverageLevel: "locality",
              stateId: "state-1",
              lgaId: "lga-1",
              localityId: "locality-1",
            },
          ],
          slots: [
            {
              id: "slot-1",
              dayOfWeek: 1,
              startTime: "09:00",
              endTime: "12:00",
              cutoffMinutes: 30,
              capacity: 4,
            },
          ],
          collectionPoints: [],
        },
        {
          id: "z-2",
          name: "Pickup zone",
          currencyCode: "NGN",
          deliveryEnabled: false,
          deliveryAvailable: false,
          coverageConfigured: false,
          hasActiveSlots: false,
          collectionEnabled: true,
          deliveryFeeMinor: 0,
          minimumOrderMinor: 0,
          freeDeliveryThresholdMinor: null,
          leadTimeMinutes: 0,
          capacityPerSlot: null,
          coverageAreas: [],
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
  return {
    countries: [{ code: "NG", name: "Nigeria" }],
    states: [{ id: "state-1", countryCode: "NG", code: "EB", name: "Ebonyi" }],
    lgas: [{ id: "lga-1", stateId: "state-1", code: "EB-01", name: "Abakaliki" }],
    localities: [
      {
        id: "locality-1",
        lgaId: "lga-1",
        parentId: null,
        level: "town",
        name: "Central",
        aliases: [],
      },
    ],
  };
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

  it("maps capability-driven delivery coverage, slots and collection points from the public API", async () => {
    const data = await loadPublicStorefrontData("acceptance-store");
    expect(data!.delivery).toMatchObject({
      serviceEnabled: true,
      available: true,
      reason: null,
      enabled: true,
      collectionEnabled: true,
      collectionPointId: "point-2",
      zoneId: "z-1",
      feeMinor: 50000,
      minimumOrderMinor: 300000,
      freeDeliveryThresholdMinor: 1500000,
      leadTimeMinutes: 35,
    });
    expect(data!.delivery.areas).toEqual(["Delivery zone", "Pickup zone"]);
    expect(data!.delivery.coverageAreas).toEqual([
      {
        coverageLevel: "locality",
        stateId: "state-1",
        lgaId: "lga-1",
        localityId: "locality-1",
      },
    ]);
    expect(data!.delivery.coverageLabels).toEqual(["Central, Abakaliki, Ebonyi"]);
    expect(data!.delivery.slots).toHaveLength(1);
    expect(data!.delivery.collectionPoints).toEqual([
      {
        id: "point-2",
        name: "Kitchen counter",
        addressLine: "12 Market Lane",
        instructions: null,
      },
    ]);
    expect(data!.brand.heroTitle).toBe("Cooked over fire");
    expect(data!.brand.accent).toBe("#123456");
    expect(data!.servicePeriods).toHaveLength(1);
  });

  it("does not expose collection when capability is disabled even if a zone flag is true", async () => {
    jest.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const body = payload(url);
      if (url.includes("/delivery/options")) {
        const deliveryBody = body as { zones: Array<{ id: string }> };
        return new Response(
          JSON.stringify({
            ...(body as Record<string, unknown>),
            capabilities: { delivery: true, collection: false },
            collection: { available: false, reason: "capability_disabled", points: [] },
            zones: deliveryBody.zones.map((zone) => ({
              ...zone,
              collectionEnabled: false,
              collectionPoints: [],
            })),
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    const data = await loadPublicStorefrontData("acceptance-store");
    expect(data!.delivery.collectionEnabled).toBe(false);
    expect(data!.delivery.collectionPointId).toBeNull();
    expect(data!.delivery.collectionPoints).toEqual([]);
    expect(data!.delivery.collectionReason).toBe("capability_disabled");
  });

  it("reports delivery as unavailable when no coverage areas exist, even if a zone is enabled", async () => {
    jest.spyOn(global, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const body = payload(url);
      if (url.includes("/delivery/options")) {
        const deliveryBody = body as { zones: Array<{ id: string }> };
        return new Response(
          JSON.stringify({
            ...(body as Record<string, unknown>),
            delivery: {
              serviceEnabled: true,
              available: false,
              coverageConfigured: false,
              hasActiveSlots: false,
              reason: "no_coverage",
            },
            zones: deliveryBody.zones.map((zone) => ({
              ...zone,
              deliveryAvailable: false,
              coverageConfigured: false,
              hasActiveSlots: false,
              coverageAreas: [],
              slots: [],
            })),
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    const data = await loadPublicStorefrontData("acceptance-store");
    expect(data!.delivery).toMatchObject({
      serviceEnabled: true,
      available: false,
      enabled: false,
      reason: "no_coverage",
      coverageConfigured: false,
      hasActiveSlots: false,
      coverageAreas: [],
      slots: [],
    });
  });

  it("reports a not-configured state instead of a missing storefront when template env is absent", async () => {
    delete process.env.STOREFRONT_TEMPLATE_SLUG;
    await expect(loadPublicStorefrontData("acceptance-store")).rejects.toBeInstanceOf(
      StorefrontTemplateNotConfiguredError,
    );
    expect(global.fetch).not.toHaveBeenCalled();
  });
});

describe("storefront template timeout configuration", () => {
  it("uses a cold-start-tolerant default and safe fallback for invalid values", () => {
    expect(DEFAULT_STOREFRONT_TEMPLATE_API_TIMEOUT_MS).toBe(45_000);
    expect(storefrontTemplateApiTimeoutMs({})).toBe(45_000);
    expect(storefrontTemplateApiTimeoutMs({ STOREFRONT_TEMPLATE_API_TIMEOUT_MS: "60000" })).toBe(
      60_000,
    );
    expect(storefrontTemplateApiTimeoutMs({ STOREFRONT_TEMPLATE_API_TIMEOUT_MS: "250" })).toBe(250);
    expect(
      storefrontTemplateApiTimeoutMs({ STOREFRONT_TEMPLATE_API_TIMEOUT_MS: "2147483647" }),
    ).toBe(2_147_483_647);
    for (const invalid of ["", "abc", "0", "-10", "12.5", "60000ms", "2147483648"]) {
      expect(storefrontTemplateApiTimeoutMs({ STOREFRONT_TEMPLATE_API_TIMEOUT_MS: invalid })).toBe(
        45_000,
      );
    }
  });

  it("allows deployment-specific retry budgets with a safe default and fallback", () => {
    expect(DEFAULT_STOREFRONT_TEMPLATE_API_RETRY_COUNT).toBe(1);
    expect(storefrontTemplateApiRetryCount({})).toBe(1);
    expect(storefrontTemplateApiRetryCount({ STOREFRONT_TEMPLATE_API_RETRY_COUNT: "0" })).toBe(0);
    expect(storefrontTemplateApiRetryCount({ STOREFRONT_TEMPLATE_API_RETRY_COUNT: "2" })).toBe(2);
    expect(storefrontTemplateApiRetryCount({ STOREFRONT_TEMPLATE_API_RETRY_COUNT: "10" })).toBe(10);
    for (const invalid of ["", "abc", "-1", "1.5", "11", "9999999999"]) {
      expect(
        storefrontTemplateApiRetryCount({ STOREFRONT_TEMPLATE_API_RETRY_COUNT: invalid }),
      ).toBe(1);
    }
  });
});

describe("storefront template request resilience and failure classification", () => {
  const originalEnv = { ...process.env };
  const testEnv = {
    STOREFRONT_TEMPLATE_SLUG: "acceptance-store",
    STOREFRONT_TEMPLATE_KEY_PREFIX: "sf_00000000000000aa",
    STOREFRONT_TEMPLATE_SIGNING_SECRET: "test-signing-secret",
    BOMI_API_URL: "https://api.example.test",
    STOREFRONT_TEMPLATE_API_TIMEOUT_MS: "25",
  };

  beforeEach(() => {
    Object.assign(process.env, testEnv);
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  it("returns null for an unknown slug without calling the API", async () => {
    const fetchSpy = jest
      .spyOn(global, "fetch")
      .mockRejectedValue(new Error("API should not be called for an unknown slug"));
    await expect(loadPublicStorefrontData("wrong-store")).resolves.toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("retries one transient GET 503 with a fresh nonce and succeeds", async () => {
    const requests: Array<{ url: string; headers: Record<string, string> }> = [];
    jest.spyOn(global, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      requests.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
      if (requests.length === 1) {
        return new Response(
          JSON.stringify({ code: "temporarily_unavailable", message: "Upstream busy." }),
          { status: 503, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });

    await expect(
      requestStorefrontPublic<{ ok: boolean }>("/api/v1/storefront/catalogue"),
    ).resolves.toEqual({ ok: true });
    expect(requests).toHaveLength(2);
    expect(requests[0]!.headers["x-storefront-nonce"]).not.toBe(
      requests[1]!.headers["x-storefront-nonce"],
    );
    expect(requests[0]!.headers["x-storefront-signature"]).not.toBe(
      requests[1]!.headers["x-storefront-signature"],
    );
    expect(console.error).toHaveBeenCalledTimes(1);
    const log = JSON.parse(String((console.error as jest.Mock).mock.calls[0]![0]));
    expect(log).toMatchObject({
      event: "storefront_template_request_failed",
      category: "upstream_unavailable",
      endpoint: "/api/v1/storefront/catalogue",
      upstreamStatus: 503,
      attempt: 1,
      maxAttempts: 2,
      willRetry: true,
    });
  });

  it("retries one GET timeout with a fresh nonce and succeeds", async () => {
    const headers: Array<Record<string, string>> = [];
    jest.spyOn(global, "fetch").mockImplementation(async (_input, init) => {
      headers.push((init?.headers ?? {}) as Record<string, string>);
      if (headers.length === 1) {
        throw Object.assign(new Error("The operation timed out."), { name: "TimeoutError" });
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });

    await expect(
      requestStorefrontPublic<{ ok: boolean }>("/api/v1/storefront/catalogue"),
    ).resolves.toEqual({ ok: true });
    expect(headers).toHaveLength(2);
    expect(headers[0]!["x-storefront-nonce"]).not.toBe(headers[1]!["x-storefront-nonce"]);
    expect(headers[0]!["x-storefront-signature"]).not.toBe(headers[1]!["x-storefront-signature"]);
  });

  it("bounds timeout retries and exposes a safe unavailable error", async () => {
    let calls = 0;
    jest.spyOn(global, "fetch").mockImplementation(async () => {
      calls += 1;
      throw Object.assign(new Error("The operation timed out."), { name: "TimeoutError" });
    });

    await expect(requestStorefrontPublic("/api/v1/storefront/catalogue")).rejects.toMatchObject({
      name: "StorefrontUnavailableError",
      category: "timeout",
    });
    expect(calls).toBe(2);
    const logs = (console.error as jest.Mock).mock.calls.map((call) => JSON.parse(String(call[0])));
    expect(logs.map((entry) => [entry.category, entry.upstreamStatus, entry.willRetry])).toEqual([
      ["timeout", null, true],
      ["timeout", null, false],
    ]);
  });

  it("bounds transient 503 retries and preserves the upstream request error", async () => {
    let calls = 0;
    jest.spyOn(global, "fetch").mockImplementation(async () => {
      calls += 1;
      return new Response(
        JSON.stringify({ code: "upstream_unavailable", message: "Upstream temporarily busy." }),
        { status: 503, headers: { "content-type": "application/json" } },
      );
    });

    await expect(requestStorefrontPublic("/api/v1/storefront/policies")).rejects.toMatchObject({
      name: "StorefrontRequestError",
      status: 503,
      code: "upstream_unavailable",
      failureCategory: "upstream_unavailable",
    });
    expect(calls).toBe(2);
  });

  it("does not retry non-transient 500 responses", async () => {
    let calls = 0;
    jest.spyOn(global, "fetch").mockImplementation(async () => {
      calls += 1;
      return new Response(JSON.stringify({ code: "storefront_request_failed" }), {
        status: 500,
        headers: { "content-type": "application/json" },
      });
    });

    await expect(requestStorefrontPublic("/api/v1/storefront/catalogue")).rejects.toMatchObject({
      status: 500,
      failureCategory: "upstream_unavailable",
    });
    expect(calls).toBe(1);
  });

  it("does not retry a POST request on a transient 503", async () => {
    let calls = 0;
    jest.spyOn(global, "fetch").mockImplementation(async () => {
      calls += 1;
      return new Response(JSON.stringify({ code: "storefront_request_failed" }), {
        status: 503,
        headers: { "content-type": "application/json" },
      });
    });

    await expect(
      requestStorefrontPublic("/api/v1/storefront/quotes", { method: "POST", body: {} }),
    ).rejects.toMatchObject({ status: 503 });
    expect(calls).toBe(1);
  });

  it("preserves authentication failure status and code without retrying", async () => {
    let calls = 0;
    jest.spyOn(global, "fetch").mockImplementation(async () => {
      calls += 1;
      return new Response(
        JSON.stringify({
          code: "storefront_unauthorized",
          message: "Storefront authentication is required.",
        }),
        { status: 401, headers: { "content-type": "application/json" } },
      );
    });

    await expect(requestStorefrontPublic("/api/v1/storefront/catalogue")).rejects.toMatchObject({
      name: "StorefrontRequestError",
      status: 401,
      code: "storefront_unauthorized",
      failureCategory: "upstream_rejected",
    });
    expect(calls).toBe(1);
  });

  it("honours STOREFRONT_TEMPLATE_API_RETRY_COUNT=0 without retrying", async () => {
    process.env.STOREFRONT_TEMPLATE_API_RETRY_COUNT = "0";
    let calls = 0;
    jest.spyOn(global, "fetch").mockImplementation(async () => {
      calls += 1;
      return new Response(JSON.stringify({ code: "storefront_request_failed" }), {
        status: 503,
        headers: { "content-type": "application/json" },
      });
    });

    await expect(requestStorefrontPublic("/api/v1/storefront/catalogue")).rejects.toMatchObject({
      status: 503,
    });
    expect(calls).toBe(1);
  });

  it("classifies an upstream unpublished storefront 404 as not found", async () => {
    jest.spyOn(global, "fetch").mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            code: "storefront_not_published",
            message: "Storefront is not published.",
          }),
          { status: 404, headers: { "content-type": "application/json" } },
        ),
    );

    await expect(requestStorefrontPublic("/api/v1/storefront/catalogue")).rejects.toMatchObject({
      status: 404,
      code: "storefront_not_published",
      failureCategory: "not_found",
    });
  });

  it("classifies network errors as temporary unavailability without retrying", async () => {
    let calls = 0;
    jest.spyOn(global, "fetch").mockImplementation(async () => {
      calls += 1;
      throw new TypeError("fetch failed");
    });

    await expect(requestStorefrontPublic("/api/v1/storefront/catalogue")).rejects.toMatchObject({
      name: "StorefrontUnavailableError",
      category: "network_error",
    });
    expect(calls).toBe(1);
  });

  it("emits sanitized structured logs without secrets, signatures, guest tokens or references", async () => {
    jest.spyOn(global, "fetch").mockImplementation(async () => {
      throw Object.assign(new Error("timeout"), { name: "TimeoutError" });
    });

    await expect(
      requestStorefrontPublic("/api/v1/storefront/orders/ORD-SENSITIVE123?x=secret-query", {
        method: "GET",
        guestToken: "guest-secret-token",
      }),
    ).rejects.toMatchObject({ category: "timeout" });

    const logs = (console.error as jest.Mock).mock.calls.map((call) => String(call[0]));
    expect(logs).toHaveLength(2);
    for (const line of logs) {
      const entry = JSON.parse(line);
      expect(entry).toMatchObject({
        event: "storefront_template_request_failed",
        category: "timeout",
        endpoint: "/api/v1/storefront/orders/:reference",
        upstreamStatus: null,
      });
    }
    const joined = logs.join("\n");
    expect(joined).not.toContain("ORD-SENSITIVE123");
    expect(joined).not.toContain("secret-query");
    expect(joined).not.toContain("guest-secret-token");
    expect(joined).not.toContain("test-signing-secret");
    expect(joined).not.toContain("x-storefront-signature");
    expect(joined).not.toContain("x-storefront-key");
    expect(joined).not.toContain("authorization");
  });
});
