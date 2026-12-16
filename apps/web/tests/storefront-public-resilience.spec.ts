import { createServer, type Server } from "node:http";
import { expect, test } from "@playwright/test";

test.setTimeout(90_000);
test.describe.configure({ mode: "serial" });

const enabled =
  process.env.BOMI_STOREFRONT_RESILIENCE_E2E === "1" &&
  process.env.STOREFRONT_TEMPLATE_SLUG === "acceptance-store";

let mockStorefrontName = "Resilience Kitchen";

function send(res: import("node:http").ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function payload(pathname: string) {
  if (pathname === "/api/v1/storefront/catalogue") {
    return {
      storefront: {
        id: "sf-1",
        name: mockStorefrontName,
        slug: "acceptance-store",
        currencyCode: "NGN",
        timeZone: "Africa/Lagos",
        publicConfig: {
          heroTitle: "Fresh from the test kitchen",
          accentColor: "#b95b35",
        },
      },
      mediaConfigured: false,
      revision: "2026-12-15T00:00:00.000Z",
      servicePeriods: [],
      products: [
        {
          id: "p-1",
          slug: "resilience-dish",
          name: "Resilience Dish",
          description: "A test dish.",
          productType: "menu_item",
          status: "active",
          attributes: {},
          categoryId: null,
          categorySlug: null,
          categoryName: null,
          currencyCode: "NGN",
          priceListId: "pl-1",
          variants: [
            {
              id: "v-1",
              sku: "RES-1",
              name: "Standard",
              optionValues: {},
              position: 0,
              status: "active",
              amountMinor: 500000,
              compareAtMinor: null,
              taxBehavior: "unspecified",
              availabilityStatus: "in_stock",
              quantity: null,
              leadTimeMinutes: null,
            },
          ],
          media: [
            {
              id: "m-1",
              url: "https://images.example.test/resilience-dish.jpg",
              altText: "Resilience Dish",
              contentType: "image/jpeg",
            },
          ],
        },
      ],
    };
  }
  if (pathname === "/api/v1/storefront/delivery/options") {
    return {
      storefrontId: "sf-1",
      timeZone: "Africa/Lagos",
      capabilities: { delivery: true, collection: false },
      delivery: {
        serviceEnabled: true,
        available: true,
        coverageConfigured: true,
        hasActiveSlots: true,
        reason: null,
      },
      collection: { available: false, reason: "capability_disabled", points: [] },
      zones: [
        {
          id: "z-1",
          name: "Smoke zone",
          currencyCode: "NGN",
          deliveryEnabled: true,
          deliveryAvailable: true,
          coverageConfigured: true,
          hasActiveSlots: true,
          collectionEnabled: false,
          deliveryFeeMinor: 50000,
          minimumOrderMinor: 0,
          freeDeliveryThresholdMinor: null,
          leadTimeMinutes: 30,
          capacityPerSlot: null,
          coverageAreas: [
            {
              coverageLevel: "locality",
              stateId: "state-ebonyi",
              lgaId: "lga-abakaliki",
              localityId: "loc-covered",
            },
          ],
          slots: [
            {
              id: "slot-1",
              dayOfWeek: 1,
              startTime: "09:00",
              endTime: "17:00",
              cutoffMinutes: 0,
              capacity: 5,
            },
          ],
          collectionPoints: [],
        },
      ],
    };
  }
  if (pathname === "/api/v1/storefront/policies") {
    return [
      {
        id: "privacy-1",
        policyType: "privacy",
        version: "1.0",
        effectiveAt: "2026-12-01T00:00:00.000Z",
        contentHash: "resilience-privacy-hash",
        documentUrl: "https://example.test/privacy",
      },
    ];
  }
  if (pathname === "/api/v1/storefront/geography") {
    return {
      countries: [{ code: "NG", name: "Nigeria" }],
      states: [
        { id: "state-ebonyi", countryCode: "NG", code: "EB", name: "Ebonyi" },
        { id: "state-other", countryCode: "NG", code: "OT", name: "Other State" },
      ],
      lgas: [
        { id: "lga-abakaliki", stateId: "state-ebonyi", code: "EB-01", name: "Abakaliki" },
        { id: "lga-other", stateId: "state-other", code: "OT-01", name: "Other LGA" },
      ],
      localities: [
        {
          id: "loc-covered",
          lgaId: "lga-abakaliki",
          parentId: null,
          level: "community",
          name: "Achara Nkaleke",
          aliases: [],
        },
        {
          id: "loc-other",
          lgaId: "lga-abakaliki",
          parentId: null,
          level: "community",
          name: "Other Community",
          aliases: [],
        },
      ],
    };
  }
  return null;
}

test.describe("public storefront resilience", () => {
  test.skip(!enabled, "Requires local storefront template env; see test command in report.");

  let server: Server | undefined;
  let mode: "healthy" | "timeout" | "503" = "healthy";
  const requests: Array<{ method: string; path: string }> = [];

  test.beforeAll(async () => {
    if (!enabled) return;
    server = createServer(async (req, res) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1:4000");
      requests.push({ method: req.method ?? "", path: url.pathname });
      if (mode === "timeout") {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        if (!res.writableEnded) send(res, 200, payload(url.pathname));
        return;
      }
      if (mode === "503") {
        send(res, 503, { code: "upstream_unavailable", message: "Upstream temporarily busy." });
        return;
      }
      const body = payload(url.pathname);
      if (!body) return send(res, 404, { code: "not_found", message: "Not found." });
      send(res, 200, body);
    });
    await new Promise<void>((resolve) => server!.listen(4000, "127.0.0.1", () => resolve()));
  });

  test.afterAll(async () => {
    if (!server) return;
    await new Promise<void>((resolve, reject) =>
      server!.close((error) => (error ? reject(error) : resolve())),
    );
  });

  test.beforeEach(() => {
    requests.length = 0;
    mode = "healthy";
    mockStorefrontName = "Resilience Kitchen";
  });

  test("renders the configured storefront when the upstream is healthy", async ({ page }) => {
    const response = await page.goto("/store/acceptance-store");
    expect(response?.status()).toBe(200);
    await expect(page.getByText("Resilience Kitchen").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Fresh from the test kitchen" })).toBeVisible();
    await expect(page.getByText("Resilience Dish").first()).toBeVisible();
    await expect(page.getByText("Storefront not found.")).toHaveCount(0);
    await expect(page.getByText("This storefront is temporarily unavailable.")).toHaveCount(0);
    expect(requests.length).toBeGreaterThan(0);
    expect(requests.every((entry) => entry.method === "GET")).toBe(true);
    expect(requests.every((entry) => entry.path.startsWith("/api/v1/storefront/"))).toBe(true);
    const reloaded = await page.reload();
    expect(reloaded?.status()).toBe(200);
    await expect(page.getByText("Resilience Kitchen").first()).toBeVisible();
  });

  test("returns HTTP 404 and genuine not-found UI for an incorrect slug", async ({ page }) => {
    const response = await page.goto("/store/incorrect-slug");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Storefront not found." })).toBeVisible();
    await expect(page.getByText("This storefront is temporarily unavailable.")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Open design preview" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Storefront setup" })).toBeVisible();
    expect(requests).toHaveLength(0);
  });

  test("returns HTTP 404 for a malformed slug without calling the upstream API", async ({
    page,
  }) => {
    const response = await page.goto("/store/!!not-a-valid-slug!!");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Storefront not found." })).toBeVisible();
    expect(requests).toHaveLength(0);
  });

  test("keeps HTTP 404 after direct refresh on a missing storefront", async ({ page }) => {
    const first = await page.goto("/store/incorrect-slug");
    expect(first?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Storefront not found." })).toBeVisible();
    const second = await page.reload();
    expect(second?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Storefront not found." })).toBeVisible();
    expect(requests).toHaveLength(0);
  });

  test("shows temporary unavailability for an upstream timeout", async ({ page }) => {
    mode = "timeout";
    await page.goto("/store/acceptance-store");
    await expect(
      page.getByRole("heading", { name: "This storefront is temporarily unavailable." }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "The storefront is taking longer than expected to respond. Please wait a moment and try again.",
      ),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Try again" })).toHaveAttribute(
      "href",
      "/store/acceptance-store",
    );
    await expect(page.getByText("Storefront not found.")).toHaveCount(0);
  });

  test("shows temporary unavailability for upstream 503", async ({ page }) => {
    mode = "503";
    await page.goto("/store/acceptance-store");
    await expect(
      page.getByRole("heading", { name: "This storefront is temporarily unavailable." }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Try again" })).toBeVisible();
    await expect(page.getByText("Storefront not found.")).toHaveCount(0);
    expect(requests.length).toBeGreaterThan(0);
  });

  test("keeps header actions usable with no horizontal overflow at 390px for a long business name", async ({
    page,
  }) => {
    mockStorefrontName =
      "The Extraordinarily Long Synthetic Staging Kitchen and Neighbourhood Table Collective";
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/store/acceptance-store");
    await expect(page.getByRole("heading", { name: "Fresh from the test kitchen" })).toBeVisible();
    const metrics = await page.evaluate(() => ({
      documentWidth: document.documentElement.scrollWidth,
      bodyWidth: document.body.scrollWidth,
      viewportWidth: window.innerWidth,
    }));
    expect(metrics.documentWidth).toBeLessThanOrEqual(metrics.viewportWidth);
    expect(metrics.bodyWidth).toBeLessThanOrEqual(metrics.viewportWidth);
    await expect(page.getByRole("button", { name: "Open menu" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Open bag, 0 items" })).toBeVisible();
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("navigation", { name: "Mobile storefront" })).toBeVisible();
    await page.getByRole("button", { name: "Open bag, 0 items" }).click();
    await expect(page.getByRole("heading", { name: "Your bag is empty." })).toBeVisible();
  });

  test("keeps desktop header actions visible and usable with no horizontal overflow for a long business name", async ({
    page,
  }) => {
    mockStorefrontName =
      "The Extraordinarily Long Synthetic Staging Kitchen and Neighbourhood Table Collective";
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/store/acceptance-store");
    await expect(page.getByRole("heading", { name: "Fresh from the test kitchen" })).toBeVisible();
    const metrics = await page.evaluate(() => ({
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
    }));
    expect(metrics.documentWidth).toBeLessThanOrEqual(metrics.viewportWidth);
    const brand = page.getByRole("button", { name: /home$/ }).first();
    await expect(brand).toBeVisible();
    await expect(brand).toHaveAttribute("title", mockStorefrontName);
    await expect(page.getByRole("button", { name: "View menu" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Open bag, 0 items" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Storefront" })).toBeVisible();
    await page.getByRole("button", { name: "View menu" }).click();
    await expect(page.getByRole("heading", { name: "Fresh from the test kitchen" })).toBeVisible();
  });

  test("shows configured delivery coverage and slots while hiding collection when the capability is disabled", async ({
    page,
  }) => {
    await page.goto("/store/acceptance-store");
    await page.getByRole("button", { name: "View Resilience Dish" }).first().click();
    await page.getByRole("button", { name: /^Add to bag ·/ }).click();
    await expect(page.getByRole("heading", { name: "Your bag." })).toBeVisible();
    await page.getByRole("button", { name: "Continue to checkout" }).click();
    await expect(page.getByRole("heading", { name: "Almost at the table." })).toBeVisible();
    const deliveryButton = page.getByRole("button", { name: /^Delivery/ });
    await expect(deliveryButton).toBeEnabled();
    await expect(deliveryButton).toContainText("₦500 · 30 min");
    await expect(page.getByText(/Available delivery slots: Monday 09:00–17:00/)).toBeVisible();
    const collectionButton = page.getByRole("button", { name: /^Collection/ });
    await expect(collectionButton).toBeDisabled();
    await expect(collectionButton).toContainText("Collection is not enabled for this storefront.");
    const stateOptions = await page.locator("#sf-state option").allTextContents();
    expect(stateOptions).toEqual(["Ebonyi"]);
    const lgaOptions = await page.locator("#sf-lga option").allTextContents();
    expect(lgaOptions).toEqual(["Select LGA", "Abakaliki"]);
    await page.locator("#sf-lga").selectOption("lga-abakaliki");
    const localityOptions = await page.locator("#sf-locality option").allTextContents();
    expect(localityOptions).toEqual(["Select area", "Achara Nkaleke"]);
    await expect(
      page.getByText(/Select your town or area to check delivery coverage/),
    ).toBeVisible();
    await page.locator("#sf-locality").selectOption("loc-covered");
    await expect(page.getByText(/Select your town or area to check delivery coverage/)).toHaveCount(
      0,
    );
    await page.getByLabel("Full name").fill("Ada Coverage");
    await page.getByLabel("Phone").fill("08000000000");
    await page.getByLabel("Street address").fill("1 Synthetic Staging Road");
    await page.getByRole("checkbox").first().check();
    await expect(page.getByRole("button", { name: /Place order · ₦5,500/ })).toBeEnabled();
    expect(requests.every((entry) => entry.method === "GET")).toBe(true);
  });

  test("shows the image fallback when an external product image becomes unavailable", async ({
    page,
  }) => {
    await page.route("https://images.example.test/**", (route) => route.abort());
    await page.goto("/store/acceptance-store");
    await expect(page.getByRole("heading", { name: "Fresh from the test kitchen" })).toBeVisible();
    await page.getByRole("button", { name: "View Resilience Dish" }).first().click();
    const fallback = page.locator('[role="img"][aria-label="Resilience Dish"]').first();
    await expect(fallback).toBeVisible();
    await expect(fallback).toContainText("Resilience Dish");
  });

  test("preserves the /store/demo sample preview without calling the upstream API", async ({
    page,
  }) => {
    mode = "503";
    const response = await page.goto("/store/demo");
    expect(response?.status()).toBe(200);
    await expect(
      page.getByRole("heading", { name: "Food with a little fire in it." }),
    ).toBeVisible();
    await expect(page.getByText(/Sample storefront/i).first()).toBeVisible();
    expect(requests).toHaveLength(0);
  });
});
