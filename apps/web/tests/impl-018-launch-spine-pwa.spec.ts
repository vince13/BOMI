import { test, expect, type Page } from "@playwright/test";
import http from "node:http";
import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";

const MOCK_PORT = 4510;

function freePort(port: number) {
  try {
    execSync(`lsof -ti:${port} | xargs kill -9`, { stdio: "ignore" });
  } catch {
    /* port already free */
  }
}

/** Mock tenant / users for IMPL-018 PWA verification (tracker steps 1.04–1.16). */
const tenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const business = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const adminUser = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const staffUser = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const permManageGrants = {
  code: "access.manage_grants",
  scope_type: "tenant",
  scope_id: null,
  source: "access_permission_grants",
};
const permAuditRead = {
  code: "audit.read",
  scope_type: "tenant",
  scope_id: null,
  source: "evidence_permission_grants",
};
const permWorkforceEmployment = {
  code: "workforce.manage_employment",
  scope_type: "business",
  scope_id: business,
  source: "workforce_permission_grants",
};

const roleTemplates = [
  {
    id: "tenant_bootstrap_admin",
    label: "Tenant bootstrap administrator",
    description: "Tenant-wide administration bundle.",
    scopeKind: "tenant",
    permissionCount: 2,
    permissionCodes: ["access.manage_grants", "workflow.read"],
  },
  {
    id: "business_fb_kitchen_operator",
    label: "F&B kitchen operator",
    description: "Kitchen production bundle.",
    scopeKind: "business",
    permissionCount: 2,
    permissionCodes: ["food_and_beverage.read", "food_and_beverage.record_service"],
  },
];

let backend: http.Server;
let authUser = adminUser;
let permissions: Array<Record<string, unknown>> = [
  permManageGrants,
  permAuditRead,
  permWorkforceEmployment,
];

const accessGrants: Array<Record<string, unknown>> = [
  {
    id: randomUUID(),
    actor_user_account_id: adminUser,
    permission_id: "11111111-1111-4111-8111-111111111121",
    scope_type: "tenant",
    scope_id: null,
    status: "active",
  },
];
const moduleGrants: Array<Record<string, unknown>> = [];
const members: Array<Record<string, unknown>> = [
  {
    id: randomUUID(),
    legal_name: "Unlinked Staff",
    status: "active",
    user_account_id: null,
    scope_type: "business",
    scope_id: business,
  },
];
const auditEvents = [
  {
    occurred_at: new Date().toISOString(),
    action: "grant_insert",
    object_type: "access_permission_grants",
    object_id: randomUUID(),
    actor_user_account_id: adminUser,
  },
];
const onboardingSessions = new Map<string, Record<string, unknown>>();
const capturedPosts: Array<{ path: string; body: Record<string, unknown> }> = [];

function json(res: http.ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify(body));
}

async function readBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
}

function orgList() {
  return [{ id: business, name: "M1 Pilot Business", status: "active" }];
}

function directoryUsers() {
  return [
    { id: adminUser, status: "active", display_label: "Bootstrap Admin" },
    { id: staffUser, status: "active", display_label: "Kitchen Staff" },
  ];
}

function permissionCatalogue() {
  return [
    {
      id: "11111111-1111-4111-8111-111111111121",
      code: "access.manage_grants",
      name: "Administer grants",
      description: "Create, revoke, or appoint grant administration at one exact scope.",
      duty_scope: "shared",
    },
    {
      id: "11111111-1111-4111-8111-111111111160",
      code: "audit.read",
      name: "Read audit history",
      description: "Read the audit trail at tenant level.",
      duty_scope: "shared",
    },
  ];
}

function startBackend(): Promise<void> {
  return new Promise((resolve) => {
    backend = http.createServer(async (req, res) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1:4510");
      const path = url.pathname;

      if (path === "/api/v1/tenants" && req.method === "GET") {
        json(res, 200, [{ tenantId: tenant, legalName: "M1 Tenant" }]);
        return;
      }
      if (path === "/api/v1/auth/session" && req.method === "GET") {
        json(res, 200, { userAccountId: authUser, tenantId: tenant });
        return;
      }
      if (path === "/api/v1/operational/effective-permissions" && req.method === "GET") {
        json(res, 200, permissions);
        return;
      }
      if (path === "/api/v1/organisation/permissions" && req.method === "GET") {
        json(res, 200, permissionCatalogue());
        return;
      }
      if (path === "/api/v1/organisation/directory/user-accounts" && req.method === "GET") {
        json(res, 200, directoryUsers());
        return;
      }
      if (path === "/api/v1/organisation/directory/effective-permissions" && req.method === "GET") {
        json(res, 200, [
          {
            code: "food_and_beverage.read",
            scope_type: "business",
            scope_id: business,
            source: "fb_permission_grants",
          },
        ]);
        return;
      }
      if (path === "/api/v1/organisation/access-grants") {
        if (req.method === "GET") {
          json(res, 200, accessGrants);
          return;
        }
        if (req.method === "POST") {
          const body = await readBody(req);
          capturedPosts.push({ path, body });
          accessGrants.push({ id: randomUUID(), status: "active", ...body });
          json(res, 201, { ok: true, id: randomUUID() });
          return;
        }
      }
      if (path === "/api/v1/organisation/permission-grants" && req.method === "POST") {
        const body = await readBody(req);
        capturedPosts.push({ path, body });
        const codes = Array.isArray(body.permissionCodes) ? body.permissionCodes : [];
        json(res, 201, { inserted: codes.length, skipped: 0, permissionCodes: codes });
        return;
      }
      if (path === "/api/v1/organisation/module-access-grants") {
        if (req.method === "GET") {
          json(res, 200, moduleGrants);
          return;
        }
        if (req.method === "POST") {
          const body = await readBody(req);
          capturedPosts.push({ path, body });
          moduleGrants.push({ id: randomUUID(), status: "active", ...body });
          json(res, 201, { ok: true });
          return;
        }
      }
      if (path === "/api/v1/organisation/module-activations" && req.method === "GET") {
        json(res, 200, [
          {
            module_code: "food_and_beverage",
            scope_type: "business",
            scope_id: business,
            status: "active",
          },
        ]);
        return;
      }
      if (path === "/api/v1/organisation/role-templates" && req.method === "GET") {
        json(res, 200, roleTemplates);
        return;
      }
      if (path.startsWith("/api/v1/organisation/role-templates/") && path.endsWith("/apply")) {
        if (req.method === "POST") {
          const body = await readBody(req);
          capturedPosts.push({ path, body });
          json(res, 200, { inserted: 2, skipped: 0, templateId: path.split("/")[5] });
          return;
        }
      }
      if (path === "/api/v1/audit/events" && req.method === "GET") {
        json(res, 200, auditEvents);
        return;
      }
      if (
        path.startsWith("/api/v1/organisation/") &&
        (path.includes("legal-entities") ||
          path.includes("businesses") ||
          path.includes("brands") ||
          path.includes("branches") ||
          path.includes("locations"))
      ) {
        json(res, 200, orgList());
        return;
      }
      if (path === "/api/v1/workforce/members" && req.method === "GET") {
        json(res, 200, members);
        return;
      }
      if (path.startsWith("/api/v1/workforce/") || path === "/api/v1/workflow/tasks") {
        if (req.method === "GET") {
          json(res, 200, []);
          return;
        }
      }
      if (path === "/api/v1/organisation/directory/tenant-invites" && req.method === "POST") {
        const body = await readBody(req);
        capturedPosts.push({ path, body });
        json(res, 201, { ok: true, invited: true, userAccountId: randomUUID() });
        return;
      }
      if (path === "/api/v1/workforce/staff-onboarding" && req.method === "POST") {
        const body = await readBody(req);
        capturedPosts.push({ path, body });
        json(res, 201, { ok: true, workforceMemberId: randomUUID() });
        return;
      }
      if (path === "/api/v1/workforce/members" && req.method === "PATCH") {
        json(res, 200, { ok: true });
        return;
      }

      const onboardingMatch = path.match(
        /^\/api\/v1\/onboarding\/([^/]+)(?:\/(submitted-revisions|reviews|audit|activate))?$/,
      );
      if (onboardingMatch) {
        const id = onboardingMatch[1]!;
        const sub = onboardingMatch[2];
        if (!sub && req.method === "GET") {
          const row = onboardingSessions.get(id);
          if (!row) {
            json(res, 404, { code: "not_found" });
            return;
          }
          json(res, 200, row);
          return;
        }
        if (sub === "submitted-revisions" && req.method === "GET") {
          json(res, 200, [
            {
              id: randomUUID(),
              revision_number: 1,
              submitted_by: adminUser,
              submitted_at: new Date().toISOString(),
            },
          ]);
          return;
        }
        if (sub === "reviews" && req.method === "GET") {
          json(res, 200, []);
          return;
        }
        if (sub === "audit" && req.method === "GET") {
          json(res, 200, []);
          return;
        }
        if (sub === "activate" && req.method === "POST") {
          const body = await readBody(req);
          capturedPosts.push({ path, body });
          const row = onboardingSessions.get(id);
          if (row) {
            row.status = "activated";
            row.revision = String(Number(row.revision ?? 1) + 1);
            onboardingSessions.set(id, row);
          }
          json(res, 200, {
            sessionId: id,
            status: "activated",
            businessId: business,
            legalEntityId: randomUUID(),
          });
          return;
        }
      }

      json(res, 404, { code: "not_found", path });
    });
    backend.listen(MOCK_PORT, "127.0.0.1", () => resolve());
  });
}

async function signIn(page: Page) {
  await page.goto("/login?mode=operator");
  await page.getByLabel("Authorised tenant UUID").fill(tenant);
  await page.getByLabel("Bearer access token").fill("impl-018-e2e-token");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/");
}

test.beforeAll(async () => {
  freePort(MOCK_PORT);
  capturedPosts.length = 0;
  await startBackend();
});

test.afterAll(async () => {
  await new Promise<void>((resolve) => backend.close(() => resolve()));
});

test.beforeEach(() => {
  capturedPosts.length = 0;
  authUser = adminUser;
  permissions = [permManageGrants, permAuditRead, permWorkforceEmployment];
});

test.describe("IMPL-018 Milestone 1 – management & activation PWA", () => {
  test("1.06 – access admin page renders grants catalogue and tables", async ({ page }) => {
    await signIn(page);
    await page.goto("/management/access");
    await expect(page.getByRole("heading", { name: "Access & permissions" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Access permission grants" })).toBeVisible();
    await expect(page.getByTestId("access-grant-create")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Module access grants" })).toBeVisible();
    await expect(page.getByTestId("module-access-grant-create")).toBeVisible();
  });

  test("1.07 – organisation nodes and directory users visible", async ({ page }) => {
    await signIn(page);
    await page.goto("/management/access");
    await expect(page.getByText("M1 Pilot Business – business")).toBeVisible();
    await expect(page.getByRole("cell", { name: "Bootstrap Admin" }).first()).toBeVisible();
  });

  test("1.08 – create access grant posts to proxy", async ({ page }) => {
    await signIn(page);
    await page.goto("/management/access");
    const form = page.getByTestId("access-grant-create");
    await form.getByRole("searchbox", { name: /User account/ }).fill("Bootstrap");
    await form.getByRole("option", { name: "Bootstrap Admin" }).click();
    await form.getByRole("searchbox", { name: "Search permissions" }).fill("access.manage");
    await form.getByRole("checkbox", { name: /access.manage_grants/ }).check();
    await form.getByRole("button", { name: /Grant 1 permission/ }).click();
    await expect(form.getByTestId("form-success")).toBeVisible({ timeout: 15_000 });
    expect(
      capturedPosts.some((entry) => entry.path === "/api/v1/organisation/permission-grants"),
    ).toBe(true);
  });

  test("1.09 – module access grant form available at business scope", async ({ page }) => {
    await signIn(page);
    await page.goto("/management/access");
    const form = page.getByTestId("module-access-grant-create");
    await expect(form.getByText("Source module")).toBeVisible();
    await form.getByRole("searchbox", { name: /User account/ }).fill("Kitchen");
    await form.getByRole("option", { name: "Kitchen Staff" }).click();
    await form.getByRole("button", { name: "Grant module access" }).click();
    await expect(form.getByTestId("form-success")).toBeVisible({ timeout: 15_000 });
  });

  test("1.10 – effective permissions preview loads grants", async ({ page }) => {
    await signIn(page);
    await page.goto("/management/access");
    await page.getByRole("button", { name: "Load preview" }).click();
    await expect(page.getByText("food_and_beverage.read")).toBeVisible({ timeout: 15_000 });
  });

  test("1.11 – grant audit slice visible with audit.read", async ({ page }) => {
    await signIn(page);
    await page.goto("/management/access");
    await expect(page.getByRole("heading", { name: "Grant change audit" })).toBeVisible();
    await expect(page.getByText("grant_insert")).toBeVisible();
  });

  test("1.12/1.13 – role template catalogue and apply", async ({ page }) => {
    await signIn(page);
    await page.goto("/management/access");
    await expect(page.locator("#role-template")).toContainText("Tenant bootstrap administrator");
    await page.getByRole("button", { name: "Apply template" }).click();
    await expect(page.getByText(/inserted|applied|success/i).first()).toBeVisible({
      timeout: 15_000,
    });
    expect(capturedPosts.some((entry) => entry.path.includes("/role-templates/"))).toBe(true);
  });

  test("1.14–1.16 – people page: staff list, invite, staff onboarding", async ({ page }) => {
    await signIn(page);
    await page.goto("/management/people");
    await expect(page.getByRole("heading", { name: "People & logins" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Unlinked Staff" })).toBeVisible();
    await page.getByLabel("Email address").fill("new.admin@example.com");
    await page.getByRole("button", { name: "Send invite" }).click();
    await expect(page.getByText(/invite|sent|provisioned/i).first()).toBeVisible({
      timeout: 15_000,
    });
    await page.getByLabel("Legal name *").fill("New Kitchen Hire");
    await page.locator("#staff-email").fill("hire@example.com");
    await page.getByRole("button", { name: "Onboard staff" }).click();
    await expect(page.getByText(/staff|onboard|success/i).first()).toBeVisible({ timeout: 15_000 });
  });

  test("1.04/1.05 – approved session shows activate control and lifecycle copy", async ({
    page,
  }) => {
    const sessionId = randomUUID();
    onboardingSessions.set(sessionId, {
      id: sessionId,
      tenant_id: tenant,
      scope_type: "tenant",
      scope_id: null,
      owner_user_account_id: adminUser,
      status: "approved",
      revision: "3",
      draft_content: {},
    });
    await signIn(page);
    await page.goto(`/onboarding/${sessionId}`);
    await expect(page.getByText(/Approved – run Activate/i)).toBeVisible();
    await page.goto(`/onboarding/${sessionId}/review`);
    await expect(page.getByText(/Approve ≠ activate/i)).toBeVisible();
    await expect(page.getByTestId("onboarding-activate")).toBeVisible();
    await page.getByTestId("onboarding-activate").getByRole("button", { name: "Activate" }).click();
    await expect(page.getByTestId("onboarding-activate").getByTestId("form-success")).toBeVisible({
      timeout: 15_000,
    });
    expect(onboardingSessions.get(sessionId)?.status).toBe("activated");
  });

  test("management hub links to access and people", async ({ page }) => {
    await signIn(page);
    await page.goto("/management");
    await expect(page.getByRole("link", { name: /Access & permissions/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /People & logins/i })).toBeVisible();
  });
});
