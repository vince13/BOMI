import { z } from "zod";

/**
 * Provider-independent AI infrastructure contracts.
 *
 * Existing ai_model_versions rows are labels and are never used as executable
 * connections. These schemas describe executable provider connections,
 * encrypted credential input, executable model routing, reusable analysis
 * tasks, AI-generated task output and human review.
 */

const uuid = z.string().uuid();
const nodeType = z.enum(["legal_entity", "business", "brand", "branch", "location"]);
const scope = { scopeType: nodeType, scopeId: uuid };

export const AI_PROVIDER_KEYS = ["openrouter", "groq", "openai_compatible"] as const;
export type AiProviderKey = (typeof AI_PROVIDER_KEYS)[number];
export const aiProviderKeySchema = z.enum(AI_PROVIDER_KEYS);

/** Public provider catalog pages operators can browse when choosing exact model keys. */
export const AI_PROVIDER_MODEL_CATALOG_URLS: Record<AiProviderKey, string | null> = {
  openrouter: "https://openrouter.ai/models",
  groq: "https://console.groq.com/docs/models",
  openai_compatible: null,
};

/** Curated starters for BOMI structured analysis tasks (exact provider ids). */
export const AI_RECOMMENDED_MODEL_SUGGESTIONS: Record<
  AiProviderKey,
  readonly { id: string; label: string; detail?: string }[]
> = {
  openrouter: [
    {
      id: "openai/gpt-4.1-mini",
      label: "GPT-4.1 mini",
      detail: "Strong default for structured JSON reviews at moderate cost.",
    },
    {
      id: "openai/gpt-4.1",
      label: "GPT-4.1",
      detail: "Higher quality when findings need more nuance.",
    },
    {
      id: "google/gemini-2.5-flash-preview-05-20",
      label: "Gemini 2.5 Flash",
      detail: "Fast option with a large context window.",
    },
    {
      id: "anthropic/claude-sonnet-4",
      label: "Claude Sonnet 4",
      detail: "Reliable structured reasoning for operational reviews.",
    },
    {
      id: "qwen/qwen3-235b-a22b",
      label: "Qwen3 235B",
      detail: "Open-weight style routing when cost sensitivity matters.",
    },
  ],
  groq: [
    {
      id: "llama-3.3-70b-versatile",
      label: "Llama 3.3 70B",
      detail: "General-purpose Groq model for structured output tasks.",
    },
    {
      id: "llama-3.1-8b-instant",
      label: "Llama 3.1 8B Instant",
      detail: "Low-latency option for lighter reviews.",
    },
    {
      id: "meta-llama/llama-guard-3-8b",
      label: "Llama Guard 3 8B",
      detail: "Use only when your workflow explicitly needs this guard model.",
    },
  ],
  openai_compatible: [],
};

/**
 * Only business-owned credentials can be created through the application. The
 * database still refuses platform-managed connections until a separate
 * operator boundary is provisioned; the schema rejects them up front too.
 */
export const AI_PROVIDER_OWNERSHIPS = ["business_owned"] as const;
export const aiProviderOwnershipSchema = z.enum(AI_PROVIDER_OWNERSHIPS);

export const AI_TASK_KEYS = [
  "inventory",
  "product_performance",
  "procurement",
  "operations",
  "finance",
] as const;
export type AiTaskKey = (typeof AI_TASK_KEYS)[number];
export const aiTaskKeySchema = z.enum(AI_TASK_KEYS);

export const AI_TASK_RUN_STATUSES = [
  "queued",
  "running",
  "succeeded",
  "failed",
  "cancelled",
] as const;
export type AiTaskRunStatus = (typeof AI_TASK_RUN_STATUSES)[number];
export const aiTaskRunStatusSchema = z.enum(AI_TASK_RUN_STATUSES);

export const AI_TASK_REVIEW_DECISIONS = ["accepted", "accepted_with_changes", "rejected"] as const;
export type AiTaskReviewDecision = (typeof AI_TASK_REVIEW_DECISIONS)[number];
export const aiTaskReviewDecisionSchema = z.enum(AI_TASK_REVIEW_DECISIONS);

export const AI_PROVENANCE_KINDS = ["human_entered", "ai_generated", "human_reviewed_ai"] as const;
export type AiProvenanceKind = (typeof AI_PROVENANCE_KINDS)[number];

export const AI_MODEL_CAPABILITIES = [
  "structured_output",
  "analysis",
  "citations",
  "long_context",
] as const;
export type AiModelCapability = (typeof AI_MODEL_CAPABILITIES)[number];

export interface AiProviderCatalogueEntry {
  key: AiProviderKey;
  label: string;
  description: string;
  defaultEndpoint: string | null;
  defaultHost: string | null;
  supportsPrivateEndpoint: boolean;
  implemented: true;
}

/** Only implemented adapters appear here. Do not add marketing-only providers. */
export const AI_PROVIDER_CATALOGUE: readonly AiProviderCatalogueEntry[] = [
  {
    key: "openrouter",
    label: "OpenRouter",
    description: "OpenAI-compatible chat completions routed through OpenRouter.",
    defaultEndpoint: "https://openrouter.ai/api/v1",
    defaultHost: "openrouter.ai",
    supportsPrivateEndpoint: false,
    implemented: true,
  },
  {
    key: "groq",
    label: "Groq",
    description: "Groq chat completions with JSON object output.",
    defaultEndpoint: "https://api.groq.com/openai/v1",
    defaultHost: "api.groq.com",
    supportsPrivateEndpoint: false,
    implemented: true,
  },
  {
    key: "openai_compatible",
    label: "Private / proprietary endpoint",
    description:
      "Business-owned OpenAI-compatible HTTPS endpoint. Requires an explicit host allowlist.",
    defaultEndpoint: null,
    defaultHost: null,
    supportsPrivateEndpoint: true,
    implemented: true,
  },
];

export function findAiProviderCatalogueEntry(key: string): AiProviderCatalogueEntry | undefined {
  return AI_PROVIDER_CATALOGUE.find((entry) => entry.key === key);
}

const hostname = z
  .string()
  .trim()
  .min(1)
  .max(253)
  .transform((value) => value.toLowerCase())
  .refine(
    (value) =>
      /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/.test(
        value,
      ) && !value.endsWith("."),
    "host_invalid",
  );

const HOST_PATTERN =
  /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;
const ALWAYS_BLOCKED_ENDPOINT_HOSTS = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata",
  "metadata.google.internal",
  "instance-data",
  "ip6-localhost",
  "ip6-loopback",
]);
const BLOCKED_IPV4_HOST_PATTERN =
  /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/;

function endpointHost(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.hash || /\s/.test(value)) {
      return null;
    }
    const host = url.hostname.toLowerCase();
    if (!host || host.endsWith(".") || !HOST_PATTERN.test(host)) return null;
    return host;
  } catch {
    return null;
  }
}

export function isBlockedAiEndpointHost(host: string): boolean {
  const normalised = host.trim().toLowerCase().replace(/\.$/, "");
  if (!normalised) return true;
  if (ALWAYS_BLOCKED_ENDPOINT_HOSTS.has(normalised)) return true;
  if (
    normalised.endsWith(".localhost") ||
    normalised.endsWith(".local") ||
    normalised.endsWith(".localdomain") ||
    normalised.endsWith(".home.arpa")
  ) {
    return true;
  }
  if (BLOCKED_IPV4_HOST_PATTERN.test(normalised)) return true;
  return false;
}

const httpsEndpoint = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine((value) => endpointHost(value) !== null, "endpoint_must_be_https");

const apiKey = z.string().trim().min(8).max(2048);
const modelKey = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/, "model_key_invalid");
const positiveMoney = z.number().finite().min(0).max(10_000);

/** Split comma/newline blobs in stored allowlist arrays into distinct provider model ids. */
export function normalizeModelAllowlistEntries(entries: readonly string[]): string[] {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const raw of entries) {
    const text = String(raw ?? "").trim();
    if (!text) continue;
    for (const part of text.split(/[\n,]/)) {
      const cleaned = part.trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      output.push(cleaned);
    }
  }
  return output;
}

export const aiProviderNetworkSettingsSchema = z
  .object({
    allowedHosts: z.array(hostname).min(1).max(20).optional(),
    allowPrivateNetwork: z.boolean().optional(),
    timeoutMs: z.number().int().min(1_000).max(60_000).optional(),
    maxResponseBytes: z.number().int().min(1_024).max(2_000_000).optional(),
  })
  .strict();

export const aiProviderConnectionUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    endpointUrl: httpsEndpoint,
    modelAllowlist: z.array(modelKey).min(1).max(50),
    network: aiProviderNetworkSettingsSchema.optional(),
  })
  .strict();

export const aiProviderConnectionCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    providerKey: aiProviderKeySchema,
    ownership: aiProviderOwnershipSchema,
    endpointUrl: httpsEndpoint,
    apiKey,
    modelAllowlist: z.array(modelKey).min(1).max(50),
    network: aiProviderNetworkSettingsSchema.optional(),
    ...scope,
  })
  .strict()
  .superRefine((value, context) => {
    const host = endpointHost(value.endpointUrl);
    if (!host) return;
    if (isBlockedAiEndpointHost(host)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endpointUrl"],
        message: "endpoint_host_not_permitted",
      });
      return;
    }
    const catalogue = findAiProviderCatalogueEntry(value.providerKey);
    if (!catalogue) return;
    const allowedHosts = value.network?.allowedHosts ?? [];
    if (catalogue.defaultHost) {
      if (host !== catalogue.defaultHost) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["endpointUrl"],
          message: "endpoint_host_does_not_match_provider",
        });
      }
      if (allowedHosts.some((allowedHost) => allowedHost !== catalogue.defaultHost)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["network", "allowedHosts"],
          message: "allowed_host_must_match_provider",
        });
      }
    } else if (!allowedHosts.includes(host)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["network", "allowedHosts"],
        message: "endpoint_host_must_be_allowlisted",
      });
    }
    if (value.network?.allowPrivateNetwork && !catalogue.supportsPrivateEndpoint) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["network", "allowPrivateNetwork"],
        message: "private_network_not_supported_for_provider",
      });
    }
  });

export const aiProviderCredentialRotateSchema = z
  .object({
    apiKey,
  })
  .strict();

const executableModelTokenLimitsRefine = {
  refine: (value: { maxOutputTokens: number; contextWindowTokens: number }) =>
    value.maxOutputTokens <= value.contextWindowTokens,
  message: "max_output_tokens_exceed_context_window" as const,
  path: ["maxOutputTokens"] as const,
};

export const aiExecutableModelUpdateSchema = z
  .object({
    displayName: z.string().trim().min(1).max(200),
    capabilities: z.array(z.enum(AI_MODEL_CAPABILITIES)).min(1).max(10),
    contextWindowTokens: z.number().int().min(1_024).max(2_000_000),
    maxOutputTokens: z.number().int().min(256).max(128_000),
    inputCostPerMillionUsd: positiveMoney,
    outputCostPerMillionUsd: positiveMoney,
  })
  .strict()
  .refine(executableModelTokenLimitsRefine.refine, {
    message: executableModelTokenLimitsRefine.message,
    path: [...executableModelTokenLimitsRefine.path],
  });

export const aiExecutableModelCreateSchema = z
  .object({
    connectionId: uuid,
    modelKey,
    displayName: z.string().trim().min(1).max(200),
    capabilities: z.array(z.enum(AI_MODEL_CAPABILITIES)).min(1).max(10),
    contextWindowTokens: z.number().int().min(1_024).max(2_000_000),
    maxOutputTokens: z.number().int().min(256).max(128_000),
    inputCostPerMillionUsd: positiveMoney,
    outputCostPerMillionUsd: positiveMoney,
  })
  .strict()
  .refine(executableModelTokenLimitsRefine.refine, {
    message: executableModelTokenLimitsRefine.message,
    path: [...executableModelTokenLimitsRefine.path],
  });

export const aiTaskRunParametersSchema = z
  .object({
    focus: z.string().trim().min(1).max(1_000).optional(),
    periodDays: z.number().int().min(1).max(365).default(30),
    maxRecords: z.number().int().min(1).max(50).default(25),
  })
  .strict();

export const aiTaskRunCreateSchema = z
  .object({
    taskKey: aiTaskKeySchema,
    modelId: uuid,
    idempotencyKey: z
      .string()
      .trim()
      .min(8)
      .max(128)
      .regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/, "idempotency_key_invalid"),
    parameters: aiTaskRunParametersSchema.default({
      periodDays: 30,
      maxRecords: 25,
    }),
    ...scope,
  })
  .strict();

export const aiTaskRunListQuerySchema = z
  .object({
    scopeType: nodeType.optional(),
    scopeId: uuid.optional(),
    status: aiTaskRunStatusSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).max(10_000).default(0),
  })
  .strict()
  .refine(
    (value) =>
      (value.scopeType === undefined && value.scopeId === undefined) ||
      (value.scopeType !== undefined && value.scopeId !== undefined),
    "scope_must_be_complete",
  );

export const aiProviderListQuerySchema = z
  .object({
    scopeType: nodeType.optional(),
    scopeId: uuid.optional(),
  })
  .strict()
  .refine(
    (value) =>
      (value.scopeType === undefined && value.scopeId === undefined) ||
      (value.scopeType !== undefined && value.scopeId !== undefined),
    "scope_must_be_complete",
  );

export const aiProviderModelSuggestionsQuerySchema = z
  .object({
    providerKey: aiProviderKeySchema,
    q: z.string().trim().max(120).optional().default(""),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const aiTaskRunReviewSchema = z
  .object({
    decision: aiTaskReviewDecisionSchema,
    conclusion: z.string().trim().min(1).max(5_000),
  })
  .strict();

const citationIds = z.array(uuid).min(1).max(50);

const citedStatement = z
  .object({
    text: z.string().trim().min(1).max(4_000),
    citationIds,
  })
  .strict();

const citedInference = z
  .object({
    text: z.string().trim().min(1).max(4_000),
    citationIds,
    confidence: z.enum(["low", "medium", "high"]),
  })
  .strict();

const citedRecommendation = z
  .object({
    text: z.string().trim().min(1).max(4_000),
    citationIds,
    requiresHumanApproval: z.literal(true),
  })
  .strict();

/**
 * Structured result returned by a task adapter. Observations are facts drawn
 * from supplied records; inferences and recommendations are clearly separate
 * and every statement must cite at least one server-supplied record id.
 */
export const aiTaskOutputSchema = z
  .object({
    summary: z.string().trim().min(1).max(4_000),
    observations: z.array(citedStatement).min(1).max(20),
    inferences: z.array(citedInference).max(20),
    recommendations: z.array(citedRecommendation).max(20),
    assumptions: z.array(z.string().trim().min(1).max(1_000)).max(20),
    uncertainty: z.string().trim().min(1).max(4_000),
    limitations: z.array(z.string().trim().min(1).max(1_000)).min(1).max(20),
  })
  .strict();

export type AiProviderConnectionCreateInput = z.infer<typeof aiProviderConnectionCreateSchema>;
export type AiProviderConnectionUpdateInput = z.infer<typeof aiProviderConnectionUpdateSchema>;
export type AiExecutableModelCreateInput = z.infer<typeof aiExecutableModelCreateSchema>;
export type AiExecutableModelUpdateInput = z.infer<typeof aiExecutableModelUpdateSchema>;
export type AiTaskRunCreateInput = z.infer<typeof aiTaskRunCreateSchema>;
export type AiTaskRunParameters = z.infer<typeof aiTaskRunParametersSchema>;
export type AiTaskOutput = z.infer<typeof aiTaskOutputSchema>;
export type AiTaskRunListQuery = z.infer<typeof aiTaskRunListQuerySchema>;
export type AiProviderListQuery = z.infer<typeof aiProviderListQuerySchema>;
export type AiProviderModelSuggestionsQuery = z.infer<
  typeof aiProviderModelSuggestionsQuerySchema
>;
export type AiTaskRunReviewInput = z.infer<typeof aiTaskRunReviewSchema>;
export type AiProviderNetworkSettings = z.infer<typeof aiProviderNetworkSettingsSchema>;

/**
 * Shared platform governance contracts (migration 0075): provider connectivity
 * checks, preferred node models, usage budgets, recurring advisory analyses and
 * human-approved handoff from reviewed findings into ordinary workflow tasks.
 */
export const AI_GOVERNANCE_PERMISSION_CODES = [
  "ai.test_providers",
  "ai.manage_budgets",
  "ai.manage_schedules",
  "ai.submit_workflow",
  "ai.view_usage",
] as const;

export const aiProviderConnectionTestSchema = z
  .object({
    modelId: uuid,
  })
  .strict();

export const aiDefaultModelSchema = z
  .object({
    modelId: uuid,
  })
  .strict();

const budgetLimit = z.number().finite().min(0).max(1_000_000);
const budgetWarningThreshold = z.number().int().min(1).max(100);
export const AI_BUDGET_ENFORCEMENT_MODES = ["monitor", "block_new_runs"] as const;
export const aiBudgetEnforcementModeSchema = z.enum(AI_BUDGET_ENFORCEMENT_MODES);

export const aiUsageBudgetCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    monthlyLimitUsd: budgetLimit,
    warningThresholdPercent: budgetWarningThreshold.default(80),
    enforcementMode: aiBudgetEnforcementModeSchema.default("monitor"),
    ...scope,
  })
  .strict();

export const aiUsageBudgetUpdateSchema = z
  .object({
    status: z.enum(["active", "archived"]),
    monthlyLimitUsd: budgetLimit,
    warningThresholdPercent: budgetWarningThreshold,
    enforcementMode: aiBudgetEnforcementModeSchema,
  })
  .strict();

export const AI_ANALYSIS_CADENCES = ["daily", "weekly", "monthly"] as const;
export const aiAnalysisCadenceSchema = z.enum(AI_ANALYSIS_CADENCES);
export const AI_ANALYSIS_SCHEDULE_STATUSES = ["active", "paused"] as const;
export const aiAnalysisScheduleStatusSchema = z.enum(AI_ANALYSIS_SCHEDULE_STATUSES);

const isoDateTime = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine((value) => Number.isFinite(Date.parse(value)), "datetime_invalid");

export const aiAnalysisScheduleCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    taskKey: aiTaskKeySchema,
    modelId: uuid,
    parameters: aiTaskRunParametersSchema.default({ periodDays: 30, maxRecords: 25 }),
    cadence: aiAnalysisCadenceSchema,
    firstRunAt: isoDateTime.optional(),
    ...scope,
  })
  .strict();

export const aiAnalysisScheduleStatusUpdateSchema = z
  .object({
    status: aiAnalysisScheduleStatusSchema,
  })
  .strict();

export const aiAnalysisScheduleRunSchema = z
  .object({
    scheduledFor: isoDateTime.optional(),
  })
  .strict();

export const aiFindingWorkflowCreateSchema = z
  .object({
    findingIndex: z.number().int().min(0).max(100),
    title: z.string().trim().min(1).max(500).optional(),
  })
  .strict();

export type AiProviderConnectionTestInput = z.infer<typeof aiProviderConnectionTestSchema>;
export type AiDefaultModelInput = z.infer<typeof aiDefaultModelSchema>;
export type AiUsageBudgetCreateInput = z.infer<typeof aiUsageBudgetCreateSchema>;
export type AiUsageBudgetUpdateInput = z.infer<typeof aiUsageBudgetUpdateSchema>;
export type AiAnalysisScheduleCreateInput = z.infer<typeof aiAnalysisScheduleCreateSchema>;
export type AiAnalysisScheduleStatusUpdateInput = z.infer<
  typeof aiAnalysisScheduleStatusUpdateSchema
>;
export type AiAnalysisScheduleRunInput = z.infer<typeof aiAnalysisScheduleRunSchema>;
export type AiFindingWorkflowCreateInput = z.infer<typeof aiFindingWorkflowCreateSchema>;
