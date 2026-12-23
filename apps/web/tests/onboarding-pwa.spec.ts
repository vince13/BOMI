import { test, expect, type Page } from "@playwright/test";
import http from "node:http";
import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";

const MOCK_PORT = 4498;

function freePort(port: number) {
  try {
    execSync(`lsof -ti:${port} | xargs kill -9`, { stdio: "ignore" });
  } catch {
    /* noop */
  }
}

const tenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const business = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const submitter = "77777777-7777-4777-8777-777777777777";
const reviewer = "22222222-2222-4222-8222-222222222222";
const noPermUser = "33333333-3333-4333-8333-333333333333";

const submitPerms = [
  {
    code: "workflow.submit",
    scope_type: "business",
    scope_id: business,
    source: "workflow_permission_grants",
  },
];
const reviewPerms = [
  {
    code: "workflow.approve",
    scope_type: "business",
    scope_id: business,
    source: "workflow_permission_grants",
  },
  {
    code: "audit.read",
    scope_type: "tenant",
    scope_id: null,
    source: "evidence_permission_grants",
  },
];

type SessionRow = {
  id: string;
  tenant_id: string;
  scope_type: string;
  scope_id: string;
  owner_user_account_id: string;
  status: string;
  revision: string;
  draft_content: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

let backend: http.Server;
let sessions = new Map<string, SessionRow>();
let submittedRevisions: Array<Record<string, unknown>> = [];
let reviews: Array<Record<string, unknown>> = [];
let authUser = submitter;
let permissions = [...submitPerms];
let failListOnce = false;
let failSubmitOnce = false;
let emptyOrganisationNodes = false;
const capturedBodies: Record<string, unknown>[] = [];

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

function resetStore() {
  sessions = new Map();
  submittedRevisions = [];
  reviews = [];
  capturedBodies.length = 0;
  failListOnce = false;
  failSubmitOnce = false;
  emptyOrganisationNodes = false;
}

function startBackend(): Promise<void> {
  return new Promise((resolve) => {
    backend = http.createServer(async (req, res) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1:4498");
      const path = url.pathname;

      if (path === "/api/v1/tenants" && req.method === "GET") {
        json(res, 200, [{ tenantId: tenant }]);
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
      if (path.startsWith("/api/v1/organisation/")) {
        json(
          res,
          200,
          emptyOrganisationNodes
            ? []
            : [{ id: business, name: "Mock business", status: "active" }],
        );
        return;
      }

      if (path === "/api/v1/onboarding" && req.method === "GET") {
        if (failListOnce) {
          failListOnce = false;
          json(res, 503, { code: "service_unavailable", message: "BOMI API is unavailable." });
          return;
        }
        json(res, 200, [...sessions.values()]);
        return;
      }

      if (path === "/api/v1/onboarding/canonical/locations" && req.method === "GET") {
        json(res, 200, [{ id: randomUUID(), name: "Canonical site", status: "active" }]);
        return;
      }

      if (path === "/api/v1/onboarding" && req.method === "POST") {
        const body = await readBody(req);
        capturedBodies.push(body);
        const id = randomUUID();
        const scopeType = String(body.scopeType ?? "business");
        const row: SessionRow = {
          id,
          tenant_id: tenant,
          scope_type: scopeType,
          scope_id:
            scopeType === "tenant"
              ? tenant
              : String(body.scopeId ?? business),
          owner_user_account_id: authUser,
          status: "draft",
          revision: "1",
          draft_content: (body.draftContent as Record<string, unknown>) ?? {},
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        sessions.set(id, row);
        json(res, 201, row);
        return;
      }

      const parts = path.split("/").filter(Boolean);
      // api v1 onboarding :id ...
      if (parts[0] === "api" && parts[1] === "v1" && parts[2] === "onboarding" && parts[3]) {
        const id = parts[3];
        const session = sessions.get(id);
        const sub = parts[4];

        if (!session && sub !== "canonical") {
          json(res, 403, { code: "permission_denied", message: "Permission is not granted." });
          return;
        }

        if (!sub && req.method === "GET" && session) {
          json(res, 200, session);
          return;
        }

        if (sub === "save" && req.method === "POST" && session) {
          session.status = "saved";
          session.revision = String(Number(session.revision) + 1);
          session.updated_at = new Date().toISOString();
          json(res, 200, session);
          return;
        }

        if (sub === "submit" && req.method === "POST" && session) {
          if (failSubmitOnce) {
            failSubmitOnce = false;
            json(res, 503, { code: "service_unavailable", message: "Submit refused." });
            return;
          }
          const revId = randomUUID();
          submittedRevisions.push({
            id: revId,
            session_id: id,
            revision_number: 1,
            kind: "submitted",
            submitted_by: authUser,
            submitted_at: new Date().toISOString(),
          });
          session.status = "submitted";
          session.revision = String(Number(session.revision) + 1);
          json(res, 201, { revisionId: revId, session });
          return;
        }

        if (sub === "submitted-revisions" && req.method === "GET") {
          json(
            res,
            200,
            submittedRevisions.filter((r) => r.session_id === id),
          );
          return;
        }

        if (sub === "reviews" && req.method === "GET") {
          json(
            res,
            200,
            reviews.filter((r) => r.session_id === id),
          );
          return;
        }

        if (sub === "audit" && req.method === "GET") {
          json(res, 200, [
            {
              action: "insert",
              object_type: "onboarding_reviews",
              occurred_at: new Date().toISOString(),
            },
          ]);
          return;
        }

        if (sub === "sources" && req.method === "GET") {
          json(res, 200, []);
          return;
        }
        if (sub === "references" && req.method === "GET") {
          json(res, 200, []);
          return;
        }

        if (req.method === "PATCH" && !sub && session) {
          const body = await readBody(req);
          capturedBodies.push(body);
          if (session.status === "submitted") {
            json(res, 409, {
              code: "onboarding_validation",
              message: "Onboarding session not editable.",
            });
            return;
          }
          if (body.draftContent)
            session.draft_content = body.draftContent as Record<string, unknown>;
          session.revision = String(Number(session.revision) + 1);
          session.updated_at = new Date().toISOString();
          json(res, 200, session);
          return;
        }

        if (sub === "approve" && req.method === "POST" && session) {
          const body = await readBody(req);
          capturedBodies.push(body);
          reviews.push({
            session_id: id,
            decision: "approve",
            revision_id: body.revisionId,
            reviewer_user_account_id: authUser,
            reviewed_at: new Date().toISOString(),
          });
          json(res, 201, { ok: true });
          return;
        }
      }

      json(res, 403, { code: "permission_denied", message: "Permission is not granted." });
    });
    backend.listen(MOCK_PORT, "127.0.0.1", () => resolve());
  });
}

async function signIn(page: Page) {
  await page.goto("/login?mode=operator");
  await page.getByLabel("Authorised tenant UUID").fill(tenant);
  await page.getByLabel("Bearer access token").fill("onboarding-e2e-token");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/");
}

test.beforeAll(async () => {
  freePort(MOCK_PORT);
  resetStore();
  authUser = submitter;
  permissions = [...submitPerms];
  await startBackend();
});

test.afterAll(async () => {
  await new Promise<void>((resolve) => backend.close(() => resolve()));
});

test.beforeEach(() => {
  resetStore();
  authUser = submitter;
  permissions = [...submitPerms];
});

test.describe("WP03 onboarding PWA browser verification", () => {
  test("AppShell exposes Onboarding navigation", async ({ page }) => {
    await signIn(page);
    await expect(page.getByRole("link", { name: "Onboarding", exact: true })).toBeVisible({
      timeout: 30_000,
    });
  });

  test("open onboarding workspace – list renders", async ({ page }) => {
    await signIn(page);
    await page.goto("/onboarding");
    await expect(page.getByRole("heading", { name: "Business onboarding" })).toBeVisible();
    await expect(page.getByTestId("onboarding-sessions")).toBeVisible();
  });

  test("empty onboarding list – empty state", async ({ page }) => {
    await signIn(page);
    await page.goto("/onboarding");
    await expect(page.getByTestId("empty-state")).toContainText("No onboarding sessions");
  });

  test("create onboarding session – new draft", async ({ page }) => {
    await signIn(page);
    await page.goto("/onboarding/new");
    const form = page.getByTestId("onboarding-create");
    await expect(form).toBeVisible();
    await form.getByRole("button", { name: "Create draft", exact: true }).click();
    await expect(form.getByTestId("form-success")).toBeVisible({ timeout: 15_000 });
    expect(capturedBodies[0]).not.toHaveProperty("tenantId");
    expect(capturedBodies[0]).not.toHaveProperty("ownerUserAccountId");
    expect(sessions.size).toBe(1);
  });

  test("create tenant-wide onboarding when no organisation nodes", async ({ page }) => {
    emptyOrganisationNodes = true;
    await signIn(page);
    await page.goto("/onboarding/new");
    const form = page.getByTestId("onboarding-create");
    await expect(form.getByRole("button", { name: "Create draft", exact: true })).toBeEnabled();
    await form.getByRole("button", { name: "Create draft", exact: true }).click();
    await expect(form.getByTestId("form-success")).toBeVisible({ timeout: 15_000 });
    expect(capturedBodies.at(-1)).toMatchObject({ scopeType: "tenant", scopeId: null });
    expect(sessions.size).toBe(1);
  });

  test("open existing draft – session loads", async ({ page }) => {
    const id = randomUUID();
    sessions.set(id, {
      id,
      tenant_id: tenant,
      scope_type: "business",
      scope_id: business,
      owner_user_account_id: submitter,
      status: "draft",
      revision: "2",
      draft_content: { business: { legalName: "Acme Draft Ltd" } },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    await signIn(page);
    await page.goto(`/onboarding/${id}`);
    await expect(page.getByRole("heading", { name: "Onboarding workspace" })).toBeVisible();
    await expect(page.getByText("Acme Draft Ltd")).toHaveCount(0);
    await expect(page.getByText(/Revision 2/)).toBeVisible();
  });

  test("business section – fields render and save persists after reload", async ({ page }) => {
    const id = randomUUID();
    sessions.set(id, {
      id,
      tenant_id: tenant,
      scope_type: "business",
      scope_id: business,
      owner_user_account_id: submitter,
      status: "draft",
      revision: "1",
      draft_content: {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    await signIn(page);
    await page.goto(`/onboarding/${id}/business`);
    await page.getByLabel("Legal name").fill("Persisted Legal Name");
    await page.getByRole("button", { name: "Save draft section" }).click();
    await expect(page.getByTestId("draft-section-success")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Legal name")).toHaveValue("Persisted Legal Name");
    const saved = sessions.get(id);
    expect((saved?.draft_content as { business: { legalName: string } }).business.legalName).toBe(
      "Persisted Legal Name",
    );
  });

  test("locations section – canonical panel and proposed location save", async ({ page }) => {
    const id = randomUUID();
    sessions.set(id, {
      id,
      tenant_id: tenant,
      scope_type: "business",
      scope_id: business,
      owner_user_account_id: submitter,
      status: "draft",
      revision: "1",
      draft_content: {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    await signIn(page);
    await page.goto(`/onboarding/${id}/locations`);
    await expect(page.getByRole("cell", { name: "Canonical site" })).toBeVisible();
    await page.getByLabel("Proposed location name").fill("Dockside");
    await page.getByRole("button", { name: "Save draft section" }).click();
    await expect(page.getByTestId("draft-section-success")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Proposed location name")).toHaveValue("Dockside");
  });

  test("navigate between sections preserves session", async ({ page }) => {
    const id = randomUUID();
    sessions.set(id, {
      id,
      tenant_id: tenant,
      scope_type: "business",
      scope_id: business,
      owner_user_account_id: submitter,
      status: "in_progress",
      revision: "3",
      draft_content: { business: { operatingName: "Nav Co" } },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    await signIn(page);
    await page.goto(`/onboarding/${id}`);
    await expect(page.getByText(/Revision 3/)).toBeVisible();
    await page.getByRole("link", { name: "Business identity" }).click();
    await expect(page.getByLabel("Operating name")).toHaveValue("Nav Co");
    await page.getByRole("link", { name: "Back to workspace" }).click();
    await expect(page.getByText(/Lifecycle: in_progress/)).toBeVisible();
  });

  test("submit onboarding through WP02 proxy", async ({ page }) => {
    const id = randomUUID();
    sessions.set(id, {
      id,
      tenant_id: tenant,
      scope_type: "business",
      scope_id: business,
      owner_user_account_id: submitter,
      status: "draft",
      revision: "1",
      draft_content: {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    await signIn(page);
    await page.goto(`/onboarding/${id}`);
    await page
      .getByTestId("onboarding-submit")
      .getByRole("button", { name: "Submit revision" })
      .click();
    await expect(page.getByTestId("onboarding-submit").getByTestId("form-success")).toBeVisible();
    expect(sessions.get(id)?.status).toBe("submitted");
  });

  test("submitted session – business section not editable", async ({ page }) => {
    const id = randomUUID();
    sessions.set(id, {
      id,
      tenant_id: tenant,
      scope_type: "business",
      scope_id: business,
      owner_user_account_id: submitter,
      status: "submitted",
      revision: "2",
      draft_content: { business: { legalName: "Frozen" } },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    await signIn(page);
    await page.goto(`/onboarding/${id}/business`);
    await expect(page.getByText(/not editable/i)).toBeVisible();
    await expect(page.getByRole("button", { name: "Edit draft section" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Save draft section" })).toBeHidden();
  });

  test("review without workflow.approve – actions unavailable", async ({ page }) => {
    permissions = [];
    authUser = noPermUser;
    const id = randomUUID();
    sessions.set(id, {
      id,
      tenant_id: tenant,
      scope_type: "business",
      scope_id: business,
      owner_user_account_id: submitter,
      status: "submitted",
      revision: "2",
      draft_content: {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    await signIn(page);
    await page.goto(`/onboarding/${id}/review`);
    await expect(page.getByText(/do not hold `workflow.approve`/i)).toBeVisible();
    await expect(page.getByTestId("onboarding-approve")).toHaveCount(0);
  });

  test("review with workflow.approve – approve form available", async ({ page }) => {
    permissions = [...reviewPerms];
    authUser = reviewer;
    const id = randomUUID();
    const revId = randomUUID();
    submittedRevisions.push({
      id: revId,
      session_id: id,
      revision_number: 1,
      submitted_by: submitter,
      submitted_at: new Date().toISOString(),
    });
    sessions.set(id, {
      id,
      tenant_id: tenant,
      scope_type: "business",
      scope_id: business,
      owner_user_account_id: submitter,
      status: "submitted",
      revision: "2",
      draft_content: {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    await signIn(page);
    await page.goto(`/onboarding/${id}/review`);
    await expect(page.getByTestId("onboarding-approve")).toBeVisible();
    const form = page.getByTestId("onboarding-approve");
    await form.getByRole("searchbox", { name: /Submitted revision/ }).fill("1");
    await form.getByRole("option").first().click();
    await form.getByRole("button", { name: "Record approval", exact: true }).click();
    await expect(form.getByTestId("form-success")).toBeVisible();
    expect(reviews.some((r) => r.decision === "approve")).toBe(true);
    expect(capturedBodies.at(-1)).not.toHaveProperty("reviewerUserAccountId");
  });

  test("API unavailable – useful error without false success", async ({ page }) => {
    failListOnce = true;
    await signIn(page);
    await page.goto("/onboarding");
    await expect(page.getByText(/Unavailable/i).first()).toBeVisible();
    await expect(page.getByTestId("empty-state")).toHaveCount(0);
  });

  test("submit failure – error surfaced in form", async ({ page }) => {
    failSubmitOnce = true;
    const id = randomUUID();
    sessions.set(id, {
      id,
      tenant_id: tenant,
      scope_type: "business",
      scope_id: business,
      owner_user_account_id: submitter,
      status: "draft",
      revision: "1",
      draft_content: {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    await signIn(page);
    await page.goto(`/onboarding/${id}`);
    await page
      .getByTestId("onboarding-submit")
      .getByRole("button", { name: "Submit revision" })
      .click();
    await expect(page.getByTestId("onboarding-submit").getByRole("alert")).toBeVisible();
    expect(sessions.get(id)?.status).toBe("draft");
  });

  test("proxy allows onboarding PATCH and rejects unrelated PATCH", async ({ page }) => {
    const id = randomUUID();
    sessions.set(id, {
      id,
      tenant_id: tenant,
      scope_type: "business",
      scope_id: business,
      owner_user_account_id: submitter,
      status: "draft",
      revision: "1",
      draft_content: {},
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    await signIn(page);
    const allowed = await page.request.patch(`/api/bomi/onboarding/${id}`, {
      headers: { "content-type": "application/json", "x-bomi-request": "1" },
      data: { draftContent: { business: { legalName: "Proxy" } }, expectedRevision: 1 },
    });
    expect(allowed.status()).toBe(200);
    const blocked = await page.request.patch("/api/bomi/organisation/businesses/x", {
      headers: { "content-type": "application/json", "x-bomi-request": "1" },
      data: { name: "hack" },
    });
    expect(blocked.status()).toBe(403);
  });
});
