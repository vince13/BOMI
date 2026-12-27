import {
  AI_PROVIDER_CATALOGUE,
  aiExecutableModelCreateSchema,
  aiProviderConnectionCreateSchema,
  aiTaskOutputSchema,
  aiTaskRunCreateSchema,
  aiTaskRunReviewSchema,
} from "./ai-provider-infrastructure";

const SCOPE = {
  scopeType: "business" as const,
  scopeId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab",
};
const UUID = "11111111-1111-4111-8111-111111111111";

describe("AI provider infrastructure validation", () => {
  it("catalogues only implemented adapters and never lists credential fields", () => {
    expect(AI_PROVIDER_CATALOGUE.map((entry) => entry.key)).toEqual([
      "openrouter",
      "groq",
      "openai_compatible",
    ]);
    for (const entry of AI_PROVIDER_CATALOGUE) {
      expect(entry.implemented).toBe(true);
      expect(JSON.stringify(entry).toLowerCase()).not.toContain("apikey");
    }
  });

  it("accepts an HTTPS provider connection and rejects insecure or embedded-credential URLs", () => {
    const base = {
      name: "Team OpenRouter",
      providerKey: "openrouter",
      ownership: "business_owned",
      apiKey: "sk-or-example-secret-value",
      modelAllowlist: ["openai/gpt-4.1-mini"],
      ...SCOPE,
    };
    expect(
      aiProviderConnectionCreateSchema.parse({
        ...base,
        endpointUrl: "https://openrouter.ai/api/v1",
      }).endpointUrl,
    ).toBe("https://openrouter.ai/api/v1");
    expect(
      aiProviderConnectionCreateSchema.safeParse({
        ...base,
        endpointUrl: "http://openrouter.ai/api/v1",
      }).success,
    ).toBe(false);
    expect(
      aiProviderConnectionCreateSchema.safeParse({
        ...base,
        endpointUrl: "https://user:pass@openrouter.ai/api/v1",
      }).success,
    ).toBe(false);
    expect(
      aiProviderConnectionCreateSchema.safeParse({
        ...base,
        endpointUrl: "https://openrouter.ai/api/v1#fragment",
      }).success,
    ).toBe(false);
  });

  it("requires explicit allowlisted model keys and rejects platform-managed connections", () => {
    const base = {
      name: "Private gateway",
      providerKey: "openai_compatible",
      ownership: "business_owned",
      endpointUrl: "https://ai.internal.example/v1",
      apiKey: "private-key-0001",
      modelAllowlist: ["internal-model"],
      network: { allowedHosts: ["ai.internal.example"] },
      ...SCOPE,
    };
    expect(aiProviderConnectionCreateSchema.safeParse(base).success).toBe(true);
    expect(
      aiProviderConnectionCreateSchema.safeParse({
        ...base,
        modelAllowlist: [],
      }).success,
    ).toBe(false);
    expect(
      aiProviderConnectionCreateSchema.safeParse({
        ...base,
        ownership: "platform_managed",
      }).success,
    ).toBe(false);
  });

  it("enforces provider host, allowlist and private-network parity with the server", () => {
    const base = {
      name: "Provider",
      providerKey: "openrouter",
      ownership: "business_owned",
      endpointUrl: "https://openrouter.ai/api/v1",
      apiKey: "provider-key-0001",
      modelAllowlist: ["openai/gpt-4.1-mini"],
      ...SCOPE,
    };
    expect(aiProviderConnectionCreateSchema.safeParse(base).success).toBe(true);
    expect(
      aiProviderConnectionCreateSchema.safeParse({
        ...base,
        endpointUrl: "https://openrouter.ai.evil.example/api/v1",
      }).success,
    ).toBe(false);
    expect(
      aiProviderConnectionCreateSchema.safeParse({
        ...base,
        providerKey: "groq",
        endpointUrl: "https://api.groq.com/openai/v1",
        network: { allowedHosts: ["openrouter.ai"] },
      }).success,
    ).toBe(false);
    expect(
      aiProviderConnectionCreateSchema.safeParse({
        ...base,
        providerKey: "groq",
        endpointUrl: "https://api.groq.com/openai/v1",
        network: { allowPrivateNetwork: true },
      }).success,
    ).toBe(false);

    const privateBase = {
      ...base,
      name: "Private gateway",
      providerKey: "openai_compatible",
      endpointUrl: "https://ai.internal.example/v1",
      modelAllowlist: ["internal-model"],
    };
    expect(aiProviderConnectionCreateSchema.safeParse(privateBase).success).toBe(false);
    expect(
      aiProviderConnectionCreateSchema.safeParse({
        ...privateBase,
        network: { allowedHosts: ["other.internal.example"] },
      }).success,
    ).toBe(false);
    for (const blocked of [
      "https://localhost/v1",
      "https://metadata.google.internal/v1",
      "https://service.local/v1",
      "https://10.0.0.5/v1",
      "https://127.0.0.1/v1",
      "https://192.168.1.10/v1",
    ]) {
      expect(
        aiProviderConnectionCreateSchema.safeParse({
          ...privateBase,
          endpointUrl: blocked,
          network: {
            allowedHosts: [new URL(blocked).hostname.toLowerCase()],
            allowPrivateNetwork: true,
          },
        }).success,
      ).toBe(false);
    }
    expect(
      aiProviderConnectionCreateSchema.safeParse({
        ...privateBase,
        endpointUrl: "https://ai.internal.example/v1",
        network: { timeoutMs: 500 },
      }).success,
    ).toBe(false);
    expect(
      aiProviderConnectionCreateSchema.safeParse({
        ...privateBase,
        endpointUrl: "https://ai.internal.example/v1",
        network: { maxResponseBytes: 2_000_001 },
      }).success,
    ).toBe(false);
  });

  it("normalises an explicit allowed hostlist and rejects unknown settings", () => {
    const parsed = aiProviderConnectionCreateSchema.parse({
      name: "Private gateway",
      providerKey: "openai_compatible",
      ownership: "business_owned",
      endpointUrl: "https://ai.internal.example/v1",
      apiKey: "private-key-0001",
      modelAllowlist: ["internal-model"],
      network: {
        allowedHosts: ["AI.INTERNAL.EXAMPLE"],
        allowPrivateNetwork: true,
      },
      ...SCOPE,
    });
    expect(parsed.network?.allowedHosts).toEqual(["ai.internal.example"]);

    expect(
      aiProviderConnectionCreateSchema.safeParse({
        name: "Bad gateway",
        providerKey: "openai_compatible",
        ownership: "business_owned",
        endpointUrl: "https://ai.internal.example/v1",
        apiKey: "private-key-0001",
        modelAllowlist: ["internal-model"],
        network: { unknown: true },
        ...SCOPE,
      }).success,
    ).toBe(false);
  });

  it("validates executable model pricing and capabilities", () => {
    const model = aiExecutableModelCreateSchema.parse({
      connectionId: UUID,
      modelKey: "openai/gpt-4.1-mini",
      displayName: "GPT-4.1 mini via OpenRouter",
      capabilities: ["structured_output", "analysis", "citations"],
      contextWindowTokens: 128_000,
      maxOutputTokens: 4_096,
      inputCostPerMillionUsd: 0.4,
      outputCostPerMillionUsd: 1.6,
    });
    expect(model.modelKey).toBe("openai/gpt-4.1-mini");
    expect(
      aiExecutableModelCreateSchema.safeParse({
        ...model,
        outputCostPerMillionUsd: -1,
      }).success,
    ).toBe(false);
    expect(
      aiExecutableModelCreateSchema.safeParse({
        ...model,
        capabilities: [],
      }).success,
    ).toBe(false);
    expect(
      aiExecutableModelCreateSchema.safeParse({
        ...model,
        contextWindowTokens: 1_024,
        maxOutputTokens: 2_048,
      }).success,
    ).toBe(false);
  });

  it("defaults task run parameters and enforces a scoped idempotency key", () => {
    const run = aiTaskRunCreateSchema.parse({
      taskKey: "inventory",
      modelId: UUID,
      idempotencyKey: "inventory-2026-12-26-01",
      ...SCOPE,
    });
    expect(run.parameters).toEqual({ periodDays: 30, maxRecords: 25 });
    expect(
      aiTaskRunCreateSchema.safeParse({
        taskKey: "inventory",
        modelId: UUID,
        idempotencyKey: "short",
        ...SCOPE,
      }).success,
    ).toBe(false);
    expect(
      aiTaskRunCreateSchema.safeParse({
        taskKey: "inventory",
        modelId: UUID,
        idempotencyKey: "valid-key-0001",
        scopeType: "tenant",
        scopeId: UUID,
      }).success,
    ).toBe(false);
  });

  it("requires cited observations, explicit uncertainty and approvals on recommendations", () => {
    const output = {
      summary: "Stock is concentrated in the main store.",
      observations: [{ text: "Item A has 12 units on hand.", citationIds: [UUID] }],
      inferences: [],
      recommendations: [
        {
          text: "Review reorder quantity for item A.",
          citationIds: [UUID],
          requiresHumanApproval: true,
        },
      ],
      assumptions: ["Movements are complete for the period."],
      uncertainty: "No supplier lead times were supplied.",
      limitations: ["Only records at the selected node were included."],
    };
    expect(aiTaskOutputSchema.parse(output).summary).toContain("Stock");
    expect(
      aiTaskOutputSchema.safeParse({
        ...output,
        observations: [{ text: "Unsupported statement.", citationIds: [] }],
      }).success,
    ).toBe(false);
    expect(
      aiTaskOutputSchema.safeParse({
        ...output,
        recommendations: [
          { text: "Do this automatically.", citationIds: [UUID], requiresHumanApproval: false },
        ],
      }).success,
    ).toBe(false);
    expect(aiTaskOutputSchema.safeParse({ ...output, uncertainty: "" }).success).toBe(false);
    const fiftyCitationIds = Array.from(
      { length: 50 },
      (_, index) => `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    );
    expect(
      aiTaskOutputSchema.safeParse({
        ...output,
        observations: [{ text: "All supplied records are cited.", citationIds: fiftyCitationIds }],
      }).success,
    ).toBe(true);
    expect(
      aiTaskOutputSchema.safeParse({
        ...output,
        observations: [
          {
            text: "Too many citations for one statement.",
            citationIds: [...fiftyCitationIds, UUID],
          },
        ],
      }).success,
    ).toBe(false);
    expect(
      aiTaskOutputSchema.safeParse({
        ...output,
        observations: [{ text: "Extra property", citationIds: [UUID], confidence: "high" }],
      }).success,
    ).toBe(false);
  });

  it("validates a reviewer conclusion and decision", () => {
    const review = aiTaskRunReviewSchema.parse({
      decision: "accepted_with_changes",
      conclusion: "Reviewed against stock counts; recommendation limited to manual review.",
    });
    expect(review.decision).toBe("accepted_with_changes");
    expect(
      aiTaskRunReviewSchema.safeParse({ decision: "auto_applied", conclusion: "Done" }).success,
    ).toBe(false);
  });
});
