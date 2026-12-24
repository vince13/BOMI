import {
  ANALYSIS_KIND_OPTIONS,
  analysisKindLabel,
  buildModelOptions,
  buildPromptOptions,
  buildSourceAreaOptions,
  citedSourceLabel,
  defaultScope,
  friendlyRequestError,
  modelLabelMap,
  proposalKindLabel,
  resolveModelLabel,
  scopeLabel,
  sourceTypesForArea,
  validateAnalysisForm,
  validateModelForm,
  validatePromptForm,
  type AnalysisSourceTypeOption,
} from "./intelligence";

const BUSINESS = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab";
const BRANCH = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac";

const nodes = [
  { id: BUSINESS, name: "D Sams Kitchen", scopeType: "business" as const },
  { id: BRANCH, name: "Main Branch", scopeType: "branch" as const },
];

describe("intelligence helpers", () => {
  it("defaults to the first available organisational node", () => {
    expect(defaultScope(nodes)).toEqual({ scopeType: "business", scopeId: BUSINESS });
    expect(defaultScope([])).toEqual({ scopeType: "", scopeId: "" });
  });

  it("presents scopes and kinds in plain language", () => {
    expect(scopeLabel(nodes, "business", BUSINESS)).toBe("D Sams Kitchen (Business)");
    expect(scopeLabel(nodes, "branch", "missing")).toBe("Branch · place not visible");
    expect(analysisKindLabel("risk")).toBe("Risk");
    expect(analysisKindLabel("custom_kind")).toBe("Custom Kind");
    expect(citedSourceLabel("finance", "finance_invoice")).toBe("Finance · Invoice");
    expect(proposalKindLabel("industry_requirement")).toBe("Industry requirement");
    expect(proposalKindLabel("workflow")).toBe("Workflow");
    expect(ANALYSIS_KIND_OPTIONS.map((option) => option.value)).toEqual([
      "explanation",
      "anomaly",
      "risk",
      "forecast",
      "recommendation",
    ]);
  });

  it("filters model labels by the exact selected scope only", () => {
    const models = [
      {
        id: "m1",
        provider_label: "OpenAI",
        version_label: "gpt-4.1-mini",
        scope_type: "business",
        scope_id: BUSINESS,
        created_at: "2026-12-01T10:00:00Z",
      },
      {
        id: "m2",
        provider_label: "Internal",
        version_label: "v2",
        scope_type: "branch",
        scope_id: BRANCH,
        created_at: "2026-12-02T10:00:00Z",
      },
    ];
    expect(buildModelOptions(models, "business", BUSINESS).map((option) => option.id)).toEqual([
      "m1",
    ]);
    expect(buildModelOptions(models, "branch", BRANCH).map((option) => option.id)).toEqual(["m2"]);
    expect(buildModelOptions(models, "business", BRANCH)).toEqual([]);
    expect(resolveModelLabel(modelLabelMap(models), "m1")).toBe("OpenAI — gpt-4.1-mini");
    expect(resolveModelLabel(modelLabelMap(models), "absent")).toBe("Model not visible");
  });

  it("filters prompt versions by exact scope and chosen model", () => {
    const prompts = [
      {
        id: "p1",
        model_version_id: "m1",
        prompt_text: "Explain the finance variance with clear assumptions.",
        scope_type: "business",
        scope_id: BUSINESS,
        created_at: "2026-12-01T10:00:00Z",
      },
      {
        id: "p2",
        model_version_id: "m2",
        prompt_text: "Other model prompt",
        scope_type: "business",
        scope_id: BUSINESS,
        created_at: "2026-12-01T10:00:00Z",
      },
      {
        id: "p3",
        model_version_id: "m1",
        prompt_text: "Branch prompt",
        scope_type: "branch",
        scope_id: BRANCH,
        created_at: "2026-12-01T10:00:00Z",
      },
    ];
    const options = buildPromptOptions(prompts, "business", BUSINESS, "m1");
    expect(options).toHaveLength(1);
    expect(options[0]).toMatchObject({
      id: "p1",
      label: "Explain the finance variance with clear assumptions.",
    });
    expect(buildPromptOptions(prompts, "business", BUSINESS, "")).toEqual([]);
  });

  it("groups source types by module for the picker", () => {
    const types: AnalysisSourceTypeOption[] = [
      {
        id: "finance:finance_invoice",
        sourceModule: "finance",
        sourceKind: "finance_invoice",
        moduleLabel: "Finance",
        typeLabel: "Invoice",
        recordLabel: "invoice",
        help: "A finance invoice.",
      },
      {
        id: "finance:finance_payment",
        sourceModule: "finance",
        sourceKind: "finance_payment",
        moduleLabel: "Finance",
        typeLabel: "Payment",
        recordLabel: "payment",
        help: "A finance payment.",
      },
      {
        id: "audit:audit_event",
        sourceModule: "audit",
        sourceKind: "audit_event",
        moduleLabel: "Audit history",
        typeLabel: "Audit event",
        recordLabel: "audit event",
        help: "An audit event.",
      },
    ];
    expect(buildSourceAreaOptions(types)).toEqual([
      { id: "finance", label: "Finance" },
      { id: "audit", label: "Audit history" },
    ]);
    expect(sourceTypesForArea(types, "finance").map((entry) => entry.typeLabel)).toEqual([
      "Invoice",
      "Payment",
    ]);
  });

  it("validates model and prompt fields with business-friendly messages", () => {
    expect(
      validateModelForm({ scopeType: "", scopeId: "", providerLabel: "", versionLabel: "" }),
    ).toEqual({
      scope: "Choose where this model label belongs.",
      providerLabel: "Enter the provider label, for example OpenAI or Internal template.",
      versionLabel: "Enter a version label, for example gpt-4.1-mini or internal-v2.",
    });
    expect(
      validatePromptForm({
        scopeType: "business",
        scopeId: BUSINESS,
        modelVersionId: "",
        promptText: "",
      }),
    ).toEqual({
      modelVersionId: "Choose the model label this prompt is written for.",
      promptText: "Write the prompt text you want to save.",
    });
  });

  it("requires every analysis field and rejects only empty values", () => {
    const empty = validateAnalysisForm({
      scopeType: "",
      scopeId: "",
      analysisKind: "unknown",
      modelVersionId: "",
      promptVersionId: "",
      sourceModule: "",
      sourceKind: "",
      sourceId: "",
      assumptions: "",
      uncertainty: "",
      interpretation: "",
    });
    expect(Object.keys(empty).sort()).toEqual(
      [
        "analysisKind",
        "assumptions",
        "interpretation",
        "modelVersionId",
        "promptVersionId",
        "scope",
        "sourceId",
        "sourceKind",
        "sourceModule",
        "uncertainty",
      ].sort(),
    );
    expect(
      validateAnalysisForm({
        scopeType: "business",
        scopeId: BUSINESS,
        analysisKind: "risk",
        modelVersionId: "m1",
        promptVersionId: "p1",
        sourceModule: "finance",
        sourceKind: "finance_invoice",
        sourceId: "source-1",
        assumptions: "Assumption",
        uncertainty: "Uncertainty",
        interpretation: "Interpretation",
      }),
    ).toEqual({});
  });

  it("turns API failures into actionable messages", () => {
    expect(friendlyRequestError(403, { code: "permission_denied" })).toContain(
      "do not have permission",
    );
    expect(friendlyRequestError(401, { code: "unauthenticated" })).toContain("session has ended");
    expect(friendlyRequestError(503, { code: "service_unavailable" })).toContain(
      "entries are still here",
    );
    expect(friendlyRequestError(400, { code: "ai_model_scope_mismatch" })).toContain(
      "not registered at the selected level",
    );
    expect(friendlyRequestError(500, null)).toContain("entries are still here");
  });
});
