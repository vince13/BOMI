import type { AiProviderKey } from "@bomi/validation";
import { buildChatCompletionsUrl } from "./provider-endpoint-security";

export interface AiChatRequest {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  maxOutputTokens: number;
  temperature?: number;
  /** Task runs default to JSON object output; connectivity probes omit response_format. */
  jsonObjectOutput?: boolean;
  /** OpenRouter: avoid spending the token budget on hidden reasoning during probes. */
  disableReasoning?: boolean;
}

export interface AiProviderHttpRequest {
  url: string;
  method: "POST";
  headers: Record<string, string>;
  body: string;
}

export interface AiProviderUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  cachedInputTokens?: number;
  providerReportedCostUsd?: number;
}

export interface AiProviderResponse {
  content: string;
  usage: AiProviderUsage;
  providerRequestId?: string;
  model?: string;
  finishReason?: string;
}

export interface AiRawHttpResponse {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  bodyText: string;
}

export interface AiProviderAdapter {
  readonly key: AiProviderKey;
  readonly label: string;
  buildRequest(input: {
    endpointUrl: string;
    apiKey: string;
    request: AiChatRequest;
  }): AiProviderHttpRequest;
  parseResponse(response: AiRawHttpResponse): AiProviderResponse;
}

export class AiProviderResponseError extends Error {
  constructor(
    readonly code: string,
    readonly retryable: boolean,
    readonly status?: number,
  ) {
    super("The AI provider request did not succeed.");
    this.name = "AiProviderResponseError";
  }
}

function assertSuccessfulStatus(status: number): void {
  if (status >= 200 && status < 300) return;
  if (status === 429) {
    throw new AiProviderResponseError("provider_rate_limited", true, status);
  }
  if (status === 408 || status === 425 || status >= 500) {
    throw new AiProviderResponseError("provider_unavailable", true, status);
  }
  if (status === 401 || status === 403) {
    throw new AiProviderResponseError("provider_auth_failed", false, status);
  }
  throw new AiProviderResponseError("provider_request_rejected", false, status);
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

const MAX_PROVIDER_TOKENS = 1_000_000_000;
const MAX_PROVIDER_COST_USD = 1_000_000;

class ProviderUsageInvalidError extends Error {
  constructor() {
    super("The AI provider returned invalid usage accounting.");
    this.name = "ProviderUsageInvalidError";
  }
}

function strictTokenCount(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > MAX_PROVIDER_TOKENS
  ) {
    throw new ProviderUsageInvalidError();
  }
  return value;
}

function strictCost(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > MAX_PROVIDER_COST_USD
  ) {
    throw new ProviderUsageInvalidError();
  }
  return Math.round(value * 100_000_000) / 100_000_000;
}

function pickStrictField(
  record: Record<string, unknown> | undefined,
  keys: readonly string[],
  parse: (value: unknown) => number,
): number | undefined {
  if (!record) return undefined;
  let selected: number | undefined;
  for (const key of keys) {
    if (!(key in record)) continue;
    const value = parse(record[key]);
    if (selected !== undefined && selected !== value) {
      throw new ProviderUsageInvalidError();
    }
    selected = value;
  }
  return selected;
}

function validateProviderUsage(usage: AiProviderUsage): void {
  if (
    usage.cachedInputTokens !== undefined &&
    (usage.inputTokens === undefined || usage.cachedInputTokens > usage.inputTokens)
  ) {
    throw new ProviderUsageInvalidError();
  }
  if (usage.totalTokens !== undefined) {
    const hasInput = usage.inputTokens !== undefined;
    const hasOutput = usage.outputTokens !== undefined;
    if (hasInput !== hasOutput) throw new ProviderUsageInvalidError();
    if (
      hasInput &&
      hasOutput &&
      usage.totalTokens !== (usage.inputTokens as number) + (usage.outputTokens as number)
    ) {
      throw new ProviderUsageInvalidError();
    }
  }
}

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === name)?.[1];
  if (Array.isArray(entry)) return entry[0];
  return entry;
}

function readContent(choice: Record<string, unknown>): string {
  const message = asRecord(choice.message);
  const content = message?.content;
  if (typeof content === "string" && content.trim()) return content;
  if (Array.isArray(content)) {
    const text = content
      .map((part) => {
        const record = asRecord(part);
        return record && typeof record.text === "string" ? record.text : "";
      })
      .join("");
    if (text.trim()) return text;
  }
  throw new AiProviderResponseError("provider_response_invalid", false);
}

function parseChatCompletionResponse(response: AiRawHttpResponse): AiProviderResponse {
  assertSuccessfulStatus(response.status);
  let parsed: unknown;
  try {
    parsed = JSON.parse(response.bodyText);
  } catch {
    throw new AiProviderResponseError("provider_response_invalid", false);
  }
  const body = asRecord(parsed);
  const choices = body?.choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new AiProviderResponseError("provider_response_invalid", false);
  }
  const choice = asRecord(choices[0]);
  if (!choice) throw new AiProviderResponseError("provider_response_invalid", false);
  const content = readContent(choice);
  let usage: AiProviderUsage;
  try {
    const rawUsage = body?.usage;
    if (rawUsage !== undefined && asRecord(rawUsage) === undefined) {
      throw new ProviderUsageInvalidError();
    }
    const usageRecord = asRecord(rawUsage);
    const promptDetails = usageRecord?.prompt_tokens_details;
    const inputDetails = usageRecord?.input_tokens_details;
    if (
      (promptDetails !== undefined && asRecord(promptDetails) === undefined) ||
      (inputDetails !== undefined && asRecord(inputDetails) === undefined)
    ) {
      throw new ProviderUsageInvalidError();
    }
    const details = asRecord(promptDetails) ?? asRecord(inputDetails);
    const inputTokens = pickStrictField(
      usageRecord,
      ["prompt_tokens", "input_tokens"],
      strictTokenCount,
    );
    const outputTokens = pickStrictField(
      usageRecord,
      ["completion_tokens", "output_tokens"],
      strictTokenCount,
    );
    const totalTokens = pickStrictField(usageRecord, ["total_tokens"], strictTokenCount);
    const cachedDetails = pickStrictField(details, ["cached_tokens"], strictTokenCount);
    const cachedTopLevel = pickStrictField(usageRecord, ["cached_tokens"], strictTokenCount);
    if (
      cachedDetails !== undefined &&
      cachedTopLevel !== undefined &&
      cachedDetails !== cachedTopLevel
    ) {
      throw new ProviderUsageInvalidError();
    }
    const cachedInputTokens = cachedDetails ?? cachedTopLevel;
    const providerReportedCostUsd = pickStrictField(
      usageRecord,
      ["cost", "total_cost"],
      strictCost,
    );
    usage = {
      ...(inputTokens !== undefined ? { inputTokens } : {}),
      ...(outputTokens !== undefined ? { outputTokens } : {}),
      ...(totalTokens !== undefined ? { totalTokens } : {}),
      ...(cachedInputTokens !== undefined ? { cachedInputTokens } : {}),
      ...(providerReportedCostUsd !== undefined ? { providerReportedCostUsd } : {}),
    };
    validateProviderUsage(usage);
  } catch (error) {
    if (error instanceof ProviderUsageInvalidError) {
      throw new AiProviderResponseError("provider_usage_invalid", false);
    }
    throw error;
  }
  const providerRequestId =
    headerValue(response.headers, "x-request-id") ??
    (typeof body?.id === "string" ? body.id : undefined);
  return {
    content,
    usage,
    ...(providerRequestId ? { providerRequestId: providerRequestId.slice(0, 200) } : {}),
    ...(typeof body?.model === "string" ? { model: body.model.slice(0, 200) } : {}),
    ...(typeof choice.finish_reason === "string"
      ? { finishReason: choice.finish_reason.slice(0, 100) }
      : {}),
  };
}

function messages(request: AiChatRequest): Array<{ role: "system" | "user"; content: string }> {
  return [
    { role: "system", content: request.systemPrompt },
    { role: "user", content: request.userPrompt },
  ];
}

function openAiCompatibleRequest(input: {
  endpointUrl: string;
  apiKey: string;
  request: AiChatRequest;
  extraHeaders?: Record<string, string>;
  extraBody?: Record<string, unknown>;
  includeUsage?: boolean;
}): AiProviderHttpRequest {
  const body: Record<string, unknown> = {
    model: input.request.model,
    messages: messages(input.request),
    temperature: input.request.temperature ?? 0,
    max_tokens: input.request.maxOutputTokens,
  };
  if (input.request.jsonObjectOutput !== false) {
    body.response_format = { type: "json_object" };
  }
  if (input.includeUsage) body.usage = { include: true };
  if (input.extraBody) Object.assign(body, input.extraBody);
  return {
    url: buildChatCompletionsUrl(input.endpointUrl),
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...input.extraHeaders,
    },
    body: JSON.stringify(body),
  };
}

function openRouterDisablesReasoning(): boolean {
  return (process.env.AI_OPENROUTER_DISABLE_REASONING ?? "").trim().toLowerCase() === "true";
}

export const openRouterAdapter: AiProviderAdapter = {
  key: "openrouter",
  label: "OpenRouter",
  buildRequest(input) {
    return openAiCompatibleRequest({
      ...input,
      includeUsage: true,
      extraHeaders: { "X-Title": "BOMI" },
      // OpenRouter models with reasoning enabled by default can spend the whole
      // max_tokens budget on hidden reasoning and return empty content. This is
      // opt-in so models with mandatory reasoning keep the provider default.
      ...(openRouterDisablesReasoning() || input.request.disableReasoning
        ? { extraBody: { reasoning: { enabled: false } } }
        : {}),
    });
  },
  parseResponse(response) {
    return parseChatCompletionResponse(response);
  },
};

export const groqAdapter: AiProviderAdapter = {
  key: "groq",
  label: "Groq",
  buildRequest(input) {
    return openAiCompatibleRequest(input);
  },
  parseResponse(response) {
    return parseChatCompletionResponse(response);
  },
};

export const openAiCompatibleAdapter: AiProviderAdapter = {
  key: "openai_compatible",
  label: "Private / proprietary endpoint",
  buildRequest(input) {
    return openAiCompatibleRequest({ ...input, includeUsage: true });
  },
  parseResponse(response) {
    return parseChatCompletionResponse(response);
  },
};

const ADAPTERS: Readonly<Record<AiProviderKey, AiProviderAdapter>> = {
  openrouter: openRouterAdapter,
  groq: groqAdapter,
  openai_compatible: openAiCompatibleAdapter,
};

export function getAiProviderAdapter(key: string): AiProviderAdapter | undefined {
  return (ADAPTERS as Record<string, AiProviderAdapter | undefined>)[key];
}

export function implementedAiProviderKeys(): AiProviderKey[] {
  return Object.keys(ADAPTERS) as AiProviderKey[];
}
