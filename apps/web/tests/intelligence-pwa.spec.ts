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
const PROVIDER_CONNECTION = "77777777-7777-4777-8777-777777777777";
const EXECUTABLE_MODEL = "88888888-8888-4888-8888-888888888888";
const USAGE_BUDGET = "99999999-9999-4999-8999-999999999999";
const ANALYSIS_SCHEDULE = "aaaaaaaa-1111-4111-8111-111111111111";
const TASK_RUN = "bbbbbbbb-2222-4222-8222-222222222222";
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
  providerConnections: Row[];
  executableModels: Row[];
  taskCatalogue: Row[];
  taskRuns: Row[];
  taskRunDetails: Record<string, Row>;
  usage: Row[];
  providerTests: Row[];
  defaultModels: Row[];
  usageBudgets: Row[];
  schedules: Row[];
}

let activeScenario: "legacy" | "governance" = "legacy";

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
    providerConnections: [],
    executableModels: [],
    taskCatalogue: [],
    taskRuns: [],
    taskRunDetails: {},
    usage: [],
    providerTests: [],
    defaultModels: [],
    usageBudgets: [],
    schedules: [],
  };
}

function seedGovernance(store: Store, businessId: string) {
  store.providerConnections = [
    {
      id: PROVIDER_CONNECTION,
      name: "Primary OpenRouter",
      providerKey: "openrouter",
      ownership: "business_owned",
      status: "active",
      scopeType: "business",
      scopeId: businessId,
      endpointUrl: "https://openrouter.ai/api/v1",
      modelAllowlist: ["qwen/qwen3.6-35b-a3b"],
      network: {},
      createdAt: "2026-12-01T09:00:00Z",
    },
  ];
  store.executableModels = [
    {
      id: EXECUTABLE_MODEL,
      connectionId: PROVIDER_CONNECTION,
      connectionName: "Primary OpenRouter",
      providerKey: "openrouter",
      modelKey: "qwen/qwen3.6-35b-a3b",
      displayName: "Qwen 3.6",
      status: "active",
      capabilities: ["structured_output", "analysis", "citations"],
      contextWindowTokens: 131072,
      maxOutputTokens: 6000,
      inputCostPerMillionUsd: 0.2,
      outputCostPerMillionUsd: 0.6,
      scopeType: "business",
      scopeId: businessId,
      createdAt: "2026-12-01T09:05:00Z",
    },
  ];
  const required = ["structured_output", "analysis", "citations"];
  store.taskCatalogue = [
    {
      key: "inventory",
      version: 1,
      title: "Inventory position review",
      description: "Summarise stock items, locations, recent movements and count variances.",
      supportedScopeTypes: ["business", "branch", "location"],
      requiredPermissions: ["inventory.read"],
      requiredCapabilities: required,
    },
    {
      key: "product_performance",
      version: 1,
      title: "Product performance review",
      description: "Review product catalogue, variants, prices and recent orders.",
      supportedScopeTypes: ["business"],
      requiredPermissions: ["commerce.catalogue.read", "commerce.order.read"],
      requiredCapabilities: required,
    },
    {
      key: "procurement",
      version: 1,
      title: "Procurement pipeline review",
      description: "Summarise open requisitions, orders, receipts and matching exceptions.",
      supportedScopeTypes: ["business", "branch"],
      requiredPermissions: ["procurement.read"],
      requiredCapabilities: required,
    },
    {
      key: "operations",
      version: 1,
      title: "Operational exceptions review",
      description: "Explain open operational exceptions and missing workflow activity.",
      supportedScopeTypes: ["business"],
      requiredPermissions: ["reporting.read"],
      requiredCapabilities: required,
    },
    {
      key: "finance",
      version: 1,
      title: "Finance control review",
      description: "Review postings, invoices, payments, budgets and commitments.",
      supportedScopeTypes: ["business", "branch"],
      requiredPermissions: ["finance.read"],
      requiredCapabilities: required,
    },
  ];
  const runOutput = {
    summary: "Two supplier invoices have no matching goods receipt yet.",
    observations: [
      {
        text: "Two finance invoices are recorded without a matching receipt.",
        citationIds: [SOURCE_RECORD],
      },
    ],
    inferences: [
      {
        text: "The invoices may have been entered before goods arrived.",
        citationIds: [SOURCE_RECORD],
        confidence: "medium",
      },
    ],
    recommendations: [
      {
        text: "Confirm the two unmatched supplier invoices before month end.",
        citationIds: [SOURCE_RECORD],
        requiresHumanApproval: true,
      },
      {
        text: "Ask the receiving team to record the missing goods receipts.",
        citationIds: [SOURCE_RECORD],
        requiresHumanApproval: true,
      },
    ],
    assumptions: ["The selected period contains all open receipts."],
    uncertainty: "Receipt records for the last two days may still be in progress.",
    limitations: ["Only records supplied to this task were considered."],
  };
  const run: Row = {
    id: TASK_RUN,
    taskKey: "finance",
    taskVersion: 1,
    scopeType: "business",
    scopeId: businessId,
    modelId: EXECUTABLE_MODEL,
    modelDisplayName: "Qwen 3.6",
    modelKey: "qwen/qwen3.6-35b-a3b",
    connectionName: "Primary OpenRouter",
    providerKey: "openrouter",
    status: "succeeded",
    attempt: 1,
    maxAttempts: 3,
    citationCount: 1,
    parameters: { periodDays: 30, maxRecords: 25 },
    createdAt: "2026-12-20T10:00:00Z",
    updatedAt: "2026-12-20T10:00:12Z",
    review: {
      id: "cccccccc-3333-4333-8333-333333333333",
      decision: "accepted",
      conclusion: "Reviewed and accepted as advisory; confirm receipts before acting.",
      reviewerUserAccountId: user,
      createdAt: "2026-12-20T11:00:00Z",
    },
  };
  store.taskRuns = [run];
  store.taskRunDetails = {
    [TASK_RUN]: {
      ...run,
      output: runOutput,
      citations: [
        {
          citationId: SOURCE_RECORD,
          sourceModule: "finance",
          sourceKind: "finance_invoice",
          sourceTable: "finance_invoices",
          sourceId: SOURCE_RECORD,
          createdAt: "2026-12-20T10:00:12Z",
        },
      ],
      attempts: [
        {
          attemptNumber: 1,
          status: "succeeded",
          errorCode: null,
          retryable: false,
          providerRequestId: "req_synthetic_001",
          inputTokens: 1200,
          outputTokens: 400,
          cachedInputTokens: 0,
          totalTokens: 1600,
          estimatedCostUsd: 0.0006,
          providerReportedCostUsd: 0.0006,
          startedAt: "2026-12-20T10:00:00Z",
          finishedAt: "2026-12-20T10:00:12Z",
        },
      ],
      workflowLinks: [],
    },
  };
  store.usage = [
    {
      taskKey: "finance",
      modelId: EXECUTABLE_MODEL,
      modelDisplayName: "Qwen 3.6",
      modelKey: "qwen/qwen3.6-35b-a3b",
      scopeType: "business",
      scopeId: businessId,
      providerAttempts: 2,
      inputTokens: 2400,
      outputTokens: 800,
      cachedInputTokens: 0,
      estimatedCostUsd: 0.00096,
      providerReportedCostUsd: 0.00096,
    },
  ];
  store.providerTests = [
    {
      id: "dddddddd-4444-4444-8444-444444444444",
      connectionId: PROVIDER_CONNECTION,
      modelId: EXECUTABLE_MODEL,
      modelDisplayName: "Qwen 3.6",
      modelKey: "qwen/qwen3.6-35b-a3b",
      connectionName: "Primary OpenRouter",
      providerKey: "openrouter",
      scopeType: "business",
      scopeId: businessId,
      status: "succeeded",
      latencyMs: 142,
      errorCode: null,
      testedByUserAccountId: user,
      createdAt: "2026-12-18T08:00:00Z",
    },
  ];
  store.defaultModels = [
    {
      scopeType: "business",
      scopeId: businessId,
      modelId: EXECUTABLE_MODEL,
      modelDisplayName: "Qwen 3.6",
      modelKey: "qwen/qwen3.6-35b-a3b",
      connectionName: "Primary OpenRouter",
      providerKey: "openrouter",
      updatedByUserAccountId: user,
      updatedAt: "2026-12-18T08:05:00Z",
    },
  ];
  store.usageBudgets = [
    {
      id: USAGE_BUDGET,
      name: "Monthly AI analysis limit",
      scopeType: "business",
      scopeId: businessId,
      monthlyLimitUsd: 25,
      warningThresholdPercent: 80,
      enforcementMode: "monitor",
      status: "active",
      ownerUserAccountId: user,
      monthSpentUsd: 6.5,
      monthRunCount: 4,
      monthPercentUsed: 26,
      createdAt: "2026-12-01T09:10:00Z",
      updatedAt: "2026-12-18T08:10:00Z",
    },
  ];
  store.schedules = [
    {
      id: ANALYSIS_SCHEDULE,
      name: "Weekly finance control review",
      taskKey: "finance",
      taskVersion: 1,
      modelId: EXECUTABLE_MODEL,
      modelDisplayName: "Qwen 3.6",
      modelKey: "qwen/qwen3.6-35b-a3b",
      connectionName: "Primary OpenRouter",
      providerKey: "openrouter",
      scopeType: "business",
      scopeId: businessId,
      parameters: { periodDays: 30, maxRecords: 25 },
      cadence: "weekly",
      nextRunAt: "2026-12-28T08:00:00Z",
      lastRunAt: null,
      lastTaskRunId: null,
      runCount: 1,
      status: "active",
      createdByUserAccountId: user,
      ownerUserAccountId: user,
      createdAt: "2026-12-10T09:00:00Z",
      updatedAt: "2026-12-18T08:10:00Z",
    },
  ];
}

let stores: Record<string, Store> = {};
let capturedAnalysis: {
  body?: Record<string, unknown>;
  authorization?: string;
  tenant?: string;
} = {};

function resetStores(scenario: "legacy" | "governance" = "legacy") {
  activeScenario = scenario;
  stores = {
    [fullTenant]: seedStore(fullBusiness, false),
    [readTenant]: seedStore(readBusiness, true),
  };
  if (scenario === "governance") {
    seedGovernance(stores[fullTenant], fullBusiness);
    seedGovernance(stores[readTenant], readBusiness);
  }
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
      const requested = body.scenario === "governance" ? "governance" : "legacy";
      resetStores(requested);
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ ok: true, scenario: requested }));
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
              ...(activeScenario === "governance"
                ? [
                    "ai.manage_providers",
                    "ai.test_providers",
                    "ai.run_task",
                    "ai.review_output",
                    "ai.manage_budgets",
                    "ai.manage_schedules",
                    "ai.submit_workflow",
                    "ai.view_usage",
                  ].map((code) => ({
                    code,
                    scope_type: "business",
                    scope_id: businessId,
                    source: "ai_permission_grants",
                  }))
                : []),
              ...(activeScenario === "governance"
                ? [
                    ["inventory.read", "inventory_permission_grants"],
                    ["commerce.catalogue.read", "commerce_permission_grants"],
                    ["commerce.order.read", "commerce_permission_grants"],
                    ["procurement.read", "procurement_permission_grants"],
                    ["reporting.read", "reporting_permission_grants"],
                    ["workflow.submit", "workflow_permission_grants"],
                  ].map(([code, source]) => ({
                    code,
                    scope_type: "business",
                    scope_id: businessId,
                    source,
                  }))
                : []),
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
        "/api/v1/ai/provider-connection-tests",
        "/api/v1/ai/default-models",
        "/api/v1/ai/usage-budgets",
        "/api/v1/ai/analysis-schedules",
      ].includes(url.pathname) &&
      req.method === "GET"
    ) {
      const map: Record<string, Row[]> = {
        "/api/v1/ai/provider-connections": store.providerConnections,
        "/api/v1/ai/executable-models": store.executableModels,
        "/api/v1/ai/task-catalogue": store.taskCatalogue,
        "/api/v1/ai/task-runs": store.taskRuns,
        "/api/v1/ai/usage": store.usage,
        "/api/v1/ai/provider-connection-tests": store.providerTests,
        "/api/v1/ai/default-models": store.defaultModels,
        "/api/v1/ai/usage-budgets": store.usageBudgets,
        "/api/v1/ai/analysis-schedules": store.schedules,
      };
      res.end(JSON.stringify(map[url.pathname] ?? []));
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
    if (url.pathname === "/api/v1/ai/default-models" && req.method === "POST") {
      const model = store.executableModels.find((row) => row.id === body.modelId);
      if (!model) {
        res.statusCode = 400;
        res.end(
          JSON.stringify({
            code: "ai_configuration_invalid",
            message:
              "Only an active model on an active connection at this level can be the default.",
          }),
        );
        return;
      }
      const index = store.defaultModels.findIndex(
        (row) => row.scopeType === model.scopeType && row.scopeId === model.scopeId,
      );
      const row = {
        scopeType: model.scopeType,
        scopeId: model.scopeId,
        modelId: model.id,
        modelDisplayName: model.displayName,
        modelKey: model.modelKey,
        connectionName: model.connectionName,
        providerKey: model.providerKey,
        updatedByUserAccountId: user,
        updatedAt: new Date().toISOString(),
      };
      if (index >= 0) store.defaultModels[index] = row;
      else store.defaultModels.push(row);
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    const providerTestMatch = url.pathname.match(
      /^\/api\/v1\/ai\/provider-connections\/([^/]+)\/test$/,
    );
    if (providerTestMatch && req.method === "POST") {
      const connection = store.providerConnections.find((row) => row.id === providerTestMatch[1]);
      const model = store.executableModels.find(
        (row) => row.id === body.modelId && row.connectionId === providerTestMatch[1],
      );
      if (!connection || !model) {
        res.statusCode = 400;
        res.end(
          JSON.stringify({
            code: "ai_provider_test_invalid",
            message: "The selected model is not active on this provider connection.",
          }),
        );
        return;
      }
      const id = randomUUID();
      store.providerTests.unshift({
        id,
        connectionId: connection.id,
        modelId: model.id,
        modelDisplayName: model.displayName,
        modelKey: model.modelKey,
        connectionName: connection.name,
        providerKey: connection.providerKey,
        scopeType: connection.scopeType,
        scopeId: connection.scopeId,
        status: "succeeded",
        latencyMs: 118,
        errorCode: null,
        testedByUserAccountId: user,
        createdAt: new Date().toISOString(),
      });
      res.end(
        JSON.stringify({ ok: true, id, status: "succeeded", latencyMs: 118, errorCode: null }),
      );
      return;
    }
    if (url.pathname === "/api/v1/ai/usage-budgets" && req.method === "POST") {
      if (
        store.usageBudgets.some(
          (row) =>
            row.status === "active" &&
            row.scopeType === body.scopeType &&
            row.scopeId === body.scopeId,
        )
      ) {
        res.statusCode = 409;
        res.end(
          JSON.stringify({
            code: "ai_budget_exists",
            message:
              "This level already has an active AI usage budget. Update or archive it instead.",
          }),
        );
        return;
      }
      const id = randomUUID();
      store.usageBudgets.push({
        id,
        name: body.name,
        scopeType: body.scopeType,
        scopeId: body.scopeId,
        monthlyLimitUsd: body.monthlyLimitUsd,
        warningThresholdPercent: body.warningThresholdPercent,
        enforcementMode: body.enforcementMode,
        status: "active",
        ownerUserAccountId: user,
        monthSpentUsd: 0,
        monthRunCount: 0,
        monthPercentUsed: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      res.statusCode = 201;
      res.end(JSON.stringify({ ok: true, id }));
      return;
    }
    const budgetMatch = url.pathname.match(/^\/api\/v1\/ai\/usage-budgets\/([^/]+)$/);
    if (budgetMatch && req.method === "POST") {
      const budget = store.usageBudgets.find((row) => row.id === budgetMatch[1]);
      if (!budget) {
        res.statusCode = 404;
        res.end(
          JSON.stringify({ code: "ai_record_not_found", message: "The AI record was not found." }),
        );
        return;
      }
      budget.status = body.status;
      budget.monthlyLimitUsd = body.monthlyLimitUsd;
      budget.warningThresholdPercent = body.warningThresholdPercent;
      budget.enforcementMode = body.enforcementMode;
      budget.updatedAt = new Date().toISOString();
      const limit = Number(budget.monthlyLimitUsd);
      budget.monthPercentUsed =
        limit > 0 ? Math.round((Number(budget.monthSpentUsd) / limit) * 10000) / 100 : 100;
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    if (url.pathname === "/api/v1/ai/analysis-schedules" && req.method === "POST") {
      const id = randomUUID();
      const model = store.executableModels.find((row) => row.id === body.modelId);
      store.schedules.push({
        id,
        name: body.name,
        taskKey: body.taskKey,
        taskVersion: 1,
        modelId: body.modelId,
        modelDisplayName: model?.displayName ?? "Qwen 3.6",
        modelKey: model?.modelKey ?? "qwen/qwen3.6-35b-a3b",
        connectionName: model?.connectionName ?? "Primary OpenRouter",
        providerKey: model?.providerKey ?? "openrouter",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
        parameters: body.parameters ?? {},
        cadence: body.cadence,
        nextRunAt: body.firstRunAt ?? "2026-12-28T08:00:00Z",
        lastRunAt: null,
        lastTaskRunId: null,
        runCount: 0,
        status: "active",
        createdByUserAccountId: user,
        ownerUserAccountId: user,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      res.statusCode = 201;
      res.end(JSON.stringify({ ok: true, id }));
      return;
    }
    const scheduleStatusMatch = url.pathname.match(
      /^\/api\/v1\/ai\/analysis-schedules\/([^/]+)\/status$/,
    );
    if (scheduleStatusMatch && req.method === "POST") {
      const schedule = store.schedules.find((row) => row.id === scheduleStatusMatch[1]);
      if (!schedule) {
        res.statusCode = 404;
        res.end(
          JSON.stringify({ code: "ai_record_not_found", message: "The AI record was not found." }),
        );
        return;
      }
      schedule.status = body.status;
      schedule.updatedAt = new Date().toISOString();
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    const scheduleRunMatch = url.pathname.match(
      /^\/api\/v1\/ai\/analysis-schedules\/([^/]+)\/run$/,
    );
    if (scheduleRunMatch && req.method === "POST") {
      const schedule = store.schedules.find((row) => row.id === scheduleRunMatch[1]);
      if (!schedule) {
        res.statusCode = 404;
        res.end(
          JSON.stringify({ code: "ai_record_not_found", message: "The AI record was not found." }),
        );
        return;
      }
      schedule.runCount = Number(schedule.runCount ?? 0) + 1;
      schedule.lastRunAt = new Date().toISOString();
      res.statusCode = 201;
      res.end(JSON.stringify({ ok: true, taskRunId: randomUUID() }));
      return;
    }
    const taskRunDetailMatch = url.pathname.match(/^\/api\/v1\/ai\/task-runs\/([^/]+)$/);
    if (taskRunDetailMatch && req.method === "GET") {
      const detail = store.taskRunDetails[taskRunDetailMatch[1]];
      if (!detail) {
        res.statusCode = 404;
        res.end(
          JSON.stringify({ code: "ai_task_not_found", message: "The AI task run was not found." }),
        );
        return;
      }
      res.end(JSON.stringify(detail));
      return;
    }
    const taskWorkflowMatch = url.pathname.match(/^\/api\/v1\/ai\/task-runs\/([^/]+)\/workflow$/);
    if (taskWorkflowMatch && req.method === "POST") {
      const detail = store.taskRunDetails[taskWorkflowMatch[1]];
      if (!detail) {
        res.statusCode = 404;
        res.end(
          JSON.stringify({ code: "ai_task_not_found", message: "The AI task run was not found." }),
        );
        return;
      }
      const findingIndex = Number(body.findingIndex);
      const existing = Array.isArray(detail.workflowLinks) ? (detail.workflowLinks as Row[]) : [];
      if (existing.some((link) => Number(link.findingIndex) === findingIndex)) {
        res.statusCode = 409;
        res.end(
          JSON.stringify({
            code: "ai_finding_already_submitted",
            message: "This finding has already been sent to workflow.",
          }),
        );
        return;
      }
      const output = detail.output as Row | undefined;
      const recommendations = Array.isArray(output?.recommendations)
        ? (output?.recommendations as Row[])
        : [];
      const recommendation = recommendations[findingIndex];
      if (!recommendation) {
        res.statusCode = 400;
        res.end(
          JSON.stringify({
            code: "ai_finding_not_ready",
            message:
              "Only a recommendation from a succeeded analysis with an accepted human review can be sent to workflow.",
          }),
        );
        return;
      }
      const workflowTaskId = randomUUID();
      const link = {
        id: randomUUID(),
        workflowTaskId,
        findingIndex,
        findingText: String(recommendation.text ?? ""),
        submittedByUserAccountId: user,
        createdAt: new Date().toISOString(),
      };
      detail.workflowLinks = [...existing, link];
      res.statusCode = 201;
      res.end(JSON.stringify({ ok: true, workflowTaskId, linkId: link.id }));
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

async function openIntelligenceTab(
  page: import("@playwright/test").Page,
  tab: "start" | "recorded" | "ai-tasks" | "reference" | "admin",
) {
  await page.getByTestId(`intelligence-tab-${tab}`).click();
  await expect(page.getByTestId(`intelligence-panel-${tab}`)).toBeVisible();
}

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
  await expect(page.getByTestId("intelligence-panel-start")).toBeVisible();

  await openIntelligenceTab(page, "recorded");
  await expect(page.getByTestId("intelligence-card-analyses")).toBeVisible();
  await expect(
    page.getByText("Plain-language explanations, anomalies, risks, forecasts and recommendations"),
  ).toBeVisible();
  await expect(page.getByTestId("open-record-analysis")).toBeVisible();

  await openIntelligenceTab(page, "reference");
  for (const card of ["model-labels", "prompt-versions", "configuration-proposals"]) {
    await expect(page.getByTestId(`intelligence-card-${card}`)).toBeVisible();
  }
  await expect(
    page.getByText("Provider and version labels that identify which model framed an analysis"),
  ).toBeVisible();
  await expect(
    page.getByText("Suggestions for organisation structure, workflow or controls"),
  ).toBeVisible();
  await expect(page.getByTestId("open-register-model")).toBeVisible();
  await expect(page.getByTestId("open-register-prompt")).toBeVisible();
  await expect(page.getByTestId("intelligence-card-configuration-proposals")).toContainText(
    "Read-only",
  );
  await openIntelligenceTab(page, "recorded");
  await expect(page.getByTestId("analyses-empty")).toContainText(
    "No analyses have been recorded at the levels you can view yet.",
  );

  await openIntelligenceTab(page, "reference");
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
  await openIntelligenceTab(page, "recorded");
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

  await openIntelligenceTab(page, "recorded");
  await expect(page.getByTestId("intelligence-card-analyses")).toBeVisible();
  await expect(page.getByTestId("open-record-analysis")).toHaveCount(0);
  await expect(page.getByTestId("intelligence-card-analyses")).toContainText("View only");
  await expect(page.getByTestId("analyses-list")).toContainText("Cites Finance · Invoice");
  await openIntelligenceTab(page, "reference");
  await expect(page.getByTestId("intelligence-card-model-labels")).toBeVisible();
  await expect(page.getByTestId("open-register-model")).toHaveCount(0);
  await expect(page.getByTestId("open-register-prompt")).toHaveCount(0);
  await expect(page.getByTestId("intelligence-card-model-labels")).toContainText("View only");
  await expect(page.getByTestId("intelligence-card-prompt-versions")).toContainText("View only");
  await expect(page.getByTestId("intelligence-card-configuration-proposals")).toContainText(
    "Read-only",
  );
  await openIntelligenceTab(page, "recorded");
  await expect(page.getByTestId("analyses-list")).toContainText("OpenAI — gpt-4.1-mini");
  await openIntelligenceTab(page, "reference");
  await expect(page.getByTestId("models-list")).toContainText("OpenAI — gpt-4.1-mini");
  await expect(page.getByTestId("form-record-analysis")).toHaveCount(0);
  await expect(page.getByTestId("form-register-model")).toHaveCount(0);
  await expect(page.getByTestId("form-register-prompt")).toHaveCount(0);
});

const platformEvidenceDir = path.resolve(
  __dirname,
  "../../../.local/evidence/intelligence-platform-2026-12-27",
);

async function resetScenario(scenario: "legacy" | "governance") {
  await fetch("http://127.0.0.1:4512/__reset", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ scenario }),
  });
}

test("governance panels support provider check, default model, budgets, schedules and reviewed finding handoff", async ({
  page,
}) => {
  fs.mkdirSync(platformEvidenceDir, { recursive: true });
  await resetScenario("governance");
  await operatorLogin(page, fullTenant);
  await openIntelligenceTab(page, "admin");

  await expect(page.getByTestId("provider-checks-list")).toContainText("Qwen 3.6");
  await expect(page.getByTestId("provider-checks-list")).toContainText("Succeeded");
  await expect(page.getByTestId("default-models-list")).toContainText("Qwen 3.6");
  await expect(page.getByTestId("usage-budgets-list")).toContainText("Monthly AI analysis limit");
  await expect(page.getByTestId("analysis-schedules-list")).toContainText(
    "Weekly finance control review",
  );

  // Provider synthetic check
  await page.getByTestId("open-provider-check").click();
  const providerCheckForm = page.getByTestId("form-provider-check");
  await expect(providerCheckForm).not.toContainText("UUID");
  await providerCheckForm.getByLabel("Model to check").selectOption(EXECUTABLE_MODEL);
  await providerCheckForm.getByTestId("form-provider-check-submit").click();
  await expect(page.getByTestId("intelligence-success")).toContainText("Provider check succeeded");
  await expect(page.getByTestId("provider-checks-list").locator("li")).toHaveCount(2);

  // Default model
  await page.getByTestId("open-default-model").click();
  const defaultForm = page.getByTestId("form-default-model");
  await defaultForm.getByLabel("Default model").selectOption(EXECUTABLE_MODEL);
  await defaultForm.getByTestId("form-default-model-submit").click();
  await expect(page.getByTestId("intelligence-success")).toContainText("Default model set");

  // Archive the existing budget, then create and update a replacement budget.
  const seededBudget = page
    .getByTestId("usage-budget-item")
    .filter({ hasText: "Monthly AI analysis limit" });
  await seededBudget.getByTestId("edit-usage-budget").click();
  const archiveForm = seededBudget.getByTestId("form-update-budget");
  await archiveForm.getByLabel("Status").selectOption("archived");
  await archiveForm.getByTestId("form-update-budget-submit").click();
  await expect(page.getByTestId("intelligence-success")).toContainText("Budget archived");
  await expect(seededBudget).toContainText("Archived");

  await page.getByTestId("open-usage-budget").click();
  const budgetForm = page.getByTestId("form-usage-budget");
  await expect(budgetForm).not.toContainText("UUID");
  await budgetForm.getByLabel("Budget name").fill("Finance monthly limit");
  await budgetForm.getByLabel("Monthly limit (USD)").fill("40");
  await budgetForm.getByLabel("Warn at (% of limit)").fill("75");
  await budgetForm.getByLabel("When the limit is reached").selectOption("block_new_runs");
  await budgetForm.getByTestId("form-usage-budget-submit").click();
  await expect(page.getByTestId("intelligence-success")).toContainText(
    "Usage budget “Finance monthly limit” created",
  );
  await expect(page.getByTestId("usage-budgets-list")).toContainText("Finance monthly limit");

  const financeBudget = page
    .getByTestId("usage-budget-item")
    .filter({ hasText: "Finance monthly limit" });
  await financeBudget.getByTestId("edit-usage-budget").click();
  const updateForm = financeBudget.getByTestId("form-update-budget");
  await updateForm.getByLabel("Monthly limit (USD)").fill("60");
  await updateForm.getByTestId("form-update-budget-submit").click();
  await expect(page.getByTestId("intelligence-success")).toContainText("Budget updated");
  await expect(financeBudget).toContainText("$60");

  // Flexible schedule: wait for the seeded budget modal to close, then create a schedule.
  await expect(page.getByTestId("form-usage-budget")).toHaveCount(0);
  await page.getByTestId("open-analysis-schedule").click();
  const scheduleForm = page.getByTestId("form-analysis-schedule");
  await expect(scheduleForm).not.toContainText("UUID");
  await scheduleForm.getByLabel("Schedule name").fill("Daily inventory review");
  await scheduleForm.getByLabel("Analysis task").selectOption("inventory");
  await scheduleForm.getByLabel("Executable model").selectOption(EXECUTABLE_MODEL);
  await scheduleForm.getByLabel("How often").selectOption("daily");
  await scheduleForm.getByTestId("form-analysis-schedule-submit").click();
  await expect(page.getByTestId("intelligence-success")).toContainText(
    "Schedule “Daily inventory review” saved",
  );
  const createdSchedule = page
    .getByTestId("analysis-schedule-item")
    .filter({ hasText: "Daily inventory review" });
  await expect(createdSchedule).toContainText("Active");
  await createdSchedule.getByTestId("toggle-analysis-schedule").click();
  await expect(page.getByTestId("intelligence-success")).toContainText("Schedule paused");
  await expect(createdSchedule).toContainText("Paused");
  await createdSchedule.getByTestId("toggle-analysis-schedule").click();
  await expect(page.getByTestId("intelligence-success")).toContainText("Schedule resumed");
  await createdSchedule.getByTestId("run-analysis-schedule").click();
  await expect(page.getByTestId("intelligence-success")).toContainText(
    "Analysis queued from this schedule",
  );

  // Reviewed finding -> ordinary workflow task
  await openIntelligenceTab(page, "ai-tasks");
  const runItem = page.getByTestId("task-run-item").first();
  await runItem.getByTestId("toggle-task-run-output").click();
  await expect(runItem.getByTestId("workflow-handoff")).toBeVisible();
  await expect(runItem.getByTestId("send-finding-to-workflow")).toHaveCount(2);
  await runItem.getByTestId("send-finding-to-workflow").first().click();
  await expect(page.getByTestId("intelligence-success")).toContainText("Finding sent to Workflow");
  await expect(runItem.getByTestId("workflow-handoff-status")).toContainText("Sent to Workflow");
  await expect(runItem.getByTestId("workflow-link")).toHaveAttribute("href", "/workflow");

  // Populated-state screenshots across required widths.
  for (const [name, width, height] of [
    ["desktop-1440", 1440, 1000],
    ["laptop-1024", 1024, 900],
    ["tablet-768", 768, 1024],
    ["mobile-390", 390, 844],
    ["mobile-360", 360, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: path.join(platformEvidenceDir, `owner-intelligence-${name}.png`),
      fullPage: true,
    });
  }
});

test("restricted employee sees read-only governance data with no mutation or handoff actions", async ({
  page,
}) => {
  fs.mkdirSync(platformEvidenceDir, { recursive: true });
  await resetScenario("governance");
  await operatorLogin(page, readTenant);
  await openIntelligenceTab(page, "admin");

  await expect(page.getByTestId("provider-checks-list")).toBeVisible();
  await expect(page.getByTestId("default-models-list")).toBeVisible();
  await expect(page.getByTestId("usage-budgets-list")).toBeVisible();
  await expect(page.getByTestId("analysis-schedules-list")).toBeVisible();

  await expect(page.getByTestId("open-provider-check")).toHaveCount(0);
  await expect(page.getByTestId("open-default-model")).toHaveCount(0);
  await expect(page.getByTestId("open-usage-budget")).toHaveCount(0);
  await expect(page.getByTestId("edit-usage-budget")).toHaveCount(0);
  await expect(page.getByTestId("open-analysis-schedule")).toHaveCount(0);
  await expect(page.getByTestId("toggle-analysis-schedule")).toHaveCount(0);
  await expect(page.getByTestId("run-analysis-schedule")).toHaveCount(0);
  await expect(page.getByTestId("form-provider-check")).toHaveCount(0);
  await expect(page.getByTestId("form-default-model")).toHaveCount(0);
  await expect(page.getByTestId("form-usage-budget")).toHaveCount(0);
  await expect(page.getByTestId("form-analysis-schedule")).toHaveCount(0);

  await expect(page.getByTestId("intelligence-card-provider-checks")).toContainText("View only");
  await expect(page.getByTestId("intelligence-card-default-models")).toContainText("View only");
  await expect(page.getByTestId("intelligence-card-usage-budgets")).toContainText("View only");
  await expect(page.getByTestId("intelligence-card-analysis-schedules")).toContainText("View only");

  await openIntelligenceTab(page, "ai-tasks");
  const runItem = page.getByTestId("task-run-item").first();
  await runItem.getByTestId("toggle-task-run-output").click();
  await expect(runItem.getByTestId("workflow-handoff")).toBeVisible();
  await expect(runItem.getByTestId("send-finding-to-workflow")).toHaveCount(0);
  await expect(runItem.getByTestId("workflow-handoff")).toContainText(
    "you do not hold permission to send findings to Workflow",
  );

  for (const [name, width, height] of [
    ["desktop-1440", 1440, 1000],
    ["laptop-1024", 1024, 900],
    ["tablet-768", 768, 1024],
    ["mobile-390", 390, 844],
    ["mobile-360", 360, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: path.join(platformEvidenceDir, `restricted-employee-intelligence-${name}.png`),
      fullPage: true,
    });
  }
});

test("module pages link into the shared intelligence platform only with matching module access", async ({
  page,
}) => {
  await resetScenario("governance");
  await operatorLogin(page, fullTenant);

  const modules = [
    ["/inventory", "inventory", "inventory"],
    ["/procurement", "procurement", "procurement"],
    ["/reporting", "operations", "operations"],
    ["/finance", "finance", "finance"],
    ["/orders", "commerce", "product_performance"],
    ["/storefront", "commerce", "product_performance"],
  ] as const;
  for (const [pathName, moduleKey, taskKey] of modules) {
    await page.goto(pathName);
    const panel = page.getByTestId(`module-intelligence-${moduleKey}`);
    await expect(panel).toBeVisible();
    const href = await page
      .getByTestId(`module-intelligence-link-${moduleKey}`)
      .getAttribute("href");
    expect(href).toContain(`/intelligence?task=${taskKey}`);
    expect(href).toContain("tab=ai-tasks");
    expect(href).toContain("scopeType=business");
    expect(href).not.toContain("undefined");
  }

  await page.goto("/finance");
  await page.getByTestId("module-intelligence-link-finance").click();
  await expect(page).toHaveURL(/\/intelligence\?task=finance/);
  const runForm = page.getByTestId("form-task-run");
  await expect(runForm).toBeVisible();
  await expect(runForm.getByLabel("Analysis task")).toHaveValue("finance");
  // Default model is preselected from the scope default.
  await expect(runForm.getByTestId("task-run-model-picker-selected")).toContainText("Qwen 3.6");

  // Restricted employee has ai.read + finance.read only: finance entry shows read-only,
  // inventory and commerce entries stay hidden.
  await operatorLogin(page, readTenant);
  await page.goto("/finance");
  await expect(page.getByTestId("module-intelligence-finance")).toBeVisible();
  await expect(page.getByTestId("module-intelligence-link-finance")).toContainText(
    "View intelligence",
  );
  await page.goto("/inventory");
  await expect(page.getByTestId("module-intelligence-inventory")).toHaveCount(0);
  await page.goto("/orders");
  await expect(page.getByTestId("module-intelligence-commerce")).toHaveCount(0);
});
