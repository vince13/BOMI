import { createServer, type Server } from "node:http";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type BrowserContext } from "@playwright/test";

test.setTimeout(90_000);

const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BUSINESS = "a2000000-0000-4000-8000-000000000001";
const STOREFRONT = "a5000000-0000-4000-8000-000000000001";
const BRANCH = "a3000000-0000-4000-8000-000000000001";
const MANAGER = "11111111-1111-4111-8111-111111111111";
const READER = "22222222-2222-4222-8222-222222222222";

const screenshotDir = path.resolve(
  process.cwd(),
  "../../docs/implementation/storefront-commerce/screenshots",
);

type Order = {
  id: string;
  reference: string;
  status: string;
  paymentStatus: string;
  currencyCode: string;
  subtotalMinor: number;
  deliveryFeeMinor: number;
  discountMinor: number;
  taxMinor: number;
  totalMinor: number;
  fulfilmentMethod: "delivery" | "collection";
  requestedFor: string | null;
  placedAt: string;
  cancelledAt: string | null;
  storefrontId: string;
  storefrontName: string;
  storefrontSlug: string;
  businessId: string;
  branchId: string | null;
  branchName: string | null;
  contactName: string;
  contactEmail: string | null;
  contactPhone: string | null;
  deliveryAddress: Record<string, unknown> | null;
  deliveryZoneName: string | null;
  collectionPointName: string | null;
  assignedUserAccountId: string | null;
  assignedToName: string | null;
  allowedTransitions: string[];
  events: Array<{
    eventType: string;
    actorType: string;
    occurredAt: string;
    fromStatus?: string | null;
    toStatus?: string | null;
    reason?: string | null;
    assignedToName?: string | null;
  }>;
  lines: Array<{
    productId: string;
    variantId: string;
    sku: string;
    quantity: number;
    unitPriceMinor: number;
    lineTotalMinor: number;
    productName: string;
    variantName: string;
    optionValues: Record<string, unknown>;
  }>;
};

function transitions(status: string, fulfilment: "delivery" | "collection"): string[] {
  const map: Record<string, string[]> = {
    pending: ["confirmed", "cancelled", "rejected"],
    confirmed: ["preparing", "cancelled"],
    preparing: ["ready", "cancelled"],
    ready: ["out_for_delivery", "completed", "cancelled"],
    out_for_delivery: ["completed", "cancelled"],
  };
  return (map[status] ?? []).filter((next) => {
    if (next === "out_for_delivery") return fulfilment === "delivery";
    if (next === "completed" && fulfilment === "delivery") return status === "out_for_delivery";
    if (next === "completed" && fulfilment === "collection") return status === "ready";
    return true;
  });
}

function seedOrders(): Order[] {
  return [
    {
      id: "order-1",
      reference: "ORD-SCORD001",
      status: "pending",
      paymentStatus: "not_required",
      currencyCode: "NGN",
      subtotalMinor: 850000,
      deliveryFeeMinor: 50000,
      discountMinor: 0,
      taxMinor: 0,
      totalMinor: 900000,
      fulfilmentMethod: "delivery",
      requestedFor: "2026-12-21T09:00:00.000Z",
      placedAt: "2026-12-14T18:30:00.000Z",
      cancelledAt: null,
      storefrontId: STOREFRONT,
      storefrontName: "Acceptance Atelier",
      storefrontSlug: "acceptance-atelier",
      businessId: BUSINESS,
      branchId: BRANCH,
      branchName: "Abakaliki branch",
      contactName: "Ada Customer",
      contactEmail: "ada@example.test",
      contactPhone: "08000000001",
      deliveryAddress: {
        recipientName: "Ada Customer",
        phone: "08000000001",
        line1: "12 Market Lane",
        landmark: "Blue gate",
      },
      deliveryZoneName: "Abakaliki central",
      collectionPointName: null,
      assignedUserAccountId: null,
      assignedToName: null,
      allowedTransitions: transitions("pending", "delivery"),
      events: [
        {
          eventType: "order_placed",
          actorType: "customer",
          occurredAt: "2026-12-14T18:30:00.000Z",
        },
      ],
      lines: [
        {
          productId: "p-1",
          variantId: "v-1",
          sku: "JOL-001",
          quantity: 1,
          unitPriceMinor: 850000,
          lineTotalMinor: 850000,
          productName: "Smoked Jollof Rice",
          variantName: "With grilled chicken",
          optionValues: { size: "large" },
        },
      ],
    },
    {
      id: "order-2",
      reference: "ORD-SCORD002",
      status: "completed",
      paymentStatus: "not_required",
      currencyCode: "NGN",
      subtotalMinor: 350000,
      deliveryFeeMinor: 0,
      discountMinor: 0,
      taxMinor: 0,
      totalMinor: 350000,
      fulfilmentMethod: "collection",
      requestedFor: null,
      placedAt: "2026-12-13T12:00:00.000Z",
      cancelledAt: null,
      storefrontId: STOREFRONT,
      storefrontName: "Acceptance Atelier",
      storefrontSlug: "acceptance-atelier",
      businessId: BUSINESS,
      branchId: null,
      branchName: null,
      contactName: "Bola Collection",
      contactEmail: "bola@example.test",
      contactPhone: "08000000002",
      deliveryAddress: null,
      deliveryZoneName: null,
      collectionPointName: "Atelier counter",
      assignedUserAccountId: MANAGER,
      assignedToName: "Bomi Manager",
      allowedTransitions: [],
      events: [
        {
          eventType: "status_completed",
          actorType: "operator",
          occurredAt: "2026-12-13T12:40:00.000Z",
          fromStatus: "ready",
          toStatus: "completed",
          reason: "Collected at counter",
        },
        {
          eventType: "order_placed",
          actorType: "customer",
          occurredAt: "2026-12-13T12:00:00.000Z",
        },
      ],
      lines: [
        {
          productId: "p-2",
          variantId: "v-2",
          sku: "PLA-001",
          quantity: 1,
          unitPriceMinor: 350000,
          lineTotalMinor: 350000,
          productName: "Pepper-Glazed Plantain",
          variantName: "Standard",
          optionValues: {},
        },
      ],
    },
  ];
}

function roleFor(
  authorization: string | undefined,
): "manager" | "reader" | "none" | "unauthenticated" {
  const token = authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return "unauthenticated";
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1]!, "base64url").toString("utf8")) as {
      role?: string;
    };
    if (payload.role === "reader") return "reader";
    if (payload.role === "manager") return "manager";
    return "none";
  } catch {
    return "unauthenticated";
  }
}

function fakeToken(role: "manager" | "reader" | "none"): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      sub: role === "reader" ? READER : MANAGER,
      email: role === "reader" ? "reader@example.test" : "manager@example.test",
      name: role === "reader" ? "Read Only" : "Bomi Manager",
      role,
      exp: 4_000_000_000,
    }),
  ).toString("base64url");
  return `${header}.${payload}.signature`;
}

async function addSession(context: BrowserContext, role: "manager" | "reader" | "none") {
  await context.addCookies([
    { name: "bomi_access_token", value: fakeToken(role), domain: "127.0.0.1", path: "/" },
    { name: "bomi_tenant_id", value: TENANT, domain: "127.0.0.1", path: "/" },
  ]);
}

function send(res: import("node:http").ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

test.describe.configure({ mode: "serial" });

test.describe("SC-ORD operator orders workspace", () => {
  let server: Server;
  let orders: Order[] = [];

  test.beforeAll(async () => {
    mkdirSync(screenshotDir, { recursive: true });
    orders = seedOrders();
    server = createServer(async (req, res) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1:4000");
      const role = roleFor(req.headers.authorization);
      if (role === "unauthenticated")
        return send(res, 401, { code: "unauthenticated", message: "Sign in." });
      const permissions =
        role === "manager"
          ? ["commerce.order.read", "commerce.order.manage", "commerce.storefront.write"]
          : role === "reader"
            ? ["commerce.order.read"]
            : [];
      const permissionRows = permissions.map((code) => ({
        code,
        scope_type: "tenant",
        scope_id: null,
        source: "explicit",
      }));

      if (url.pathname === "/api/v1/auth/session") {
        return send(res, 200, {
          userAccountId: role === "reader" ? READER : MANAGER,
          tenantId: TENANT,
          displayName: role === "reader" ? "Read Only" : "Bomi Manager",
        });
      }
      if (url.pathname === "/api/v1/tenants") {
        return send(res, 200, [{ tenantId: TENANT, legalName: "Acceptance Tenant" }]);
      }
      if (url.pathname === "/api/v1/operational/effective-permissions") {
        return send(res, 200, permissionRows);
      }
      if (url.pathname.startsWith("/api/v1/organisation/")) {
        if (url.pathname.endsWith("/branches")) {
          return send(res, 200, [{ id: BRANCH, name: "Abakaliki branch" }]);
        }
        return send(res, 200, []);
      }
      if (url.pathname === "/api/v1/commerce/storefronts") {
        return send(res, 200, [
          {
            id: STOREFRONT,
            name: "Acceptance Atelier",
            slug: "acceptance-atelier",
            status: "active",
            publicationState: "published",
            businessId: BUSINESS,
            businessName: "Acceptance Business",
            publicConfig: {},
          },
        ]);
      }
      if (url.pathname === "/api/v1/commerce/order-operators") {
        if (role !== "manager")
          return send(res, 403, {
            code: "permission_denied",
            message: "Permission is not granted.",
          });
        return send(res, 200, [
          { id: MANAGER, displayName: "Bomi Manager" },
          { id: READER, displayName: "Read Only" },
        ]);
      }
      if (url.pathname === "/api/v1/commerce/orders" && req.method === "GET") {
        const q = (url.searchParams.get("q") ?? "").toLowerCase();
        const status = url.searchParams.get("status") ?? "";
        const storefrontId = url.searchParams.get("storefrontId") ?? "";
        const branchId = url.searchParams.get("branchId") ?? "";
        const fulfilment = url.searchParams.get("fulfilmentMethod") ?? "";
        const filtered = orders.filter((order) => {
          if (
            q &&
            !`${order.reference} ${order.contactName} ${order.contactEmail} ${order.contactPhone}`
              .toLowerCase()
              .includes(q)
          )
            return false;
          if (status && order.status !== status) return false;
          if (storefrontId && order.storefrontId !== storefrontId) return false;
          if (branchId && order.branchId !== branchId) return false;
          if (fulfilment && order.fulfilmentMethod !== fulfilment) return false;
          return true;
        });
        return send(res, 200, filtered);
      }
      const statusMatch = url.pathname.match(/^\/api\/v1\/commerce\/orders\/([^/]+)\/status$/);
      if (statusMatch && req.method === "POST") {
        if (role !== "manager")
          return send(res, 403, {
            code: "permission_denied",
            message: "Permission is not granted.",
          });
        let raw = "";
        for await (const chunk of req) raw += chunk;
        const body = JSON.parse(raw || "{}") as { status?: string; reason?: string };
        const order = orders.find((row) => row.id === decodeURIComponent(statusMatch[1]!));
        if (!order)
          return send(res, 404, { code: "order_not_found", message: "Order was not found." });
        if (!body.status || !order.allowedTransitions.includes(body.status)) {
          return send(res, 409, {
            code: "order_status_not_allowed",
            message: "Order status is not allowed.",
          });
        }
        const next = body.status;
        if (
          next === "completed" &&
          order.status !== "ready" &&
          order.status !== "out_for_delivery"
        ) {
          return send(res, 409, {
            code: "order_status_not_allowed",
            message: "Order status is not allowed.",
          });
        }
        const previous = order.status;
        order.status = next;
        order.allowedTransitions = transitions(next, order.fulfilmentMethod);
        if (next === "cancelled") order.cancelledAt = "2026-12-14T19:00:00.000Z";
        order.events.push({
          eventType: `status_${next}`,
          actorType: "operator",
          occurredAt: "2026-12-14T19:00:00.000Z",
          fromStatus: previous,
          toStatus: next,
          reason: body.reason ?? null,
        });
        return send(res, 200, order);
      }
      const assignMatch = url.pathname.match(/^\/api\/v1\/commerce\/orders\/([^/]+)\/assign$/);
      if (assignMatch && req.method === "POST") {
        if (role !== "manager")
          return send(res, 403, {
            code: "permission_denied",
            message: "Permission is not granted.",
          });
        let raw = "";
        for await (const chunk of req) raw += chunk;
        const body = JSON.parse(raw || "{}") as { assignedUserAccountId?: string | null };
        const order = orders.find((row) => row.id === decodeURIComponent(assignMatch[1]!));
        if (!order)
          return send(res, 404, { code: "order_not_found", message: "Order was not found." });
        order.assignedUserAccountId = body.assignedUserAccountId ?? null;
        order.assignedToName =
          order.assignedUserAccountId === READER
            ? "Read Only"
            : order.assignedUserAccountId === MANAGER
              ? "Bomi Manager"
              : null;
        order.events.push({
          eventType: "order_assigned",
          actorType: "operator",
          occurredAt: "2026-12-14T19:05:00.000Z",
          assignedToName: order.assignedToName,
        });
        return send(res, 200, order);
      }
      const detailMatch = url.pathname.match(/^\/api\/v1\/commerce\/orders\/([^/]+)$/);
      if (detailMatch && req.method === "GET") {
        const order = orders.find((row) => row.id === decodeURIComponent(detailMatch[1]!));
        return order
          ? send(res, 200, order)
          : send(res, 404, { code: "order_not_found", message: "Order was not found." });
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

  test.beforeEach(() => {
    orders = seedOrders();
  });

  test("lists, filters, opens an order, updates status and assigns an operator", async ({
    context,
    page,
  }) => {
    await addSession(context, "manager");
    await page.setViewportSize({ width: 1440, height: 980 });
    await page.goto("/orders");
    await expect(page.getByRole("heading", { name: "Orders, calmly handled." })).toBeVisible();
    await expect(page.getByRole("link", { name: "ORD-SCORD001" })).toBeVisible();
    await expect(page.getByRole("link", { name: "ORD-SCORD002" })).toBeVisible();
    await expect(page.getByText("Ada Customer")).toBeVisible();
    await expect(page.getByText(/New/).first()).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotDir, "orders-list-desktop.png"),
      fullPage: false,
    });

    await page.getByLabel("Search").fill("ORD-SCORD001");
    await page.getByLabel("Status").selectOption("pending");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page).toHaveURL(/q=ORD-SCORD001/);
    await expect(page.getByRole("link", { name: "ORD-SCORD001" })).toBeVisible();
    await expect(page.getByRole("link", { name: "ORD-SCORD002" })).toHaveCount(0);

    await page.getByRole("link", { name: "Open order" }).click();
    await expect(page.getByRole("heading", { name: "ORD-SCORD001" })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByRole("heading", { name: "What the customer ordered." })).toBeVisible();
    await expect(page.getByText("Smoked Jollof Rice").first()).toBeVisible();
    await expect(page.getByText("12 Market Lane")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Event history." })).toBeVisible();
    await expect(page.getByText(/Order placed/)).toBeVisible();
    await page.screenshot({
      path: path.join(screenshotDir, "orders-detail-desktop.png"),
      fullPage: false,
    });
    await page.waitForLoadState("networkidle");

    await page.getByLabel(/Action note/).fill("Kitchen confirmed by phone");
    const statusResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/bomi/commerce/orders/order-1/status") &&
        response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Accept order" }).click();
    expect((await statusResponse).status()).toBe(200);
    await expect(page.getByText("Kitchen confirmed by phone")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/Status updated to Accepted/)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("button", { name: "Start preparing" })).toBeVisible({
      timeout: 15_000,
    });

    const assignResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/bomi/commerce/orders/order-1/assign") &&
        response.request().method() === "POST",
    );
    await page.getByLabel("Assigned operator").selectOption(READER);
    expect((await assignResponse).status()).toBe(200);
    await expect(page.getByText(/Assigned to Read Only/).first()).toBeVisible({ timeout: 15_000 });
  });

  test("keeps read-only and restricted states explicit and mobile usable", async ({
    context,
    page,
  }) => {
    await addSession(context, "reader");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/orders");
    await expect(page.getByRole("heading", { name: "Orders, calmly handled." })).toBeVisible();
    await expect(page.getByText(/Read-only access/)).toBeVisible();
    await page.getByRole("link", { name: "ORD-SCORD001" }).click();
    await expect(page.getByText(/read-only access to this order/i)).toBeVisible();
    await expect(page.getByRole("button", { name: "Accept order" })).toHaveCount(0);
    await page.screenshot({
      path: path.join(screenshotDir, "orders-detail-mobile.png"),
      fullPage: false,
    });

    const restrictedContext = await page.context().browser()!.newContext();
    await addSession(restrictedContext, "none");
    const restrictedPage = await restrictedContext.newPage();
    await restrictedPage.goto("http://127.0.0.1:3100/orders");
    await expect(restrictedPage.getByRole("heading", { name: "Access restricted" })).toBeVisible();
    await restrictedContext.close();
  });

  test("shows empty state for unmatched filters", async ({ context, page }) => {
    await addSession(context, "manager");
    await page.goto("/orders?q=NO-SUCH-ORDER");
    await expect(
      page.getByRole("heading", { name: "No orders match these filters." }),
    ).toBeVisible();
  });
});
