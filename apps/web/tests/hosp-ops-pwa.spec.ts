/**
 * P09 hospitality operational PWA (mock API).
 */
import { test, expect } from "@playwright/test";
import http from "node:http";

const tenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const business = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const guestId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

let backend: http.Server;
const captured: { guest?: Record<string, unknown> } = {};

test.beforeAll(async () => {
  backend = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const body = chunks.length
      ? (JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>)
      : {};
    res.setHeader("content-type", "application/json");

    if (url.pathname === "/api/v1/tenants") {
      res.end(JSON.stringify([{ tenantId: tenant }]));
      return;
    }
    if (url.pathname === "/api/v1/auth/session") {
      res.end(JSON.stringify({ userAccountId: "44444444-4444-4444-8444-444444444444", tenantId: tenant }));
      return;
    }
    if (url.pathname === "/api/v1/operational/effective-permissions") {
      res.end(
        JSON.stringify([
          { code: "hospitality.read", scope_type: "business", scope_id: business, source: "g" },
          { code: "hospitality.manage_rooms", scope_type: "business", scope_id: business, source: "g" },
          { code: "hospitality.record_reservation", scope_type: "business", scope_id: business, source: "g" },
          { code: "hospitality.record_stay", scope_type: "business", scope_id: business, source: "g" },
          { code: "hospitality.record_housekeeping", scope_type: "business", scope_id: business, source: "g" },
          { code: "hospitality.record_guest", scope_type: "business", scope_id: business, source: "g" },
          { code: "finance.post", scope_type: "business", scope_id: business, source: "g" },
          { code: "finance.read", scope_type: "business", scope_id: business, source: "g" },
        ]),
      );
      return;
    }
    if (url.pathname === "/api/v1/organisation/businesses") {
      res.end(JSON.stringify([{ id: business, name: "Harbour Hotel Group", status: "active" }]));
      return;
    }

    const staticHosp: Record<string, unknown[]> = {
      "/api/v1/operational/hosp/room-categories": [
        { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", name: "Deluxe", scope_type: "business" },
      ],
      "/api/v1/operational/hosp/rooms": [
        {
          id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
          room_number: "401",
          occupancy: 2,
          category_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        },
      ],
      "/api/v1/operational/hosp/guests": [
        { id: guestId, display_name: "Alex Morgan", scope_type: "business" },
      ],
      "/api/v1/operational/hosp/reservations": [
        {
          id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
          source_label: "Direct web",
          guest_id: guestId,
          room_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
          arrives_on: "2026-12-20",
          departs_on: "2026-12-22",
          quoted_amount: "180.00",
          currency_code: "USD",
        },
      ],
      "/api/v1/operational/hosp/reservation-cancellations": [],
      "/api/v1/operational/hosp/stays": [],
      "/api/v1/operational/hosp/departures": [],
      "/api/v1/operational/hosp/stay-settlements": [],
      "/api/v1/operational/hosp/housekeeping": [],
      "/api/v1/operational/hosp/guest-requests": [],
      "/api/v1/operational/finance/ledger-accounts": [],
      "/api/v1/organisation/legal-entities": [],
      "/api/v1/organisation/brands": [],
      "/api/v1/organisation/branches": [],
      "/api/v1/organisation/locations": [],
    };

    if (url.pathname in staticHosp) {
      res.end(JSON.stringify(staticHosp[url.pathname]));
      return;
    }

    if (url.pathname === "/api/v1/hospitality/guests" && req.method === "POST") {
      captured.guest = body;
      res.statusCode = 201;
      res.end(JSON.stringify({ id: guestId, ok: true }));
      return;
    }

    res.statusCode = 404;
    res.end(JSON.stringify({ message: `unmocked ${req.method} ${url.pathname}` }));
  });
  await new Promise<void>((resolve) => backend.listen(4507, "127.0.0.1", resolve));
});

test.afterAll(async () => {
  await new Promise<void>((resolve, reject) => backend.close((e) => (e ? reject(e) : resolve())));
});

async function operatorLogin(page: import("@playwright/test").Page) {
  await expect(async () => {
    await page.goto("/login?mode=operator");
    await expect(page.getByLabel("Authorised tenant UUID")).toBeVisible();
  }).toPass({ timeout: 180_000 });
  await page.getByLabel("Authorised tenant UUID").fill(tenant);
  await page.getByLabel("Bearer access token").fill("disposable-test-token");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((u) => u.pathname === "/", { timeout: 90_000 });
}

test("hospitality overview and sub-navigation", async ({ page }) => {
  await operatorLogin(page);
  await page.goto("/hospitality");
  await expect(page.getByTestId("hosp-workspace-layout")).toBeVisible();
  await expect(page.getByTestId("hosp-subnav")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Operational overview" })).toBeVisible();
  await page.getByTestId("hosp-subnav").getByRole("link", { name: "Reservations", exact: true }).click();
  await expect(page).toHaveURL(/\/hospitality\/reservations/);
});

test("hospitality guest registration", async ({ page }) => {
  await operatorLogin(page);
  await page.goto("/hospitality/reservations");
  const form = page.getByTestId("form-Register guest");
  await expect(form).toBeVisible();
  await form.getByLabel("Display name").fill("Jordan Lee");
  await form.getByRole("button", { name: "Add guest", exact: true }).click();
  await expect(form.getByTestId("form-success")).toBeVisible({ timeout: 90_000 });
  expect(captured.guest).toMatchObject({ displayName: "Jordan Lee", scopeType: "business" });
});