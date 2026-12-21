import { createServer, type Server } from "node:http";
import { expect, test, type BrowserContext } from "@playwright/test";

test.setTimeout(120_000);
test.describe.configure({ mode: "serial" });

const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BUSINESS = "a2000000-0000-4000-8000-000000000001";
const MANAGER = "11111111-1111-4111-8111-111111111111";
const NEW_STOREFRONT = "a5000000-0000-4000-8000-000000000011";
const EXISTING_STOREFRONT = "127c440f-a853-4794-a00b-53dacaed8564";
const CREATED_STOREFRONT = "a5000000-0000-4000-8000-000000000099";

type FixtureMode = "empty" | "new" | "existing";
let fixtureMode: FixtureMode = "empty";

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

function newWebsiteStorefront() {
  return {
    id: NEW_STOREFRONT,
    tenantId: TENANT,
    businessId: BUSINESS,
    businessName: "Acceptance Foods",
    legalEntityName: "Acceptance Foods Ltd",
    branchId: null,
    name: "Acceptance Atelier",
    slug: "acceptance-atelier",
    status: "active",
    publicationState: "unpublished",
    defaultCurrency: "NGN",
    timeZone: "Africa/Lagos",
    publicConfig: {
      websiteOnboardingRoute: "new_website",
      tagline: "A neighbourhood kitchen, cooked over flame.",
      contactEmail: "hello@acceptance.test",
      address: "12 Market Lane, Abakaliki, Ebonyi",
    },
    capabilities: [{ capability: "catalogue", enabled: true, config: {} }],
    domains: [{ id: "domain-new", hostname: "atelier.example.test", isPrimary: true, status: "active" }],
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
  };
}

function existingWebsiteStorefront() {
  return {
    id: EXISTING_STOREFRONT,
    tenantId: TENANT,
    businessId: BUSINESS,
    businessName: "D Sams Oven & Table",
    legalEntityName: "D Sams Oven & Table",
    branchId: null,
    name: "D Sams Oven & Table",
    slug: "d-sams-oven-and-table",
    status: "active",
    publicationState: "unpublished",
    defaultCurrency: "NGN",
    timeZone: "Africa/Lagos",
    publicConfig: {
      websiteOnboardingRoute: "existing_website",
      existingWebsiteUrl: "https://dsamsovenandtable.com",
      retainExistingWebsiteImagery: true,
      contactEmail: "hello@dsamsovenandtable.com",
      contactPhone: "07048311757",
      address: "Court Area Okposi",
      tagline: "Good food. Warm moments.",
    },
    capabilities: [{ capability: "catalogue", enabled: true, config: {} }],
    domains: [
      { id: "domain-existing", hostname: "dsamsovenandtable.com", isPrimary: true, status: "active" },
    ],
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
  };
}

test.describe("Route-aware storefront onboarding", () => {
  let server: Server;

  test.beforeAll(async () => {
    server = createServer(async (req, res) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1:4003");
      if (url.pathname === "/__fixture") {
        fixtureMode = (url.searchParams.get("mode") as FixtureMode) || "empty";
        return send(res, 200, { mode: fixtureMode });
      }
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
      if (url.pathname === "/api/v1/organisation/branches") return send(res, 200, []);
      if (url.pathname.startsWith("/api/v1/organisation/")) return send(res, 200, []);

      const current =
        fixtureMode === "existing"
          ? existingWebsiteStorefront()
          : fixtureMode === "new"
            ? newWebsiteStorefront()
            : null;

      if (url.pathname === "/api/v1/commerce/storefronts" && req.method === "GET") {
        return send(res, 200, current ? [current] : []);
      }
      if (url.pathname === "/api/v1/commerce/storefronts" && req.method === "POST") {
        let body = "";
        for await (const chunk of req) body += chunk;
        const parsed = JSON.parse(body) as { publicConfig?: Record<string, unknown>; domain?: string };
        fixtureMode = parsed.publicConfig?.websiteOnboardingRoute === "existing_website" ? "existing" : "new";
        const created =
          fixtureMode === "existing"
            ? { ...existingWebsiteStorefront(), id: CREATED_STOREFRONT }
            : { ...newWebsiteStorefront(), id: CREATED_STOREFRONT };
        return send(res, 201, created);
      }
      if (current && url.pathname === `/api/v1/commerce/storefronts/${current.id}` && req.method === "GET") {
        return send(res, 200, current);
      }
      if (url.pathname === `/api/v1/commerce/storefronts/${CREATED_STOREFRONT}` && req.method === "GET") {
        return send(
          res,
          200,
          fixtureMode === "existing"
            ? { ...existingWebsiteStorefront(), id: CREATED_STOREFRONT }
            : { ...newWebsiteStorefront(), id: CREATED_STOREFRONT },
        );
      }
      if (req.method === "PATCH" && url.pathname.startsWith("/api/v1/commerce/storefronts/")) {
        return send(res, 200, current ?? existingWebsiteStorefront());
      }
      if (url.pathname === "/api/v1/commerce/products") return send(res, 200, []);
      if (url.pathname === "/api/v1/commerce/categories") return send(res, 200, []);
      if (url.pathname === "/api/v1/commerce/price-lists") return send(res, 200, []);
      if (url.pathname === "/api/v1/commerce/delivery-zones") return send(res, 200, []);
      if (url.pathname === "/api/v1/commerce/policy-versions") return send(res, 200, []);
      if (url.pathname === "/api/v1/commerce/service-periods") return send(res, 200, []);
      if (url.pathname.endsWith("/catalogue")) return send(res, 200, []);
      if (url.pathname.endsWith("/credentials")) {
        return send(res, 200, fixtureMode === "existing" ? [{ status: "active" }] : []);
      }
      if (url.pathname === "/api/v1/commerce/media") return send(res, 200, []);
      if (url.pathname === "/api/v1/commerce/geography") {
        return send(res, 200, { countries: [], states: [], lgas: [], localities: [] });
      }
      return send(res, 404, { code: "not_found", message: "Not found" });
    });
    await new Promise<void>((resolve) => server.listen(4003, "127.0.0.1", () => resolve()));
  });

  test.afterAll(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  });

  test("lets a new business choose website creation or an existing website", async ({
    context,
    page,
    request,
  }) => {
    await request.get("http://127.0.0.1:4003/__fixture?mode=empty");
    await addSession(context);
    await page.goto("/storefront", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "How should customers reach this business?" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Create a new website/ })).toBeVisible();
    await expect(async () => {
      await page.getByRole("button", { name: /Connect an existing website/ }).click();
      await expect(page.getByLabel("Existing website address")).toBeVisible({ timeout: 2_000 });
    }).toPass();
    await expect(async () => {
      await page.getByRole("button", { name: /Create a new website/ }).click();
      await expect(page.getByLabel("Tagline")).toBeVisible({ timeout: 2_000 });
    }).toPass();
  });

  test("keeps the new-website setup checklist", async ({ context, page, request }) => {
    await request.get("http://127.0.0.1:4003/__fixture?mode=new");
    await addSession(context);
    await page.goto(`/storefront/${NEW_STOREFRONT}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByText("New website setup")).toBeVisible();
    await expect(page.getByRole("heading", { name: "The essentials." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Appearance" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Publish storefront" })).toBeVisible();
    await page.goto(`/storefront/${NEW_STOREFRONT}/appearance`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Editorial Warm." })).toBeVisible();
  });

  test("treats D Sams as an existing website connection", async ({ context, page, request }) => {
    await request.get("http://127.0.0.1:4003/__fixture?mode=existing");
    await addSession(context);
    await page.goto("/storefront", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Existing website", { exact: true })).toBeVisible();
    await expect(page.getByText("Customer website: dsamsovenandtable.com")).toBeVisible();
    await page.goto(`/storefront/${EXISTING_STOREFRONT}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Existing website connected").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "D Sams Oven & Table" }).first()).toBeVisible();
    await expect(page.getByText("dsamsovenandtable.com").first()).toBeVisible();
    await expect(page.getByText("Already available").first()).toBeVisible();
    await expect(page.getByText("commerce onboarding gap")).toBeVisible();
    await expect(page.getByText("Existing website identified")).toBeVisible();
    await expect(page.getByRole("heading", { name: "The essentials." })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Publish BOMI commerce" })).toBeVisible();
    await page.goto(`/storefront/${EXISTING_STOREFRONT}/appearance`, { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: "Presentation stays on the current website." }),
    ).toBeVisible();
    await page.goto(`/storefront/${EXISTING_STOREFRONT}/catalogue`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Approve what customers can buy." })).toBeVisible();
    await expect(page.getByText("What the current website already has.")).toBeVisible();
    await expect(page.getByRole("button", { name: /Import .* website product/ })).toBeVisible();
  });
});
