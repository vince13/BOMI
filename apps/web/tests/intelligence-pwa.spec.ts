import { test, expect } from "@playwright/test";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const fullTenant = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const readTenant = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const fullBusiness = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const readBusiness = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbc";
const user = "44444444-4444-4444-8444-444444444444";
const MODEL = "11111111-1111-4111-8111-111111111111";
const PROMPT = "22222222-2222-4222-8222-222222222222";
const ANALYSIS = "33333333-3333-4333-8333-333333333333";
const SOURCE = "44444444-4444-4444-8444-444444444444";
const SOURCE_RECORD = "55555555-5555-4555-8555-555555555555";
const TEST_TOKEN = `${Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
  "base64url",
)}.${Buffer.from(
  JSON.stringify({ sub: "test-operator", exp: Math.floor(Date.now() / 1000) + 3600 }),
).toString("base64url")}.test-signature`;

interface Row {
  [key: string]: unknown;
}

interface Store {
  models: Row[];
  prompts: Row[];
  analyses: Row[];
  sources: Row[];
  proposals: Row[];
}

function seedStore(businessId: string, withAnalysis: boolean): Store {
  const models: Row[] = [
    {
      id: MODEL,
      provider_label: "OpenAI",
      version_label: "gpt-4.1-mini",
      scope_type: "business",
      scope_id: businessId,
      created_at: "2026-12-01T10:00:00Z",
    },
  ];
  const prompts: Row[] = [
    {
      id: PROMPT,
      model_version_id: MODEL,
      prompt_text: "Explain the finance variance with clear assumptions.",
      scope_type: "business",
      scope_id: businessId,
      created_at: "2026-12-01T11:00:00Z",
    },
  ];
  return {
    models,
    prompts,
    analyses: withAnalysis
      ? [
          {
            id: ANALYSIS,
            analysis_kind: "explanation",
            model_version_id: MODEL,
            prompt_version_id: PROMPT,
            assumptions: "The period is closed.",
            uncertainty: "One invoice is unmatched.",
            interpretation: "Payments look higher because two invoices were paid early.",
            scope_type: "business",
            scope_id: businessId,
            created_at: "2026-12-02T10:00:00Z",
          },
        ]
      : [],
    sources: withAnalysis
      ? [
          {
            id: "66666666-6666-4666-8666-666666666666",
            analysis_id: ANALYSIS,
            source_module: "finance",
            source_kind: "finance_invoice",
            source_id: SOURCE_RECORD,
            scope_type: "business",
            scope_id: businessId,
            created_at: "2026-12-02T10:00:00Z",
          },
        ]
      : [],
    proposals: [],
  };
}

let stores: Record<string, Store> = {};
let capturedAnalysis: {
  body?: Record<string, unknown>;
  authorization?: string;
  tenant?: string;
} = {};

function resetStores() {
  stores = {
    [fullTenant]: seedStore(fullBusiness, false),
    [readTenant]: seedStore(readBusiness, true),
  };
  capturedAnalysis = {};
}

let backend: http.Server;

test.beforeAll(async () => {
  resetStores();
  backend = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1:4512");
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const body = chunks.length
      ? (JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>)
      : {};
    if (url.pathname === "/__reset" && req.method === "POST") {
      resetStores();
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    res.setHeader("content-type", "application/json");
    const tenantHeader = req.headers["x-tenant-id"];
    const tenant =
      typeof tenantHeader === "string"
        ? tenantHeader
        : url.pathname === "/api/v1/auth/session"
          ? String(body.tenantId ?? "")
          : fullTenant;
    const effectiveTenant = stores[tenant] ? tenant : fullTenant;
    const store = stores[effectiveTenant] ?? seedStore(fullBusiness, false);
    const businessId = effectiveTenant === readTenant ? readBusiness : fullBusiness;

    if (url.pathname === "/api/v1/tenants" && req.method === "GET") {
      res.end(
        JSON.stringify([
          { tenantId: fullTenant, legalName: "BOMI Assurance Ltd" },
          { tenantId: readTenant, legalName: "Read Only Ltd" },
        ]),
      );
      return;
    }
    if (url.pathname === "/api/v1/auth/session" && req.method === "GET") {
      res.end(
        JSON.stringify({
          userAccountId: user,
          tenantId: effectiveTenant,
          displayName: "Assurance Tester",
        }),
      );
      return;
    }
    if (url.pathname === "/api/v1/organisation/businesses" && req.method === "GET") {
      res.end(
        JSON.stringify([
          {
            id: businessId,
            name: effectiveTenant === readTenant ? "Read Only Kitchen" : "D Sams Kitchen",
            status: "active",
          },
        ]),
      );
      return;
    }
    if (
      url.pathname === "/api/v1/organisation/legal-entities" ||
      url.pathname === "/api/v1/organisation/brands" ||
      url.pathname === "/api/v1/organisation/branches" ||
      url.pathname === "/api/v1/organisation/locations"
    ) {
      res.end("[]");
      return;
    }
    if (url.pathname === "/api/v1/operational/effective-permissions") {
      const isReadOnly = effectiveTenant === readTenant;
      const permissions = [
        {
          code: "ai.read",
          scope_type: "business",
          scope_id: businessId,
          source: "ai_permission_grants",
        },
        {
          code: "finance.read",
          scope_type: "business",
          scope_id: businessId,
          source: "finance_permission_grants",
        },
        ...(isReadOnly
          ? []
          : [
              {
                code: "ai.register_model",
                scope_type: "business",
                scope_id: businessId,
                source: "ai_permission_grants",
              },
              {
                code: "ai.record_analysis",
                scope_type: "business",
                scope_id: businessId,
                source: "ai_permission_grants",
              },
            ]),
      ];
      res.end(JSON.stringify(permissions));
      return;
    }
    if (url.pathname === "/api/v1/operational/ai/model-versions" && req.method === "GET") {
      res.end(JSON.stringify(store.models));
      return;
    }
    if (url.pathname === "/api/v1/operational/ai/prompt-versions" && req.method === "GET") {
      res.end(JSON.stringify(store.prompts));
      return;
    }
    if (url.pathname === "/api/v1/operational/ai/analyses" && req.method === "GET") {
      res.end(JSON.stringify(store.analyses));
      return;
    }
    if (url.pathname === "/api/v1/operational/ai/analysis-sources" && req.method === "GET") {
      res.end(JSON.stringify(store.sources));
      return;
    }
    if (url.pathname === "/api/v1/operational/ai/configuration-proposals" && req.method === "GET") {
      res.end(JSON.stringify(store.proposals));
      return;
    }
    if (
      [
        "/api/v1/ai/provider-connections",
        "/api/v1/ai/executable-models",
        "/api/v1/ai/task-catalogue",
        "/api/v1/ai/task-runs",
        "/api/v1/ai/usage",
      ].includes(url.pathname) &&
      req.method === "GET"
    ) {
      res.end(JSON.stringify([]));
      return;
    }
    if (url.pathname === "/api/v1/ai/source-types" && req.method === "GET") {
      res.end(
        JSON.stringify([
          {
            id: "finance:finance_invoice",
            sourceModule: "finance",
            sourceKind: "finance_invoice",
            moduleLabel: "Finance",
            typeLabel: "Invoice",
            recordLabel: "invoice",
            help: "A finance invoice recorded at this level.",
          },
        ]),
      );
      return;
    }
    if (url.pathname === "/api/v1/ai/source-records" && req.method === "GET") {
      const query = (url.searchParams.get("q") ?? "").toLowerCase();
      const records = [
        {
          id: SOURCE_RECORD,
          label: "Cement supplier invoice",
          detail: "NGN 125,000.00 · 01 Dec 2026",
        },
      ];
      res.end(
        JSON.stringify(records.filter((record) => record.label.toLowerCase().includes(query))),
      );
      return;
    }
    if (url.pathname === "/api/v1/ai/model-versions" && req.method === "POST") {
      const id = randomUUID();
      store.models.push({
        id,
        provider_label: body.providerLabel,
        version_label: body.versionLabel,
        scope_type: body.scopeType,
        scope_id: body.scopeId,
        created_at: new Date().toISOString(),
      });
      res.statusCode = 201;
      res.end(JSON.stringify({ ok: true, id }));
      return;
    }
    if (url.pathname === "/api/v1/ai/prompt-versions" && req.method === "POST") {
      const id = randomUUID();
      store.prompts.push({
        id,
        model_version_id: body.modelVersionId,
        prompt_text: body.promptText,
        scope_type: body.scopeType,
        scope_id: body.scopeId,
        created_at: new Date().toISOString(),
      });
      res.statusCode = 201;
      res.end(JSON.stringify({ ok: true, id }));
      return;
    }
    if (url.pathname === "/api/v1/ai/analyses" && req.method === "POST") {
      capturedAnalysis = {
        body,
        authorization: req.headers.authorization,
        tenant: typeof tenantHeader === "string" ? tenantHeader : undefined,
      };
      const id = randomUUID();
      store.analyses.push({
        id,
        analysis_kind: body.analysisKind,
        model_version_id: body.modelVersionId,
        prompt_version_id: body.promptVersionId,
        assumptions: body.assumptions,
        uncertainty: body.uncertainty,
        interpretation: body.interpretation,
        scope_type: body.scopeType,
        scope_id: body.scopeId,
        created_at: new Date().toISOString(),
      });
      store.sources.push({
        id: randomUUID(),
        analysis_id: id,
        source_module: body.sourceModule,
        source_kind: body.sourceKind,
        source_id: body.sourceId,
        scope_type: body.scopeType,
        scope_id: body.scopeId,
        created_at: new Date().toISOString(),
      });
      res.statusCode = 201;
      res.end(JSON.stringify({ ok: true, id }));
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ code: "not_found", message: "not found" }));
  });
  await new Promise<void>((resolve) => backend.listen(4512, "127.0.0.1", resolve));
});

test.afterAll(async () => {
  await new Promise<void>((resolve) => backend.close(() => resolve()));
});

test.beforeEach(async () => {
  await fetch("http://127.0.0.1:4512/__reset", { method: "POST" });
});

async function operatorLogin(page: import("@playwright/test").Page, tenant: string) {
  await page.goto("/login?mode=operator");
  await expect(page.getByRole("heading", { name: "Sign in to BOMI" })).toBeVisible();
  await page.getByLabel("Authorised tenant UUID").fill(tenant);
  await page.getByLabel("Bearer access token").fill(TEST_TOKEN);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await page.goto("/intelligence");
  await expect(page.getByRole("heading", { name: "Intelligence", level: 1 })).toBeVisible();
}

const evidenceDir = path.resolve(
  __dirname,
  "../../../.local/evidence/intelligence-review-2026-12-24",
);

test("cards open direct human-readable forms and a recorded analysis persists in the list", async ({
  page,
}) => {
  fs.mkdirSync(evidenceDir, { recursive: true });
  await operatorLogin(page, fullTenant);

  for (const card of ["analyses", "model-labels", "prompt-versions", "configuration-proposals"]) {
    await expect(page.getByTestId(`intelligence-card-${card}`)).toBeVisible();
  }
  await expect(
    page.getByText("Plain-language explanations, anomalies, risks, forecasts and recommendations"),
  ).toBeVisible();
  await expect(
    page.getByText("Provider and version labels that identify which model framed an analysis"),
  ).toBeVisible();
  await expect(
    page.getByText("Suggestions for organisation structure, workflow or controls"),
  ).toBeVisible();
  await expect(page.getByTestId("open-record-analysis")).toBeVisible();
  await expect(page.getByTestId("open-register-model")).toBeVisible();
  await expect(page.getByTestId("open-register-prompt")).toBeVisible();
  await expect(page.getByTestId("intelligence-card-configuration-proposals")).toContainText(
    "Read-only",
  );
  await expect(page.getByTestId("analyses-empty")).toContainText(
    "No analyses have been recorded at the levels you can view yet.",
  );
  await expect(page.getByTestId("proposals-list-empty")).toContainText(
    "No configuration proposals are visible to you yet.",
  );

  // Model labels: top-right action opens the form directly and the new label persists.
  await page.getByTestId("open-register-model").click();
  await expect(page.getByTestId("open-register-model")).toHaveAttribute("aria-expanded", "true");
  const modelForm = page.getByTestId("form-register-model");
  await expect(modelForm).toBeVisible();
  await expect(modelForm).not.toContainText("UUID");
  await expect(modelForm.getByText("Who supplies or defines the model")).toBeVisible();
  await modelForm.getByLabel("Provider label").fill("Internal template");
  await modelForm.getByLabel("Version label").fill("v2");
  await modelForm.getByTestId("form-register-model-submit").click();
  await expect(page.getByTestId("intelligence-success")).toContainText(
    "Model label “Internal template — v2” registered",
  );
  await expect(page.getByTestId("models-list")).toContainText("Internal template — v2");

  // Prompt versions: direct action, model chosen by name rather than UUID.
  await page.getByTestId("open-register-prompt").click();
  const promptForm = page.getByTestId("form-register-prompt");
  await expect(promptForm).toBeVisible();
  await expect(promptForm).not.toContainText("UUID");
  await promptForm.getByTestId("prompt-model-picker").fill("Internal");
  await promptForm.getByRole("option", { name: /Internal template — v2/ }).click();
  await promptForm
    .getByLabel("Prompt text")
    .fill("Summarise the cited record and separate assumptions from uncertainty.");
  await promptForm.getByTestId("form-register-prompt-submit").click();
  await expect(page.getByTestId("intelligence-success")).toContainText("Prompt version saved");
  await expect(page.getByTestId("prompts-list")).toContainText(
    "Summarise the cited record and separate assumptions from uncertainty.",
  );

  // Record analysis: every selector is human-readable; no UUID entry anywhere.
  await page.getByTestId("open-record-analysis").click();
  const analysisForm = page.getByTestId("form-record-analysis");
  await expect(analysisForm).toBeVisible();
  await expect(analysisForm).not.toContainText("UUID");
  expect(await analysisForm.locator("input[placeholder*='UUID' i]").count()).toBe(0);

  await analysisForm.getByTestId("analysis-model-picker").fill("OpenAI");
  await analysisForm.getByRole("option", { name: /OpenAI — gpt-4\.1-mini/ }).click();
  await expect(analysisForm.getByTestId("analysis-prompt-picker-selected")).toContainText(
    "Explain the finance variance",
  );
  await expect(analysisForm.getByTestId("analysis-source-records")).toContainText(
    "Cement supplier invoice",
  );
  await analysisForm.getByRole("option", { name: /Cement supplier invoice/ }).click();
  await expect(analysisForm.getByTestId("analysis-source-selected")).toContainText(
    "Cement supplier invoice",
  );
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: path.join(evidenceDir, "desktop-intelligence-analysis-form.png"),
    fullPage: true,
  });

  // Validation feedback preserves typed entries.
  await analysisForm.getByLabel("Assumptions").fill("The period is closed.");
  await analysisForm.getByTestId("form-record-analysis-submit").click();
  await expect(analysisForm.locator("#analysis-uncertainty-error")).toContainText(
    "could make this interpretation incomplete or wrong",
  );
  await expect(analysisForm.getByLabel("Assumptions")).toHaveValue("The period is closed.");

  await analysisForm
    .getByLabel("Uncertainty")
    .fill("Two invoices are not yet matched to goods receipts.");
  await analysisForm
    .getByLabel("Interpretation")
    .fill("Payments were higher because two invoices were paid early; confirm they were due.");
  await analysisForm.getByTestId("form-record-analysis-submit").click();

  await expect(page.getByTestId("intelligence-success")).toContainText(
    "Analysis recorded at D Sams Kitchen (Business) using OpenAI — gpt-4.1-mini",
  );
  await expect(page.getByTestId("analyses-list")).toContainText("Explanation");
  await expect(page.getByTestId("analyses-list")).toContainText("Cites Finance · Invoice");
  await expect(page.getByTestId("analyses-list")).toContainText("OpenAI — gpt-4.1-mini");

  expect(capturedAnalysis.authorization).toBe(`Bearer ${TEST_TOKEN}`);
  expect(capturedAnalysis.tenant).toBe(fullTenant);
  expect(capturedAnalysis.body).toMatchObject({
    analysisKind: "explanation",
    modelVersionId: MODEL,
    promptVersionId: PROMPT,
    sourceModule: "finance",
    sourceKind: "finance_invoice",
    sourceId: SOURCE_RECORD,
    scopeType: "business",
    scopeId: fullBusiness,
    assumptions: "The period is closed.",
  });
  expect(JSON.stringify(capturedAnalysis.body)).not.toContain("actor");

  // Let the transient toast clear so evidence shows the persistent confirmation and page.
  await page.waitForTimeout(5_200);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: path.join(evidenceDir, "desktop-intelligence-after-analysis.png"),
    fullPage: true,
  });

  await page.setViewportSize({ width: 820, height: 1180 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.getByTestId("open-record-analysis")).toBeVisible();
  await expect(page.getByTestId("analyses-list")).toContainText("Cites Finance · Invoice");
  await page.screenshot({
    path: path.join(evidenceDir, "tablet-intelligence-after-analysis.png"),
    fullPage: true,
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.getByRole("heading", { name: "Intelligence", level: 1 })).toBeVisible();
  await expect(page.getByTestId("open-record-analysis")).toBeVisible();
  await expect(page.getByTestId("analyses-list")).toContainText("Cites Finance · Invoice");
  await page.screenshot({
    path: path.join(evidenceDir, "mobile-intelligence-after-analysis.png"),
    fullPage: true,
  });

  // The form also opens and remains human-readable at mobile width.
  await page.getByTestId("open-record-analysis").click();
  const mobileForm = page.getByTestId("form-record-analysis");
  await expect(mobileForm).toBeVisible();
  await expect(mobileForm).not.toContainText("UUID");
  await expect(mobileForm.getByTestId("analysis-source-records")).toContainText(
    "Cement supplier invoice",
  );
  await page.screenshot({
    path: path.join(evidenceDir, "mobile-intelligence-analysis-form.png"),
    fullPage: true,
  });
});

test("read-only actor sees descriptions and records but no form actions", async ({ page }) => {
  await operatorLogin(page, readTenant);

  for (const card of ["analyses", "model-labels", "prompt-versions", "configuration-proposals"]) {
    await expect(page.getByTestId(`intelligence-card-${card}`)).toBeVisible();
  }
  await expect(page.getByTestId("open-record-analysis")).toHaveCount(0);
  await expect(page.getByTestId("open-register-model")).toHaveCount(0);
  await expect(page.getByTestId("open-register-prompt")).toHaveCount(0);
  await expect(page.getByTestId("intelligence-card-analyses")).toContainText("View only");
  await expect(page.getByTestId("intelligence-card-model-labels")).toContainText("View only");
  await expect(page.getByTestId("intelligence-card-prompt-versions")).toContainText("View only");
  await expect(page.getByTestId("intelligence-card-configuration-proposals")).toContainText(
    "Read-only",
  );
  await expect(page.getByTestId("analyses-list")).toContainText("Cites Finance · Invoice");
  await expect(page.getByTestId("analyses-list")).toContainText("OpenAI — gpt-4.1-mini");
  await expect(page.getByTestId("models-list")).toContainText("OpenAI — gpt-4.1-mini");
  await expect(page.getByTestId("form-record-analysis")).toHaveCount(0);
  await expect(page.getByTestId("form-register-model")).toHaveCount(0);
  await expect(page.getByTestId("form-register-prompt")).toHaveCount(0);
});
