import {
  activeConnectionOptions,
  activeModelOptions,
  allowlistedModelsWithoutExecutable,
  governanceExecutableModelOptions,
  buildExecutableModelPayload,
  buildProviderConnectionPayload,
  buildTaskRunPayload,
  connectionAllowlist,
  normalizeModelAllowlistEntries,
  formatCostRate,
  formatTokenCount,
  formatUsd,
  friendlyInfrastructureError,
  modelSummaryLine,
  optionLabelForModel,
  appendToCommaList,
  parseCommaList,
  provenanceExplanation,
  provenanceLabel,
  reviewDecisionLabel,
  taskCatalogueOptionsForScope,
  taskKeyLabel,
  taskRunStatusLabel,
  validateExecutableModelForm,
  validateProviderConnectionForm,
  validateTaskReviewForm,
  validateTaskRunForm,
  type ExecutableModelFormValues,
  type ProviderConnectionFormValues,
  type TaskRunFormValues,
} from "./ai-infrastructure";

const BUSINESS = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const BRANCH = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac";

const connection = {
  id: "c1",
  name: "Team OpenRouter",
  providerKey: "openrouter",
  ownership: "business_owned",
  endpointUrl: "https://openrouter.ai/api/v1",
  modelAllowlist: ["openai/gpt-4.1-mini", "openai/gpt-4.1"],
  status: "active",
  scopeType: "business",
  scopeId: BUSINESS,
};

const model = {
  id: "m1",
  connectionId: "c1",
  connectionName: "Team OpenRouter",
  providerKey: "openrouter",
  ownership: "business_owned",
  modelKey: "openai/gpt-4.1-mini",
  displayName: "GPT-4.1 mini",
  capabilities: ["structured_output", "analysis", "citations"],
  contextWindowTokens: 128000,
  maxOutputTokens: 2400,
  inputCostPerMillionUsd: 0.4,
  outputCostPerMillionUsd: 1.6,
  status: "active",
  scopeType: "business",
  scopeId: BUSINESS,
};

describe("AI infrastructure workspace helpers", () => {
  it("labels provenance distinctly and never presents AI output as verified fact", () => {
    expect(provenanceLabel("ai_generated")).toBe("AI-generated — not human-reviewed");
    expect(provenanceLabel("human_reviewed_ai")).toBe("Human-reviewed AI");
    expect(provenanceLabel("human_entered")).toBe("Human-entered");
    expect(provenanceExplanation("human_reviewed_ai")).toContain("remains AI-generated advice");
    expect(provenanceExplanation("ai_generated")).toContain("not verified fact");
    expect(reviewDecisionLabel("accepted_with_changes")).toBe("Accepted with changes noted");
    expect(taskRunStatusLabel("cancel_requested")).toBe("cancel_requested");
    expect(taskRunStatusLabel("queued")).toBe("Queued");
  });

  it("formats cost and token figures without inventing a reported value", () => {
    expect(formatUsd(null)).toBe("Not reported");
    expect(formatUsd(0)).toBe("$0");
    expect(formatUsd(0.000123)).toBe("$0.000123");
    expect(formatUsd(1.5)).toBe("$1.5");
    expect(formatTokenCount(1234)).toBe("1,234");
    expect(formatTokenCount(undefined)).toBe("Not reported");
    expect(formatCostRate(0.4)).toBe("$0.4 / 1M tokens");
  });

  it("deduplicates comma or newline model and host lists", () => {
    expect(parseCommaList("a, b\nA ,, c")).toEqual(["a", "b", "c"]);
    expect(
      normalizeModelAllowlistEntries([
        "anthropic/claude-sonnet-5.6:batch",
        "qwen/qwen3-235b-a22b, openai/gpt-4.1-mini",
      ]),
    ).toEqual([
      "anthropic/claude-sonnet-5.6:batch",
      "qwen/qwen3-235b-a22b",
      "openai/gpt-4.1-mini",
    ]);
    expect(
      connectionAllowlist(
        [
          {
            ...connection,
            modelAllowlist: [
              "anthropic/claude-sonnet-5.6:batch, qwen/qwen3-235b-a22b",
            ],
          },
        ],
        "c1",
      ),
    ).toEqual(["anthropic/claude-sonnet-5.6:batch", "qwen/qwen3-235b-a22b"]);
  });

  it("appends allowlist keys without duplicates", () => {
    expect(appendToCommaList("openai/gpt-4.1-mini", "openai/gpt-4.1")).toBe(
      "openai/gpt-4.1-mini, openai/gpt-4.1",
    );
    expect(appendToCommaList("openai/gpt-4.1-mini", "OPENAI/gpt-4.1-mini")).toBe(
      "openai/gpt-4.1-mini",
    );
  });

  it("offers only active exact-scope compatible connections and models", () => {
    const options = activeConnectionOptions([connection], "business", BUSINESS);
    expect(options.map((option) => option.id)).toEqual(["c1"]);
    expect(options[0]?.label).toContain("Team OpenRouter");
    expect(activeConnectionOptions([connection], "branch", BRANCH)).toEqual([]);
    expect(
      activeConnectionOptions([{ ...connection, status: "revoked" }], "business", BUSINESS),
    ).toEqual([]);
    expect(connectionAllowlist([connection], "c1")).toEqual([
      "openai/gpt-4.1-mini",
      "openai/gpt-4.1",
    ]);
    expect(connectionAllowlist([connection], "absent")).toEqual([]);

    const modelOptions = activeModelOptions([model], "business", BUSINESS);
    expect(modelOptions.map((option) => option.id)).toEqual(["m1"]);
    const governanceOptions = governanceExecutableModelOptions([model], "business", BUSINESS);
    expect(governanceOptions.map((option) => option.id)).toEqual(["m1"]);
    expect(
      allowlistedModelsWithoutExecutable(
        [{ ...connection, modelAllowlist: ["openai/gpt-4.1-mini"] }],
        [model],
        "business",
        BUSINESS,
      ),
    ).toEqual([]);
    expect(
      allowlistedModelsWithoutExecutable(
        [{ ...connection, modelAllowlist: ["openai/gpt-4.1-mini", "other/new"] }],
        [model],
        "business",
        BUSINESS,
      ),
    ).toEqual(["other/new"]);
    expect(modelOptions[0]?.detail).toContain("Input $0.4 / output $1.6 per million tokens");
    expect(
      activeModelOptions(
        [{ ...model, capabilities: ["analysis", "citations"] }],
        "business",
        BUSINESS,
      ),
    ).toEqual([]);
    expect(activeModelOptions([model], "branch", BRANCH)).toEqual([]);
    expect(optionLabelForModel(model)).toBe(
      "GPT-4.1 mini (openai/gpt-4.1-mini) · Team OpenRouter · OpenRouter",
    );
    expect(modelSummaryLine(model)).toContain("context 128,000");
  });

  it("validates provider connection fields, HTTPS endpoint and explicit host allowlist", () => {
    const valid: ProviderConnectionFormValues = {
      scopeType: "business",
      scopeId: BUSINESS,
      name: "Private gateway",
      providerKey: "openai_compatible",
      ownership: "business_owned",
      endpointUrl: "https://ai.example.com/v1",
      apiKey: "sk-example-secret-123",
      modelAllowlistText: "internal/model-a",
      allowedHostsText: "ai.example.com",
      allowPrivateNetwork: false,
      timeoutMsText: "15000",
      maxResponseBytesText: "",
    };
    expect(validateProviderConnectionForm(valid)).toEqual({});
    expect(
      validateProviderConnectionForm({ ...valid, endpointUrl: "http://ai.example.com/v1" })
        .endpointUrl,
    ).toContain("HTTPS");
    expect(
      validateProviderConnectionForm({ ...valid, endpointUrl: "https://u:p@ai.example.com/v1" })
        .endpointUrl,
    ).toContain("HTTPS");
    expect(
      validateProviderConnectionForm({ ...valid, allowedHostsText: "" }).allowedHosts,
    ).toContain("explicit host allowlist");
    expect(
      validateProviderConnectionForm({ ...valid, allowedHostsText: "other.example.com" })
        .allowedHosts,
    ).toContain("Include the endpoint host");
    expect(
      validateProviderConnectionForm({
        ...valid,
        providerKey: "openrouter",
        endpointUrl: "https://openrouter.ai/api/v1",
        allowPrivateNetwork: true,
        allowedHostsText: "",
      }).allowedHosts,
    ).toContain("only for a private / proprietary endpoint");
    expect(validateProviderConnectionForm({ ...valid, apiKey: "short" }).apiKey).toBeTruthy();
    expect(
      validateProviderConnectionForm({ ...valid, modelAllowlistText: "bad model key" })
        .modelAllowlist,
    ).toBeTruthy();
    expect(validateProviderConnectionForm({ ...valid, timeoutMsText: "50" }).advanced).toBeTruthy();
    expect(
      validateProviderConnectionForm({ ...valid, ownership: "platform_managed" }).ownership,
    ).toContain("Platform-managed");
    expect(
      validateProviderConnectionForm({
        ...valid,
        providerKey: "openrouter",
        endpointUrl: "https://openrouter.ai.evil.example/api/v1",
        allowedHostsText: "",
      }).endpointUrl,
    ).toContain("must match");
    expect(
      validateProviderConnectionForm({
        ...valid,
        providerKey: "openai_compatible",
        endpointUrl: "https://localhost/v1",
        allowedHostsText: "localhost",
      }).endpointUrl,
    ).toContain("not permitted");
    expect(
      validateProviderConnectionForm({
        ...valid,
        providerKey: "openrouter",
        endpointUrl: "https://openrouter.ai/api/v1",
        allowedHostsText: "openrouter.ai, other.example.com",
      }).allowedHosts,
    ).toContain("must match");

    const payload = buildProviderConnectionPayload(valid);
    expect(payload).toMatchObject({
      name: "Private gateway",
      apiKey: "sk-example-secret-123",
      modelAllowlist: ["internal/model-a"],
      network: { allowedHosts: ["ai.example.com"], timeoutMs: 15000 },
    });
    expect(payload).not.toHaveProperty("network.allowPrivateNetwork");
  });

  it("validates executable model limits and builds safe payload metadata", () => {
    const valid: ExecutableModelFormValues = {
      scopeType: "business",
      scopeId: BUSINESS,
      connectionId: "c1",
      modelKey: "openai/gpt-4.1-mini",
      displayName: "GPT-4.1 mini",
      capabilities: ["structured_output", "analysis", "citations"],
      contextWindowTokensText: "128000",
      maxOutputTokensText: "2400",
      inputCostPerMillionUsdText: "0.4",
      outputCostPerMillionUsdText: "1.6",
    };
    expect(validateExecutableModelForm(valid)).toEqual({});
    expect(
      validateExecutableModelForm({
        ...valid,
        contextWindowTokensText: "100000",
        maxOutputTokensText: "120000",
      }).maxOutputTokens,
    ).toContain("cannot exceed the context window");
    expect(validateExecutableModelForm({ ...valid, capabilities: [] }).capabilities).toContain(
      "at least one capability",
    );
    expect(
      validateExecutableModelForm({ ...valid, inputCostPerMillionUsdText: "-1" })
        .inputCostPerMillionUsd,
    ).toBeTruthy();
    expect(validateExecutableModelForm({ ...valid, connectionId: "" }).connectionId).toBeTruthy();
    expect(buildExecutableModelPayload(valid)).toEqual({
      connectionId: "c1",
      modelKey: "openai/gpt-4.1-mini",
      displayName: "GPT-4.1 mini",
      capabilities: ["structured_output", "analysis", "citations"],
      contextWindowTokens: 128000,
      maxOutputTokens: 2400,
      inputCostPerMillionUsd: 0.4,
      outputCostPerMillionUsd: 1.6,
    });
  });

  it("validates task run bounds, keeps empty focus out of payload and includes a client idempotency key", () => {
    const valid: TaskRunFormValues = {
      scopeType: "business",
      scopeId: BUSINESS,
      modelId: "m1",
      taskKey: "inventory",
      periodDaysText: "30",
      maxRecordsText: "25",
      focus: " dry store stock ",
    };
    expect(validateTaskRunForm(valid)).toEqual({});
    expect(validateTaskRunForm({ ...valid, periodDaysText: "0" }).periodDays).toBeTruthy();
    expect(validateTaskRunForm({ ...valid, maxRecordsText: "51" }).maxRecords).toBeTruthy();
    expect(
      validateTaskRunForm(
        { ...valid, taskKey: "product_performance" },
        { allowedTaskKeys: ["inventory", "operations"] },
      ).taskKey,
    ).toBeTruthy();
    expect(buildTaskRunPayload(valid, "ui-key-12345678")).toEqual({
      taskKey: "inventory",
      modelId: "m1",
      idempotencyKey: "ui-key-12345678",
      parameters: { periodDays: 30, maxRecords: 25, focus: "dry store stock" },
      scopeType: "business",
      scopeId: BUSINESS,
    });
    expect(buildTaskRunPayload({ ...valid, focus: "   " }, "ui-key-12345678").parameters).toEqual({
      periodDays: 30,
      maxRecords: 25,
    });
    expect(taskKeyLabel("product_performance")).toBe("Product performance");
  });

  it("filters the task catalogue by exact-scope module read permissions", () => {
    const catalogue = [
      {
        key: "inventory",
        title: "Inventory position review",
        description: "Inventory",
        supportedScopeTypes: ["business", "branch"],
        requiredPermissions: ["inventory.read"],
      },
      {
        key: "finance",
        title: "Finance control review",
        description: "Finance",
        supportedScopeTypes: ["business"],
        requiredPermissions: ["finance.read"],
      },
      {
        key: "product_performance",
        title: "Product performance review",
        description: "Commerce",
        supportedScopeTypes: ["business"],
        requiredPermissions: ["commerce.catalogue.read", "commerce.order.read"],
      },
      {
        key: "operations",
        title: "Operational exceptions review",
        description: "Operations",
        supportedScopeTypes: ["business"],
        requiredPermissions: [],
      },
    ];
    const permissions = [
      { code: "inventory.read", scope_type: "business", scope_id: BUSINESS },
      { code: "finance.read", scope_type: "business", scope_id: BUSINESS },
      { code: "commerce.catalogue.read", scope_type: "business", scope_id: BUSINESS },
    ];
    expect(
      taskCatalogueOptionsForScope(catalogue, permissions, "business", BUSINESS).map(
        (option) => option.key,
      ),
    ).toEqual(["inventory", "finance"]);
    expect(
      taskCatalogueOptionsForScope(catalogue, permissions, "branch", BRANCH).map(
        (option) => option.key,
      ),
    ).toEqual([]);
    expect(taskCatalogueOptionsForScope(catalogue, permissions, "business", BRANCH)).toEqual([]);
    expect(
      taskCatalogueOptionsForScope(
        [
          ...catalogue,
          {
            key: "commerce",
            title: "Commerce",
            supportedScopeTypes: ["business"],
            requiredPermissions: ["commerce.catalogue.read", "commerce.order.read"],
          },
        ],
        [
          ...permissions,
          { code: "commerce.order.read", scope_type: "business", scope_id: BUSINESS },
        ],
        "business",
        BUSINESS,
      ).map((option) => option.key),
    ).toEqual(["inventory", "finance", "product_performance", "commerce"]);
  });

  it("requires a review decision and non-empty conclusion", () => {
    expect(
      validateTaskReviewForm({ decision: "accepted", conclusion: "Checked sources." }),
    ).toEqual({});
    expect(validateTaskReviewForm({ decision: "unknown", conclusion: "x" }).decision).toBeTruthy();
    expect(
      validateTaskReviewForm({ decision: "rejected", conclusion: "   " }).conclusion,
    ).toBeTruthy();
  });

  it("maps infrastructure errors to plain-language guidance without echoing stored secrets", () => {
    expect(friendlyInfrastructureError(403, { code: "permission_denied" })).toContain(
      "do not have permission",
    );
    expect(
      friendlyInfrastructureError(503, { code: "ai_credential_key_not_configured" }),
    ).toContain("encryption is not configured");
    expect(
      friendlyInfrastructureError(409, { code: "ai_idempotency_conflict", message: "secret-key" }),
    ).not.toContain("secret-key");
    expect(
      friendlyInfrastructureError(400, {
        code: "ai_task_request_invalid",
        message: "The AI task request is not valid.",
      }),
    ).toContain("not accepted");
    expect(friendlyInfrastructureError(409, { code: "ai_usage_budget_reached" })).toContain(
      "usage budget for this level has been reached",
    );
    expect(friendlyInfrastructureError(409, { code: "ai_budget_exists" })).toContain(
      "already has an active AI usage budget",
    );
  });
});
