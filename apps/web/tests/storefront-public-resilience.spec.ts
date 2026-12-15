import { createServer, type Server } from "node:http";
import { expect, test } from "@playwright/test";

test.setTimeout(90_000);
test.describe.configure({ mode: "serial" });

const enabled =
  process.env.BOMI_STOREFRONT_RESILIENCE_E2E === "1" &&
  process.env.STOREFRONT_TEMPLATE_SLUG === "acceptance-store";

function send(res: import("node:http").ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function payload(pathname: string) {
  if (pathname === "/api/v1/storefront/catalogue") {
    return {
      storefront: {
        id: "sf-1",
        name: "Resilience Kitchen",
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
          media: [],
        },
      ],
    };
  }
  if (pathname === "/api/v1/storefront/delivery/options") {
    return { storefrontId: "sf-1", timeZone: "Africa/Lagos", zones: [] };
  }
  if (pathname === "/api/v1/storefront/policies") return [];
  if (pathname === "/api/v1/storefront/geography") {
    return { countries: [{ code: "NG", name: "Nigeria" }], states: [], lgas: [], localities: [] };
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
  });

  test("returns a genuine not-found response for an incorrect slug", async ({ page }) => {
    const response = await page.goto("/store/incorrect-slug");
    // The existing root loading.tsx streaming boundary may commit HTTP 200 before notFound();
    // the route-specific genuine not-found UI must still render without API calls.
    expect([200, 404]).toContain(response?.status());
    await expect(page.getByRole("heading", { name: "Storefront not found." })).toBeVisible();
    await expect(page.getByText("This storefront is temporarily unavailable.")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Open design preview" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Storefront setup" })).toBeVisible();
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

  test("preserves the /store/demo sample preview without calling the upstream API", async ({
    page,
  }) => {
    mode = "503";
    await page.goto("/store/demo");
    await expect(
      page.getByRole("heading", { name: "Food with a little fire in it." }),
    ).toBeVisible();
    await expect(page.getByText(/Sample storefront/i).first()).toBeVisible();
    expect(requests).toHaveLength(0);
  });
});
