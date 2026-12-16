import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

function acceptDialogs(page: Page) {
  page.on("dialog", async (dialog) => {
    await dialog.accept();
  });
}

/** Confirmed opt-out POST (BFF + signed storefront API). Page must already show the confirm affordance. */
async function submitOptOut(
  page: Page,
  slug: string,
  token: string,
) {
  const apiResponse = await page.request.post(
    `/api/store/${encodeURIComponent(slug)}/notifications/opt-out`,
    {
      headers: { "content-type": "application/json", "x-bomi-request": "1" },
      data: { token },
    },
  );
  expect(apiResponse.status()).toBe(200);
  const body = (await apiResponse.json()) as { result: string; channel: string | null };
  return { body, headers: apiResponse.headers() };
}

test.setTimeout(180_000);
test.describe.configure({ mode: "serial" });

const TENANT = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BUSINESS = "a2000000-0000-4000-8000-000000000001";
const BRANCH = "a3000000-0000-4000-8000-000000000001";
const STOREFRONT = "a5000000-0000-4000-8000-000000000001";
const MANAGER = "11111111-1111-4111-8111-111111111111";
const SLUG = "acceptance-store";

const screenshotDir = path.resolve(
  process.cwd(),
  "../../docs/implementation/storefront-commerce/screenshots",
);

const optOutEnabled =
  process.env.BOMI_NOTIFICATION_OPT_OUT_E2E === "1" &&
  process.env.STOREFRONT_TEMPLATE_SLUG === SLUG;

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

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {};
  }
}

interface NotificationRow {
  id: string;
  storefrontId: string;
  orderReference: string;
  eventCode: string;
  channel: "email" | "sms";
  status: string;
  recipientMasked: string;
  templateCode: string;
  templateVersion: string;
  attemptCount: number;
  maxAttempts: number;
  requeueCount: number;
  nextAttemptAt: string | null;
  providerOutcome: string | null;
  safeErrorCode: string | null;
  suppressedReason: string | null;
  sentAt: string | null;
  failedAt: string | null;
  deadLetterAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface PreferenceRow {
  id: string;
  storefrontId: string;
  customerId: string;
  customerMasked: string;
  channel: "email" | "sms";
  category: "order_status";
  optedOut: boolean;
  source: "customer_link" | "operator";
  updatedAt: string;
}

interface SuppressionRow {
  id: string;
  channel: "email" | "sms";
  recipientMasked: string;
  reason: "hard_bounce" | "complaint" | "manual";
  status: "active" | "revoked";
  createdAt: string;
  revokedAt: string | null;
}

function seedNotifications(): NotificationRow[] {
  const now = "2026-12-15T10:00:00.000Z";
  return [
    {
      id: "notification-1",
      storefrontId: STOREFRONT,
      orderReference: "ORD-NOTIF001",
      eventCode: "order_placed",
      channel: "email",
      status: "queued",
      recipientMasked: "c***@example.test",
      templateCode: "order_status_email_v1",
      templateVersion: "1",
      attemptCount: 0,
      maxAttempts: 5,
      requeueCount: 0,
      nextAttemptAt: now,
      providerOutcome: null,
      safeErrorCode: null,
      suppressedReason: null,
      sentAt: null,
      failedAt: null,
      deadLetterAt: null,
      cancelledAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "notification-2",
      storefrontId: STOREFRONT,
      orderReference: "ORD-NOTIF002",
      eventCode: "status_preparing",
      channel: "email",
      status: "failed",
      recipientMasked: "d***@example.test",
      templateCode: "order_status_email_v1",
      templateVersion: "1",
      attemptCount: 5,
      maxAttempts: 5,
      requeueCount: 0,
      nextAttemptAt: now,
      providerOutcome: "mock_permanent_failure",
      safeErrorCode: "mock_permanent_failure",
      suppressedReason: null,
      sentAt: null,
      failedAt: now,
      deadLetterAt: null,
      cancelledAt: null,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function seedTemplates() {
  const events = [
    "order_placed",
    "status_confirmed",
    "status_preparing",
    "status_ready",
    "status_out_for_delivery",
    "status_completed",
    "status_cancelled",
    "status_rejected",
  ];
  const templates = [];
  for (const channel of ["email", "sms"] as const) {
    const code = channel === "email" ? "order_status_email_v1" : "order_status_sms_v1";
    for (const eventCode of events) {
      templates.push({
        code,
        eventCode,
        channel,
        version: "1",
        name: `Order status (${channel}) — ${eventCode}`,
        description: `Built-in ${channel} template for ${eventCode}. Read-only; editing and test sends are deferred.`,
        sampleSubject: `Sample ${eventCode} subject`,
        sampleBody: `Sample ${eventCode} body for ORD-1A2B3C4D`,
        preview: `Sample ${eventCode} subject\n\nSample ${eventCode} body for ORD-1A2B3C4D`,
      });
    }
  }
  return templates;
}

let notificationMockServer: Server | undefined;

const optOutRequests: Array<{
  token: string;
  key: string;
  timestamp: string;
  nonce: string;
  signature: string;
}> = [];
const optOutTokensUsed = new Set<string>();

test.describe("SC-NOT notification operator workspace (mock API)", () => {
  let settings = {
    id: null as string | null,
    storefrontId: STOREFRONT,
    enabled: false,
    emailEnabled: true,
    smsEnabled: false,
    updatedAt: null as string | null,
    providerMode: "mock",
    workerConfigured: false,
    recipientHashConfigured: true,
  };
  let notifications: NotificationRow[] = [];
  let preferences: PreferenceRow[] = [];
  let suppressions: SuppressionRow[] = [];
  let canOperate = true;
  let mode: "normal" | "settingsDenied" | "listReloadError" | "empty" = "normal";
  let listDelayMs = 0;
  let listRequests = 0;
  const requests: Array<{ method: string; path: string; query: string; body?: unknown }> = [];
  const templates = seedTemplates();

  function resetState() {
    settings = {
      id: null,
      storefrontId: STOREFRONT,
      enabled: false,
      emailEnabled: true,
      smsEnabled: false,
      updatedAt: null,
      providerMode: "mock",
      workerConfigured: false,
      recipientHashConfigured: true,
    };
    notifications = seedNotifications();
    preferences = [
      {
        id: "pref-1",
        storefrontId: STOREFRONT,
        customerId: "ca000000-0000-4000-8000-000000000301",
        customerMasked: "c***@example.test",
        channel: "email",
        category: "order_status",
        optedOut: false,
        source: "operator",
        updatedAt: "2026-12-15T10:00:00.000Z",
      },
    ];
    suppressions = [
      {
        id: "supp-1",
        channel: "email",
        recipientMasked: "b***@example.test",
        reason: "manual",
        status: "active",
        createdAt: "2026-12-15T10:00:00.000Z",
        revokedAt: null,
      },
      {
        id: "supp-2",
        channel: "email",
        recipientMasked: "p***@example.test",
        reason: "complaint",
        status: "active",
        createdAt: "2026-12-15T10:00:00.000Z",
        revokedAt: null,
      },
    ];
    canOperate = true;
    mode = "normal";
    listDelayMs = 0;
    listRequests = 0;
    requests.length = 0;
  }

  test.beforeAll(async () => {
    mkdirSync(screenshotDir, { recursive: true });
    notificationMockServer = createServer(async (req, res) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1:4000");
      const method = req.method ?? "GET";
      const body = method === "GET" ? undefined : await readJson(req);
      requests.push({ method, path: url.pathname, query: url.search, body });

      if (url.pathname === "/api/v1/commerce/storefronts" && method === "GET") {
        return send(res, 200, [
          {
            id: STOREFRONT,
            name: "Acceptance Atelier",
            slug: SLUG,
            status: "active",
            publicationState: "published",
          },
        ]);
      }
      if (url.pathname === `/api/v1/commerce/storefronts/${STOREFRONT}` && method === "GET") {
        return send(res, 200, {
          id: STOREFRONT,
          businessId: BUSINESS,
          branchId: BRANCH,
          name: "Acceptance Atelier",
          businessName: "Acceptance Foods",
          slug: SLUG,
          status: "active",
          publicationState: "published",
        });
      }
      if (url.pathname === "/api/v1/auth/session" && method === "GET") {
        return send(res, 200, { userAccountId: MANAGER, tenantId: TENANT });
      }
      if (url.pathname === "/api/v1/organisation/legal-entities" && method === "GET") {
        return send(res, 200, [{ id: "le-1", legal_name: "Acceptance Foods" }]);
      }
      if (url.pathname === "/api/v1/operational/effective-permissions") {
        return send(res, 200, [
          { code: "commerce.storefront.write", scope_type: "business", scope_id: BUSINESS },
          { code: "commerce.notification.read", scope_type: "business", scope_id: BUSINESS },
          ...(canOperate
            ? [{ code: "commerce.notification.operate", scope_type: "business", scope_id: BUSINESS }]
            : []),
        ]);
      }
      if (url.pathname === "/api/v1/commerce/notifications/settings") {
        if (method === "GET") {
          if (mode === "settingsDenied") {
            return send(res, 403, {
              code: "permission_denied",
              message: "Permission is not granted.",
            });
          }
          return send(res, 200, settings);
        }
        if (method === "PUT") {
          if (!canOperate) {
            return send(res, 403, { code: "permission_denied", message: "Permission is not granted." });
          }
          const enabled = Boolean(body?.enabled);
          const emailEnabled = Boolean(body?.emailEnabled);
          const smsEnabled = Boolean(body?.smsEnabled);
          if (enabled && !emailEnabled && !smsEnabled) {
            return send(res, 400, {
              code: "notification_setting_invalid",
              message: "At least one delivery channel must be enabled before notifications can be enabled.",
            });
          }
          settings = {
            ...settings,
            id: "settings-1",
            enabled,
            emailEnabled,
            smsEnabled,
            updatedAt: "2026-12-15T11:30:00.000Z",
          };
          return send(res, 200, settings);
        }
      }
      if (url.pathname === "/api/v1/commerce/notifications/templates" && method === "GET") {
        return send(res, 200, templates);
      }
      if (url.pathname === "/api/v1/commerce/notifications/preferences") {
        if (method === "GET") {
          return send(res, 200, preferences);
        }
        if (method === "PUT") {
          if (!canOperate) {
            return send(res, 403, { code: "permission_denied", message: "Permission is not granted." });
          }
          const customerId = String(body?.customerId ?? "");
          const channel = (body?.channel as "email" | "sms") ?? "email";
          const optedOut = Boolean(body?.optedOut);
          const existing = preferences.find(
            (row) => row.customerId === customerId && row.channel === channel,
          );
          if (existing) {
            existing.optedOut = optedOut;
            existing.source = "operator";
            existing.updatedAt = "2026-12-15T11:31:00.000Z";
            return send(res, 200, existing);
          }
          const created: PreferenceRow = {
            id: `pref-${preferences.length + 1}`,
            storefrontId: STOREFRONT,
            customerId,
            customerMasked: "n***@example.test",
            channel,
            category: "order_status",
            optedOut,
            source: "operator",
            updatedAt: "2026-12-15T11:31:00.000Z",
          };
          preferences = [created, ...preferences];
          return send(res, 200, created);
        }
      }
      if (url.pathname === "/api/v1/commerce/notifications/suppressions") {
        if (method === "GET") {
          return send(res, 200, suppressions);
        }
        if (method === "POST") {
          if (!canOperate) {
            return send(res, 403, { code: "permission_denied", message: "Permission is not granted." });
          }
          const recipient = String(body?.recipient ?? "");
          if (!recipient.includes("@")) {
            return send(res, 400, { code: "validation_failed", message: "A valid email address is required." });
          }
          const created: SuppressionRow = {
            id: `supp-${suppressions.length + 1}`,
            channel: "email",
            recipientMasked: `${recipient.slice(0, 1)}***@${recipient.split("@")[1]}`,
            reason: "manual",
            status: "active",
            createdAt: "2026-12-15T11:32:00.000Z",
            revokedAt: null,
          };
          suppressions = [created, ...suppressions];
          return send(res, 201, created);
        }
      }
      const revokeMatch = /^\/api\/v1\/commerce\/notifications\/suppressions\/([^/]+)\/revoke$/.exec(
        url.pathname,
      );
      if (revokeMatch && method === "POST") {
        const row = suppressions.find((entry) => entry.id === revokeMatch[1]);
        if (!row) {
          return send(res, 404, { code: "notification_suppression_not_found", message: "Not found." });
        }
        if (row.status !== "active") {
          return send(res, 409, {
            code: "notification_suppression_not_active",
            message: "This suppression is no longer active.",
          });
        }
        row.status = "revoked";
        row.revokedAt = "2026-12-15T11:33:00.000Z";
        return send(res, 200, row);
      }
      if (
        url.pathname === "/api/v1/commerce/notifications" &&
        method === "GET"
      ) {
        listRequests += 1;
        if (mode === "listReloadError" && listRequests > 1) {
          return send(res, 500, {
            code: "notification_intent_failed",
            message: "Notifications could not be loaded.",
          });
        }
        if (listDelayMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, listDelayMs));
        }
        if (mode === "empty") return send(res, 200, []);
        let rows = [...notifications];
        const reference = url.searchParams.get("orderReference");
        if (reference) rows = rows.filter((row) => row.orderReference === reference);
        const status = url.searchParams.get("status");
        if (status) rows = rows.filter((row) => row.status === status);
        const channel = url.searchParams.get("channel");
        if (channel) rows = rows.filter((row) => row.channel === channel);
        const eventType = url.searchParams.get("eventType");
        if (eventType) rows = rows.filter((row) => row.eventCode === eventType);
        return send(res, 200, rows);
      }
      const detailMatch = /^\/api\/v1\/commerce\/notifications\/([^/]+)$/.exec(url.pathname);
      if (detailMatch && method === "GET") {
        const row = notifications.find((entry) => entry.id === detailMatch[1]);
        if (!row) return send(res, 404, { code: "notification_not_found", message: "Not found." });
        return send(res, 200, {
          ...row,
          customerId: "ca000000-0000-4000-8000-000000000301",
          attempts:
            row.id === "notification-2"
              ? [
                  {
                    id: "attempt-1",
                    attemptNo: 1,
                    outcome: "mock_permanent_failure",
                    providerMessageId: null,
                    errorCode: "mock_permanent_failure",
                    retryAfterSeconds: null,
                    nextAttemptAt: null,
                    createdAt: "2026-12-15T10:05:00.000Z",
                  },
                ]
              : [],
        });
      }
      const retryMatch = /^\/api\/v1\/commerce\/notifications\/([^/]+)\/retry$/.exec(
        url.pathname,
      );
      if (retryMatch && method === "POST") {
        if (!canOperate) {
          return send(res, 403, { code: "permission_denied", message: "Permission is not granted." });
        }
        const row = notifications.find((entry) => entry.id === retryMatch[1]);
        if (!row) return send(res, 404, { code: "notification_not_found", message: "Not found." });
        if (!["failed", "dead_letter"].includes(row.status) || row.requeueCount >= 3) {
          return send(res, 409, {
            code: "notification_not_retryable",
            message: "This notification cannot be retried.",
          });
        }
        row.status = "retry_scheduled";
        row.attemptCount = 0;
        row.requeueCount += 1;
        row.nextAttemptAt = "2026-12-15T12:00:00.000Z";
        return send(res, 200, {
          id: row.id,
          status: row.status,
          attemptCount: row.attemptCount,
          requeueCount: row.requeueCount,
          nextAttemptAt: row.nextAttemptAt,
        });
      }
      const cancelMatch = /^\/api\/v1\/commerce\/notifications\/([^/]+)\/cancel$/.exec(
        url.pathname,
      );
      if (cancelMatch && method === "POST") {
        if (!canOperate) {
          return send(res, 403, { code: "permission_denied", message: "Permission is not granted." });
        }
        const row = notifications.find((entry) => entry.id === cancelMatch[1]);
        if (!row) return send(res, 404, { code: "notification_not_found", message: "Not found." });
        if (!["queued", "retry_scheduled"].includes(row.status)) {
          return send(res, 409, {
            code: "notification_not_cancellable",
            message: "This notification cannot be cancelled.",
          });
        }
        row.status = "cancelled";
        row.cancelledAt = "2026-12-15T12:01:00.000Z";
        return send(res, 200, { id: row.id, status: row.status, cancelledAt: row.cancelledAt });
      }
      if (url.pathname === "/api/v1/storefront/catalogue" && method === "GET") {
        return send(res, 200, {
          storefront: {
            id: STOREFRONT,
            name: "Acceptance Atelier",
            slug: SLUG,
            currencyCode: "NGN",
            timeZone: "Africa/Lagos",
            publicConfig: {},
          },
          mediaConfigured: false,
          revision: "2026-12-15T00:00:00.000Z",
          servicePeriods: [],
          products: [],
        });
      }
      if (url.pathname === "/api/v1/storefront/delivery/options" && method === "GET") {
        return send(res, 200, {
          storefrontId: STOREFRONT,
          timeZone: "Africa/Lagos",
          capabilities: { delivery: true, collection: false },
          delivery: {
            serviceEnabled: true,
            available: false,
            coverageConfigured: false,
            hasActiveSlots: false,
            reason: null,
          },
          collection: { available: false, reason: "capability_disabled", points: [] },
          zones: [],
        });
      }
      if (url.pathname === "/api/v1/storefront/policies" && method === "GET") {
        return send(res, 200, []);
      }
      if (url.pathname === "/api/v1/storefront/geography" && method === "GET") {
        return send(res, 200, { countries: [], states: [], lgas: [], localities: [] });
      }
      if (url.pathname === "/api/v1/storefront/notifications/opt-out" && method === "POST") {
        optOutRequests.push({
          token: String(body?.token ?? ""),
          key: String(req.headers["x-storefront-key"] ?? ""),
          timestamp: String(req.headers["x-storefront-timestamp"] ?? ""),
          nonce: String(req.headers["x-storefront-nonce"] ?? ""),
          signature: String(req.headers["x-storefront-signature"] ?? ""),
        });
        const token = String(body?.token ?? "");
        if (token === "valid-opt-out-token") {
          const alreadyUsed = optOutTokensUsed.has(token);
          optOutTokensUsed.add(token);
          return send(
            res,
            200,
            alreadyUsed
              ? { result: "used", channel: "email" }
              : { result: "opted_out", channel: "email" },
          );
        }
        if (token === "expired-opt-out-token") {
          return send(res, 200, { result: "expired", channel: "email" });
        }
        return send(res, 200, { result: "invalid", channel: null });
      }
      return send(res, 404, { code: "not_found", message: "Not found" });
    });
    await new Promise<void>((resolve) =>
      notificationMockServer!.listen(4000, "127.0.0.1", () => resolve()),
    );
  });

  test.beforeEach(() => {
    resetState();
  });

  test("renders mock-only banner, masked records, templates and section navigation", async ({
    context,
    page,
  }) => {
    await addSession(context);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/storefront/${STOREFRONT}/notifications`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Mock only — no real messages are sent." })).toBeVisible();
    await expect(page.getByTestId("worker-not-configured")).toBeVisible();
    await expect(page.getByTestId("notifications-list")).toBeVisible();
    await expect(page.getByTestId("notification-row")).toHaveCount(2);
    await expect(page.getByText("ORD-NOTIF001")).toBeVisible();
    const notificationList = page.getByTestId("notifications-list");
    await expect(notificationList.getByText("c***@example.test")).toBeVisible();
    await expect(notificationList.getByText("d***@example.test")).toBeVisible();
    await expect(page.getByRole("link", { name: "Notifications" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByTestId("notifications-templates-card")).toContainText(
      "order_status_email_v1 v1",
    );
    await expect(page.getByTestId("notifications-templates-card")).toContainText(
      "Read-only catalogue and samples.",
    );
    const listText = await notificationList.innerText();
    expect(listText).toContain("c***@example.test");
    expect(listText).not.toMatch(/[^*]@example\.test/);
    await page.screenshot({
      path: path.join(screenshotDir, "workspace-storefront-notifications-desktop.png"),
      fullPage: false,
    });
  });

  test("saves settings through the BFF with confirmation and reflects the saved state", async ({
    context,
    page,
  }) => {
    await addSession(context);
    acceptDialogs(page);
    await page.addInitScript(() => {
      window.confirm = () => true;
    });
    const permissionsLoaded = page.waitForResponse(
      (response) =>
        response.url().includes("/api/bomi/operational/effective-permissions") &&
        response.status() === 200,
    );
    await page.goto(`/storefront/${STOREFRONT}/notifications`, { waitUntil: "domcontentloaded" });
    await permissionsLoaded;
    await expect(page.getByTestId("notification-save-settings")).toBeEnabled();
    await expect(page.getByTestId("notification-enabled")).not.toBeChecked();
    await page.getByTestId("notification-enabled").check();
    const saveResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/bomi/commerce/notifications/settings") &&
        response.request().method() === "PUT",
    );
    await Promise.all([saveResponse, page.getByTestId("notification-save-settings").click()]);
    expect((await saveResponse).status()).toBe(200);
    await expect
      .poll(() =>
        requests.some(
          (entry) =>
            entry.method === "PUT" &&
            entry.path === "/api/v1/commerce/notifications/settings" &&
            entry.body !== undefined &&
            (entry.body as Record<string, unknown>).enabled === true,
        ),
      )
      .toBe(true);
    const put = requests.findLast(
      (entry) => entry.method === "PUT" && entry.path === "/api/v1/commerce/notifications/settings",
    );
    expect(put?.body).toEqual({
      storefrontId: STOREFRONT,
      enabled: true,
      emailEnabled: true,
      smsEnabled: false,
    });
    await expect(page.getByTestId("notifications-settings-card")).toContainText("Last updated");
    await expect(page.getByTestId("notification-enabled")).toBeChecked();
  });

  test("filters, opens detail, retries a failed notification and cancels a queued one", async ({
    context,
    page,
  }) => {
    await addSession(context);
    acceptDialogs(page);
    const permissionsLoaded = page.waitForResponse(
      (response) =>
        response.url().includes("/api/bomi/operational/effective-permissions") &&
        response.status() === 200,
    );
    await page.goto(`/storefront/${STOREFRONT}/notifications`, { waitUntil: "domcontentloaded" });
    await permissionsLoaded;

    const listCard = page.getByTestId("notifications-list-card");
    const referenceInput = listCard.getByPlaceholder("ORD-1A2B3C4D");
    await referenceInput.fill("ord-notif001");
    await listCard.locator("select").nth(0).selectOption("queued");
    await listCard.locator("select").nth(1).selectOption("email");
    await listCard.locator("select").nth(2).selectOption("order_placed");
    const filtered = page.waitForResponse(
      (response) =>
        response.url().includes("/api/bomi/commerce/notifications?") &&
        response.url().includes("orderReference=ORD-NOTIF001"),
    );
    await page.getByRole("button", { name: "Apply filters" }).click();
    expect((await filtered).status()).toBe(200);
    await expect(page.getByTestId("notification-row")).toHaveCount(1);
    const filterRequest = requests.findLast(
      (entry) =>
        entry.method === "GET" &&
        entry.path === "/api/v1/commerce/notifications" &&
        entry.query.includes("orderReference=ORD-NOTIF001"),
    );
    expect(filterRequest?.query).toContain("status=queued");
    expect(filterRequest?.query).toContain("channel=email");
    expect(filterRequest?.query).toContain("eventType=order_placed");

    await referenceInput.fill("");
    await listCard.locator("select").nth(0).selectOption("");
    await listCard.locator("select").nth(1).selectOption("");
    await listCard.locator("select").nth(2).selectOption("");
    const resetList = page.waitForResponse(
      (response) =>
        response.url().includes("/api/bomi/commerce/notifications?") &&
        !response.url().includes("orderReference="),
    );
    await page.getByRole("button", { name: "Apply filters" }).click();
    await resetList;
    await expect(page.getByTestId("notification-row")).toHaveCount(2);

    const failedRow = page.getByTestId("notification-row").filter({ hasText: "ORD-NOTIF002" });
    const detailResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/bomi/commerce/notifications/notification-2") &&
        response.request().method() === "GET",
    );
    await failedRow.getByRole("button", { name: "View" }).click();
    await detailResponse;
    await expect(page.getByTestId("notification-detail")).toContainText(
      "Attempt 1 · mock_permanent_failure",
    );
    const retryResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/bomi/commerce/notifications/notification-2/retry") &&
        response.request().method() === "POST",
    );
    await page.getByTestId("notification-retry").click();
    expect((await retryResponse).status()).toBe(200);
    await expect(page.getByTestId("notification-detail")).toContainText("retry_scheduled");
    await expect(page.getByTestId("notification-cancel")).toBeEnabled();
    const cancelResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/bomi/commerce/notifications/notification-2/cancel") &&
        response.request().method() === "POST",
    );
    await page.getByTestId("notification-cancel").click();
    expect((await cancelResponse).status()).toBe(200);
    await expect(page.getByTestId("notification-detail")).toContainText("cancelled");
    expect(
      requests.some(
        (entry) =>
          entry.method === "POST" &&
          entry.path === "/api/v1/commerce/notifications/notification-2/retry",
      ),
    ).toBe(true);
    expect(
      requests.some(
        (entry) =>
          entry.method === "POST" &&
          entry.path === "/api/v1/commerce/notifications/notification-2/cancel",
      ),
    ).toBe(true);
  });

  test("updates transactional preferences and manual suppressions without showing raw recipients", async ({
    context,
    page,
  }) => {
    await addSession(context);
    acceptDialogs(page);
    await page.addInitScript(() => {
      window.confirm = () => true;
    });
    const permissionsLoaded = page.waitForResponse(
      (response) =>
        response.url().includes("/api/bomi/operational/effective-permissions") &&
        response.status() === 200,
    );
    await page.goto(`/storefront/${STOREFRONT}/notifications`, { waitUntil: "domcontentloaded" });
    await permissionsLoaded;
    const preferences = page.getByTestId("preferences-list");
    await expect(preferences).toContainText("Allowed");
    const preferenceResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/bomi/commerce/notifications/preferences") &&
        response.request().method() === "PUT",
    );
    await preferences.getByRole("button", { name: "Opt out" }).click();
    expect((await preferenceResponse).status()).toBe(200);
    await expect(preferences).toContainText("Opted out");
    const preferencePut = requests.find(
      (entry) =>
        entry.method === "PUT" && entry.path === "/api/v1/commerce/notifications/preferences",
    );
    expect(preferencePut?.body).toMatchObject({
      storefrontId: STOREFRONT,
      channel: "email",
      category: "order_status",
      optedOut: true,
    });

    await page.getByTestId("suppression-recipient").fill("blocked.user@example.test");
    const suppressionResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/bomi/commerce/notifications/suppressions") &&
        response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Add suppression" }).click();
    expect((await suppressionResponse).status()).toBe(200);
    await expect(page.getByTestId("suppressions-list")).toContainText("b***@example.test");
    const bodyText = await page.locator("body").innerText();
    expect(bodyText).not.toContain("blocked.user@example.test");
    const suppressionPost = requests.find(
      (entry) =>
        entry.method === "POST" &&
        entry.path === "/api/v1/commerce/notifications/suppressions" &&
        (entry.body as Record<string, unknown> | undefined)?.recipient ===
          "blocked.user@example.test",
    );
    expect(suppressionPost).toBeTruthy();

    const revokeTarget = page
      .getByTestId("suppressions-list")
      .locator("tr")
      .filter({ hasText: "manual" })
      .filter({ has: page.getByRole("button", { name: "Revoke" }) })
      .first();
    const revokeResponse = page.waitForResponse(
      (response) =>
        response.url().includes("/api/bomi/commerce/notifications/suppressions/") &&
        response.url().includes("/revoke") &&
        response.request().method() === "POST",
    );
    await Promise.all([revokeResponse, revokeTarget.getByRole("button", { name: "Revoke" }).click()]);
    expect((await revokeResponse).status()).toBe(200);
    await expect
      .poll(() =>
        requests.some(
          (entry) => entry.method === "POST" && entry.path.includes("/revoke"),
        ),
      )
      .toBe(true);
    await expect(page.getByTestId("suppressions-list")).toContainText("revoked");

    const providerRow = page
      .getByTestId("suppressions-list")
      .locator("tr")
      .filter({ hasText: "complaint" })
      .first();
    await expect(providerRow.getByRole("button", { name: "Revoke" })).toHaveCount(0);
  });

  test("shows empty, read-only and denied states", async ({
    context,
    page,
  }) => {
    await addSession(context);

    mode = "empty";
    await page.goto(`/storefront/${STOREFRONT}/notifications`, { waitUntil: "domcontentloaded" });
    await expect(page.getByText("No notification records yet.")).toBeVisible();
    await expect(page.getByTestId("notifications-list")).toHaveCount(0);

    resetState();
    canOperate = false;
    const readOnlyPermissions = page.waitForResponse(
      (response) =>
        response.url().includes("/api/bomi/operational/effective-permissions") &&
        response.status() === 200,
    );
    await page.goto(`/storefront/${STOREFRONT}/notifications`, { waitUntil: "domcontentloaded" });
    await readOnlyPermissions;
    await expect(page.getByText(/Read-only access:/)).toBeVisible();
    await expect(page.getByTestId("notification-enabled")).toBeDisabled();
    await expect(page.getByTestId("notification-save-settings")).toBeDisabled();
    await expect(page.getByRole("button", { name: "Add suppression" })).toBeDisabled();
    await expect(page.getByTestId("notifications-list")).toBeVisible();

    resetState();
    mode = "settingsDenied";
    await page.goto(`/storefront/${STOREFRONT}/notifications`, { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: "Notifications access is restricted." }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to storefront" })).toBeVisible();
  });

  test("keeps the notifications workspace usable on a phone viewport", async ({
    context,
    page,
  }) => {
    await addSession(context);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/storefront/${STOREFRONT}/notifications`, { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("notifications-banner")).toBeVisible();
    await expect(page.getByTestId("notification-row")).toHaveCount(2);
    await expect(page.getByTestId("notifications-list-card")).toBeVisible();
  });

  test.describe("SC-NOT public opt-out page and confirmation flow", () => {
  test.skip(
    !optOutEnabled,
    "Requires BOMI_NOTIFICATION_OPT_OUT_E2E=1 and STOREFRONT_TEMPLATE_SLUG=acceptance-store with a running mock API on :4000.",
  );

  test.beforeEach(() => {
    optOutRequests.length = 0;
    optOutTokensUsed.clear();
  });

  test("requires explicit confirmation, sets no-referrer headers and never renders the raw token", async ({
    page,
  }) => {
    const response = await page.goto(
      `/store/${SLUG}/notifications/opt-out?token=valid-opt-out-token`,
      { waitUntil: "domcontentloaded" },
    );
    expect(response?.status()).toBe(200);
    const headers = response?.headers() ?? {};
    expect(headers["referrer-policy"]).toBe("no-referrer");
    expect(headers["x-robots-tag"]).toContain("noindex");
    await expect(page.getByRole("heading", { name: "Order-status notifications" })).toBeVisible();
    await expect(page.getByTestId("opt-out-confirm")).toBeVisible();
    await expect(page.getByTestId("opt-out-result")).toHaveCount(0);
    const beforeText = await page.locator("body").innerText();
    expect(beforeText).not.toContain("valid-opt-out-token");
    expect(beforeText).toMatch(/no change until you confirm/i);
    expect(optOutRequests).toHaveLength(0);

    const { body: optedOut, headers: bffHeaders } = await submitOptOut(
      page,
      SLUG,
      "valid-opt-out-token",
    );
    expect(optedOut).toMatchObject({ result: "opted_out", channel: "email" });
    expect(bffHeaders["cache-control"]).toContain("no-store");
    expect(bffHeaders["referrer-policy"]).toBe("no-referrer");
    const afterText = await page.locator("body").innerText();
    expect(afterText).not.toContain("valid-opt-out-token");
    expect(optOutRequests).toHaveLength(1);
    expect(optOutRequests[0]?.token).toBe("valid-opt-out-token");
    expect(optOutRequests[0]?.key).toBeTruthy();
    expect(optOutRequests[0]?.nonce).toBeTruthy();
    expect(optOutRequests[0]?.signature).toBeTruthy();
  });

  test("reports already-used, expired and invalid tokens distinctly", async ({ page }) => {
    await page.goto(`/store/${SLUG}/notifications/opt-out?token=valid-opt-out-token`, {
      waitUntil: "domcontentloaded",
    });
    const first = await submitOptOut(page, SLUG, "valid-opt-out-token");
    expect(first.body.result).toBe("opted_out");

    const second = await submitOptOut(page, SLUG, "valid-opt-out-token");
    expect(second.body.result).toBe("used");

    const expired = await submitOptOut(page, SLUG, "expired-opt-out-token");
    expect(expired.body.result).toBe("expired");

    const invalid = await submitOptOut(page, SLUG, "unknown-token");
    expect(invalid.body.result).toBe("invalid");
  });

  test("shows the invalid-link state when no token is present and refuses CSRF-missing requests", async ({
    page,
    request,
  }) => {
    await page.goto(`/store/${SLUG}/notifications/opt-out`, { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("opt-out-result")).toContainText("not valid");
    await expect(page.getByTestId("opt-out-confirm")).toHaveCount(0);

    const csrf = await request.post(`/api/store/${SLUG}/notifications/opt-out`, {
      headers: { "content-type": "application/json" },
      data: { token: "valid-opt-out-token" },
    });
    expect(csrf.status()).toBe(403);
    expect(await csrf.json()).toMatchObject({ code: "csrf_refused" });
    expect(optOutRequests).toHaveLength(0);

    const emptyToken = await request.post(`/api/store/${SLUG}/notifications/opt-out`, {
      headers: { "content-type": "application/json", "x-bomi-request": "1" },
      data: { token: "   " },
    });
    expect(emptyToken.status()).toBe(400);
  });

  test("keeps the opt-out confirmation usable on a phone viewport", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/store/${SLUG}/notifications/opt-out?token=valid-opt-out-token`, {
      waitUntil: "domcontentloaded",
    });
    await expect(page.getByTestId("opt-out-confirm")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow).toBe(false);
    await page.screenshot({
      path: path.join(screenshotDir, "workspace-storefront-opt-out-mobile.png"),
      fullPage: false,
    });
  });
  });
});

test.afterAll(async () => {
  if (!notificationMockServer) return;
  await new Promise<void>((resolve, reject) =>
    notificationMockServer!.close((error) => (error ? reject(error) : resolve())),
  );
  notificationMockServer = undefined;
});
