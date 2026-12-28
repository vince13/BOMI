import type { JsonRecord } from "./records";
import type { NodeChoice } from "./organisation.server";
import type { ChoiceOption } from "./intelligence";

/**
 * Plain-language helpers for the executable AI provider / task workspace.
 * Credentials are write-only: no helper in this file accepts or formats a
 * stored secret for display.
 */

export const PROVIDER_OPTIONS = [
  {
    key: "openrouter",
    label: "OpenRouter",
    description: "OpenAI-compatible chat completions routed through OpenRouter.",
    defaultEndpoint: "https://openrouter.ai/api/v1",
    modelCatalogUrl: "https://openrouter.ai/models",
    requiresHostAllowlist: false,
    supportsPrivateNetwork: false,
  },
  {
    key: "groq",
    label: "Groq",
    description: "Groq chat completions with JSON object output.",
    defaultEndpoint: "https://api.groq.com/openai/v1",
    modelCatalogUrl: "https://console.groq.com/docs/models",
    requiresHostAllowlist: false,
    supportsPrivateNetwork: false,
  },
  {
    key: "openai_compatible",
    label: "Private / proprietary endpoint",
    description:
      "Business-owned OpenAI-compatible HTTPS endpoint. Requires an explicit host allowlist.",
    defaultEndpoint: "",
    modelCatalogUrl: null,
    requiresHostAllowlist: true,
    supportsPrivateNetwork: true,
  },
] as const;

export type ProviderKey = (typeof PROVIDER_OPTIONS)[number]["key"];

export interface ProviderModelSuggestion {
  id: string;
  label: string;
  detail?: string;
}

const PROVIDER_RECOMMENDED_MODELS: Record<ProviderKey, readonly ProviderModelSuggestion[]> = {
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
  ],
  openai_compatible: [],
};

export function providerRecommendedModels(providerKey: string): ProviderModelSuggestion[] {
  const key = providerKey as ProviderKey;
  return [...(PROVIDER_RECOMMENDED_MODELS[key] ?? [])];
}

export function filterProviderModelSuggestions(
  providerKey: string,
  query: string,
  limit = 20,
): ProviderModelSuggestion[] {
  const needle = query.trim().toLowerCase();
  const pool = providerRecommendedModels(providerKey);
  const ranked = needle
    ? pool
        .map((entry) => {
          const id = entry.id.toLowerCase();
          const label = entry.label.toLowerCase();
          let score = 0;
          if (id === needle) score += 100;
          else if (id.startsWith(needle)) score += 80;
          else if (label.startsWith(needle)) score += 60;
          else if (id.includes(needle)) score += 40;
          else if (label.includes(needle)) score += 20;
          return { entry, score };
        })
        .filter((row) => row.score > 0)
        .sort(
          (left, right) =>
            right.score - left.score || left.entry.id.localeCompare(right.entry.id),
        )
        .map((row) => row.entry)
    : pool;
  return ranked.slice(0, limit);
}

export const OWNERSHIP_OPTIONS = [
  { value: "business_owned", label: "Business-owned credential" },
] as const;

export const CAPABILITY_OPTIONS = [
  {
    value: "structured_output",
    label: "Structured output",
    description: "Required for reusable task runs.",
  },
  { value: "analysis", label: "Analysis", description: "Required for reusable task runs." },
  { value: "citations", label: "Citations", description: "Required for reusable task runs." },
  { value: "long_context", label: "Long context", description: "Large context window." },
] as const;

export const TASK_KEY_OPTIONS = [
  { value: "inventory", label: "Inventory position review" },
  { value: "product_performance", label: "Product performance review" },
  { value: "procurement", label: "Procurement pipeline review" },
  { value: "operations", label: "Operations review" },
  { value: "finance", label: "Finance review" },
] as const;

export const TASK_REVIEW_DECISIONS = [
  { value: "accepted", label: "Accepted as accurate" },
  { value: "accepted_with_changes", label: "Accepted with changes noted" },
  { value: "rejected", label: "Rejected" },
] as const;

const TASK_STATUS_LABELS: Record<string, string> = {
  queued: "Queued",
  running: "Running",
  succeeded: "Succeeded",
  failed: "Failed",
  cancelled: "Cancelled",
};

const TASK_KEY_LABELS: Record<string, string> = {
  inventory: "Inventory position",
  product_performance: "Product performance",
  procurement: "Procurement pipeline",
  operations: "Operations",
  finance: "Finance",
};

const PROVIDER_LABELS: Record<string, string> = {
  openrouter: "OpenRouter",
  groq: "Groq",
  openai_compatible: "Private / proprietary endpoint",
};

const OWNERSHIP_LABELS: Record<string, string> = {
  business_owned: "Business-owned",
  platform_managed: "Platform-managed",
};

const CAPABILITY_LABELS: Record<string, string> = {
  structured_output: "Structured output",
  analysis: "Analysis",
  citations: "Citations",
  long_context: "Long context",
};

const REVIEW_LABELS: Record<string, string> = {
  accepted: "Accepted as accurate",
  accepted_with_changes: "Accepted with changes noted",
  rejected: "Rejected",
};

const MODEL_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:/-]*$/;
const HOST_PATTERN =
  /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;
const BLOCKED_ENDPOINT_HOST_PATTERN =
  /^(localhost|localhost\.localdomain|metadata|metadata\.google\.internal|instance-data|ip6-localhost|ip6-loopback)$/;
const BLOCKED_IPV4_HOST_PATTERN =
  /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/;

function isBlockedEndpointHost(host: string): boolean {
  const normalised = host.trim().toLowerCase().replace(/\.$/, "");
  if (!normalised) return true;
  if (BLOCKED_ENDPOINT_HOST_PATTERN.test(normalised)) return true;
  if (
    normalised.endsWith(".localhost") ||
    normalised.endsWith(".local") ||
    normalised.endsWith(".localdomain") ||
    normalised.endsWith(".home.arpa")
  ) {
    return true;
  }
  return BLOCKED_IPV4_HOST_PATTERN.test(normalised);
}

export function providerOption(key: string) {
  return PROVIDER_OPTIONS.find((option) => option.key === key);
}

export function providerKeyLabel(value: unknown): string {
  const key = String(value ?? "").trim();
  return PROVIDER_LABELS[key] ?? (key || "Unknown provider");
}

export function ownershipLabel(value: unknown): string {
  const key = String(value ?? "").trim();
  return OWNERSHIP_LABELS[key] ?? (key || "Unknown ownership");
}

export function capabilityLabel(value: unknown): string {
  const key = String(value ?? "").trim();
  return CAPABILITY_LABELS[key] ?? (key || "Unknown capability");
}

export function taskKeyLabel(value: unknown): string {
  const key = String(value ?? "").trim();
  return TASK_KEY_LABELS[key] ?? (key || "Unknown task");
}

export function taskRunStatusLabel(value: unknown): string {
  const key = String(value ?? "").trim();
  return TASK_STATUS_LABELS[key] ?? (key || "Unknown status");
}

export function reviewDecisionLabel(value: unknown): string {
  const key = String(value ?? "").trim();
  return REVIEW_LABELS[key] ?? (key || "Review recorded");
}

export function provenanceLabel(value: unknown): string {
  const key = String(value ?? "").trim();
  if (key === "human_reviewed_ai") return "Human-reviewed AI";
  if (key === "human_entered") return "Human-entered";
  if (key === "ai_generated") return "AI-generated — not human-reviewed";
  return "AI-generated — not human-reviewed";
}

export function provenanceExplanation(value: unknown): string {
  const key = String(value ?? "").trim();
  if (key === "human_reviewed_ai") {
    return "A second person recorded a review decision. The underlying analysis remains AI-generated advice and is not applied to operational records.";
  }
  if (key === "human_entered") return "Entered directly by a person.";
  return "Generated by a provider model from authorised records. It is not verified fact and no operational record has been changed.";
}

export function formatUsd(value: unknown): string {
  if (value === null || value === undefined || value === "") return "Not reported";
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return "Not reported";
  if (parsed === 0) return "$0";
  const fixed = parsed >= 1 ? parsed.toFixed(4) : parsed.toFixed(6);
  const trimmed = fixed.replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
  return `$${trimmed}`;
}

export function formatTokenCount(value: unknown): string {
  if (value === null || value === undefined || value === "") return "Not reported";
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return "Not reported";
  return Math.trunc(parsed).toLocaleString("en-US");
}

export function parseCommaList(value: string): string[] {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const part of value.split(/[\n,]/)) {
    const cleaned = part.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(cleaned);
  }
  return output;
}

/** Split comma/newline blobs in stored allowlist arrays into distinct provider model ids. */
export function normalizeModelAllowlistEntries(entries: readonly string[]): string[] {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const entry of entries) {
    for (const part of parseCommaList(String(entry))) {
      const key = part.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      output.push(part);
    }
  }
  return output;
}

export function appendToCommaList(current: string, entry: string): string {
  const trimmed = entry.trim();
  if (!trimmed) return current;
  const list = parseCommaList(current);
  const needle = trimmed.toLowerCase();
  if (!list.some((key) => key.toLowerCase() === needle)) list.push(trimmed);
  return list.join(", ");
}

export function optionLabelForModel(row: JsonRecord): string {
  const displayName = String(row.displayName ?? "").trim();
  const modelKey = String(row.modelKey ?? "").trim();
  const connectionName = String(row.connectionName ?? "").trim();
  const provider = providerKeyLabel(row.providerKey);
  const name =
    displayName && modelKey && displayName !== modelKey
      ? `${displayName} (${modelKey})`
      : displayName || modelKey || "Executable model";
  return connectionName ? `${name} · ${connectionName} · ${provider}` : `${name} · ${provider}`;
}

export function activeConnectionOptions(
  connections: readonly JsonRecord[],
  scopeType: string,
  scopeId: string,
): ChoiceOption[] {
  if (!scopeType || !scopeId) return [];
  return connections
    .filter(
      (row) =>
        String(row.status ?? "") === "active" &&
        String(row.scopeType ?? "") === scopeType &&
        String(row.scopeId ?? "") === scopeId,
    )
    .map((row) => {
      const id = String(row.id ?? "");
      const name = String(row.name ?? "Provider connection");
      const allowlist = normalizeModelAllowlistEntries(
        Array.isArray(row.modelAllowlist) ? row.modelAllowlist.map((entry) => String(entry)) : [],
      );
      return {
        id,
        label: `${name} · ${providerKeyLabel(row.providerKey)}`,
        detail: `${ownershipLabel(row.ownership)} · allowed models: ${allowlist.join(", ") || "none"}`,
        searchText: `${providerKeyLabel(row.providerKey)} ${String(row.endpointUrl ?? "")}`,
      };
    });
}

export function connectionAllowlist(
  connections: readonly JsonRecord[],
  connectionId: string,
): string[] {
  const connection = connections.find((row) => String(row.id ?? "") === connectionId);
  if (!connection || !Array.isArray(connection.modelAllowlist)) return [];
  return normalizeModelAllowlistEntries(connection.modelAllowlist.map((entry) => String(entry)));
}

const REQUIRED_TASK_CAPABILITIES = ["structured_output", "analysis", "citations"];

/** Active executable models at a scope (connectivity tests, defaults). No task-capability filter. */
export function governanceExecutableModelOptions(
  models: readonly JsonRecord[],
  scopeType: string,
  scopeId: string,
): ChoiceOption[] {
  if (!scopeType || !scopeId) return [];
  return models
    .filter(
      (row) =>
        String(row.status ?? "") === "active" &&
        String(row.scopeType ?? "") === scopeType &&
        String(row.scopeId ?? "") === scopeId,
    )
    .map((row) => ({
      id: String(row.id ?? ""),
      label: optionLabelForModel(row),
      detail: `Provider id: ${String(row.modelKey ?? "")}`,
      searchText: `${String(row.modelKey ?? "")} ${String(row.displayName ?? "")} ${providerKeyLabel(row.providerKey)} ${String(row.connectionName ?? "")}`,
    }));
}

export function allowlistedModelsWithoutExecutable(
  connections: readonly JsonRecord[],
  models: readonly JsonRecord[],
  scopeType: string,
  scopeId: string,
): string[] {
  if (!scopeType || !scopeId) return [];
  const activeKeys = new Set(
    models
      .filter(
        (row) =>
          String(row.status ?? "") === "active" &&
          String(row.scopeType ?? "") === scopeType &&
          String(row.scopeId ?? "") === scopeId,
      )
      .map((row) => String(row.modelKey ?? "").toLowerCase())
      .filter(Boolean),
  );
  const missing: string[] = [];
  const seen = new Set<string>();
  for (const connection of connections) {
    if (String(connection.status ?? "") !== "active") continue;
    if (String(connection.scopeType ?? "") !== scopeType) continue;
    if (String(connection.scopeId ?? "") !== scopeId) continue;
    for (const key of normalizeModelAllowlistEntries(
      Array.isArray(connection.modelAllowlist)
        ? connection.modelAllowlist.map((entry) => String(entry))
        : [],
    )) {
      const needle = key.toLowerCase();
      if (activeKeys.has(needle) || seen.has(needle)) continue;
      seen.add(needle);
      missing.push(key);
    }
  }
  return missing;
}

export function activeModelOptions(
  models: readonly JsonRecord[],
  scopeType: string,
  scopeId: string,
): ChoiceOption[] {
  if (!scopeType || !scopeId) return [];
  return models
    .filter((row) => {
      if (String(row.status ?? "") !== "active") return false;
      if (String(row.scopeType ?? "") !== scopeType) return false;
      if (String(row.scopeId ?? "") !== scopeId) return false;
      const capabilities = Array.isArray(row.capabilities)
        ? row.capabilities.map((entry) => String(entry))
        : [];
      return REQUIRED_TASK_CAPABILITIES.every((capability) => capabilities.includes(capability));
    })
    .map((row) => ({
      id: String(row.id ?? ""),
      label: optionLabelForModel(row),
      detail: `Input ${formatUsd(row.inputCostPerMillionUsd)} / output ${formatUsd(row.outputCostPerMillionUsd)} per million tokens · max output ${formatTokenCount(row.maxOutputTokens)} tokens`,
      searchText: `${String(row.modelKey ?? "")} ${String(row.displayName ?? "")} ${providerKeyLabel(row.providerKey)} ${String(row.connectionName ?? "")}`,
    }));
}

export function connectionById(
  connections: readonly JsonRecord[],
  connectionId: string,
): JsonRecord | undefined {
  return connections.find((row) => String(row.id ?? "") === connectionId);
}

export function modelById(models: readonly JsonRecord[], modelId: string): JsonRecord | undefined {
  return models.find((row) => String(row.id ?? "") === modelId);
}

export function newIdempotencyKey(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return `ui-${crypto.randomUUID()}`;
    }
  } catch {
    // Fall back below.
  }
  const random = Math.random().toString(36).slice(2);
  return `ui-${Date.now().toString(36)}-${random}`;
}

export type FormErrors = Record<string, string>;

function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.hash || /\s/.test(value)) {
      return false;
    }
    const host = url.hostname.toLowerCase();
    return host.length > 0 && !host.endsWith(".") && HOST_PATTERN.test(host);
  } catch {
    return false;
  }
}

function urlHost(value: string): string {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return "";
  }
}

export interface ProviderConnectionFormValues {
  scopeType: string;
  scopeId: string;
  name: string;
  providerKey: string;
  ownership: string;
  endpointUrl: string;
  apiKey: string;
  modelAllowlistText: string;
  allowedHostsText: string;
  allowPrivateNetwork: boolean;
  timeoutMsText: string;
  maxResponseBytesText: string;
}

export function validateProviderConnectionForm(values: ProviderConnectionFormValues): FormErrors {
  const errors: FormErrors = {};
  if (!values.scopeType || !values.scopeId) {
    errors.scope = "Choose where this provider connection belongs.";
  }
  const name = values.name.trim();
  if (!name) errors.name = "Enter a short name for this provider connection.";
  else if (name.length > 120) errors.name = "Name must be 120 characters or fewer.";

  const provider = providerOption(values.providerKey);
  if (!provider) errors.providerKey = "Choose an implemented provider.";

  if (values.ownership === "platform_managed") {
    errors.ownership =
      "Platform-managed credentials are not available through this workspace. Choose a business-owned credential.";
  } else if (!OWNERSHIP_OPTIONS.some((option) => option.value === values.ownership)) {
    errors.ownership = "Choose who owns the credential.";
  }

  const endpoint = values.endpointUrl.trim();
  const endpointHost = isHttpsUrl(endpoint) ? urlHost(endpoint) : "";
  if (!endpoint) {
    errors.endpointUrl = "Enter the HTTPS endpoint for this provider.";
  } else if (!isHttpsUrl(endpoint)) {
    errors.endpointUrl =
      "Use an HTTPS endpoint with a host name. Credentials, query fragments and plain HTTP are not accepted.";
  } else if (endpoint.length > 2048) {
    errors.endpointUrl = "Endpoint URL is too long.";
  } else if (isBlockedEndpointHost(endpointHost)) {
    errors.endpointUrl =
      "Localhost, local-only names, metadata hosts and private IP addresses are not permitted.";
  } else if (
    provider &&
    provider.defaultEndpoint &&
    endpointHost !== urlHost(provider.defaultEndpoint)
  ) {
    errors.endpointUrl = `The endpoint host must match ${provider.label} (${urlHost(provider.defaultEndpoint)}).`;
  }

  const apiKey = values.apiKey.trim();
  if (!apiKey)
    errors.apiKey =
      "Enter the provider API key. It is encrypted on the server and never shown again.";
  else if (apiKey.length < 8) errors.apiKey = "API key must be at least 8 characters.";
  else if (apiKey.length > 2048) errors.apiKey = "API key must be 2,048 characters or fewer.";

  const allowlist = parseCommaList(values.modelAllowlistText);
  if (allowlist.length === 0) {
    errors.modelAllowlist = "List at least one provider model id this connection may call.";
  } else if (allowlist.length > 50) {
    errors.modelAllowlist = "List no more than 50 provider model ids.";
  } else if (allowlist.some((key) => key.length > 160 || !MODEL_KEY_PATTERN.test(key))) {
    errors.modelAllowlist =
      "Model keys may contain letters, digits, dots, slashes, colons, hyphens and underscores.";
  }

  const allowedHosts = parseCommaList(values.allowedHostsText).map((host) => host.toLowerCase());
  if (allowedHosts.some((host) => !HOST_PATTERN.test(host))) {
    errors.allowedHosts = "Enter plain host names only, for example api.example.com.";
  } else if (allowedHosts.length > 20) {
    errors.allowedHosts = "List no more than 20 allowed hosts.";
  } else if (provider?.requiresHostAllowlist && allowedHosts.length === 0) {
    errors.allowedHosts = "A private or proprietary endpoint requires an explicit host allowlist.";
  } else if (
    allowedHosts.length > 0 &&
    endpointHost &&
    provider?.requiresHostAllowlist &&
    !allowedHosts.includes(endpointHost)
  ) {
    errors.allowedHosts = "Include the endpoint host name in the allowed hosts list.";
  } else if (
    allowedHosts.length > 0 &&
    provider &&
    !provider.requiresHostAllowlist &&
    provider.defaultEndpoint &&
    allowedHosts.some((host) => host !== urlHost(provider.defaultEndpoint))
  ) {
    errors.allowedHosts = "Allowed hosts must match the selected provider host.";
  }

  if (values.allowPrivateNetwork && !provider?.supportsPrivateNetwork) {
    errors.allowedHosts =
      "Private network access is available only for a private / proprietary endpoint.";
  }

  if (values.timeoutMsText.trim()) {
    const timeout = Number(values.timeoutMsText);
    if (!Number.isInteger(timeout) || timeout < 1_000 || timeout > 60_000) {
      errors.advanced = "Timeout must be a whole number between 1,000 and 60,000 milliseconds.";
    }
  }
  if (values.maxResponseBytesText.trim()) {
    const bytes = Number(values.maxResponseBytesText);
    if (!Number.isInteger(bytes) || bytes < 1_024 || bytes > 2_000_000) {
      errors.advanced = "Maximum response size must be between 1,024 and 2,000,000 bytes.";
    }
  }
  return errors;
}

export function validateProviderConnectionUpdateForm(
  values: Omit<ProviderConnectionFormValues, "apiKey" | "scopeType" | "scopeId" | "providerKey" | "ownership"> & {
    providerKey: string;
  },
): FormErrors {
  const errors: FormErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = "Enter a short name for this provider connection.";
  else if (name.length > 120) errors.name = "Name must be 120 characters or fewer.";

  const provider = providerOption(values.providerKey);
  const endpoint = values.endpointUrl.trim();
  const endpointHost = isHttpsUrl(endpoint) ? urlHost(endpoint) : "";
  if (!endpoint) {
    errors.endpointUrl = "Enter the HTTPS endpoint for this provider.";
  } else if (!isHttpsUrl(endpoint)) {
    errors.endpointUrl =
      "Use an HTTPS endpoint with a host name. Credentials, query fragments and plain HTTP are not accepted.";
  } else if (endpoint.length > 2048) {
    errors.endpointUrl = "Endpoint URL is too long.";
  } else if (isBlockedEndpointHost(endpointHost)) {
    errors.endpointUrl =
      "Localhost, local-only names, metadata hosts and private IP addresses are not permitted.";
  } else if (
    provider &&
    provider.defaultEndpoint &&
    endpointHost !== urlHost(provider.defaultEndpoint)
  ) {
    errors.endpointUrl = `The endpoint host must match ${provider.label} (${urlHost(provider.defaultEndpoint)}).`;
  }

  const allowlist = parseCommaList(values.modelAllowlistText);
  if (allowlist.length === 0) {
    errors.modelAllowlist = "List at least one provider model id this connection may call.";
  } else if (allowlist.length > 50) {
    errors.modelAllowlist = "List no more than 50 provider model ids.";
  } else if (allowlist.some((key) => key.length > 160 || !MODEL_KEY_PATTERN.test(key))) {
    errors.modelAllowlist =
      "Model keys may contain letters, digits, dots, slashes, colons, hyphens and underscores.";
  }

  const allowedHosts = parseCommaList(values.allowedHostsText).map((host) => host.toLowerCase());
  if (allowedHosts.some((host) => !HOST_PATTERN.test(host))) {
    errors.allowedHosts = "Enter plain host names only, for example api.example.com.";
  } else if (allowedHosts.length > 20) {
    errors.allowedHosts = "List no more than 20 allowed hosts.";
  } else if (provider?.requiresHostAllowlist && allowedHosts.length === 0) {
    errors.allowedHosts = "A private or proprietary endpoint requires an explicit host allowlist.";
  } else if (
    allowedHosts.length > 0 &&
    endpointHost &&
    provider?.requiresHostAllowlist &&
    !allowedHosts.includes(endpointHost)
  ) {
    errors.allowedHosts = "Include the endpoint host name in the allowed hosts list.";
  } else if (
    allowedHosts.length > 0 &&
    provider &&
    !provider.requiresHostAllowlist &&
    provider.defaultEndpoint &&
    allowedHosts.some((host) => host !== urlHost(provider.defaultEndpoint))
  ) {
    errors.allowedHosts = "Allowed hosts must match the selected provider host.";
  }

  if (values.allowPrivateNetwork && !provider?.supportsPrivateNetwork) {
    errors.allowedHosts =
      "Private network access is available only for a private / proprietary endpoint.";
  }

  if (values.timeoutMsText.trim()) {
    const timeout = Number(values.timeoutMsText);
    if (!Number.isInteger(timeout) || timeout < 1_000 || timeout > 60_000) {
      errors.advanced = "Timeout must be a whole number between 1,000 and 60,000 milliseconds.";
    }
  }
  if (values.maxResponseBytesText.trim()) {
    const bytes = Number(values.maxResponseBytesText);
    if (!Number.isInteger(bytes) || bytes < 1_024 || bytes > 2_000_000) {
      errors.advanced = "Maximum response size must be between 1,024 and 2,000,000 bytes.";
    }
  }
  return errors;
}

export function providerConnectionFormIsComplete(
  values: ProviderConnectionFormValues,
  mode: "create" | "edit",
): boolean {
  if (mode === "create") {
    return Object.keys(validateProviderConnectionForm(values)).length === 0;
  }
  return (
    Object.keys(
      validateProviderConnectionUpdateForm({
        name: values.name,
        endpointUrl: values.endpointUrl,
        modelAllowlistText: values.modelAllowlistText,
        allowedHostsText: values.allowedHostsText,
        allowPrivateNetwork: values.allowPrivateNetwork,
        timeoutMsText: values.timeoutMsText,
        maxResponseBytesText: values.maxResponseBytesText,
        providerKey: values.providerKey,
      }),
    ).length === 0
  );
}

export function executableModelFormIsComplete(
  values: ExecutableModelFormValues,
  options: { hasActiveConnection: boolean },
): boolean {
  if (!options.hasActiveConnection) return false;
  return Object.keys(validateExecutableModelForm(values)).length === 0;
}

export function networkSettingsFormFromConnection(row: JsonRecord): {
  allowedHostsText: string;
  allowPrivateNetwork: boolean;
  timeoutMsText: string;
  maxResponseBytesText: string;
} {
  const network =
    typeof row.networkSettings === "object" && row.networkSettings !== null
      ? (row.networkSettings as Record<string, unknown>)
      : {};
  const hosts = Array.isArray(network.allowedHosts)
    ? network.allowedHosts.map((entry) => String(entry)).join(", ")
    : "";
  return {
    allowedHostsText: hosts,
    allowPrivateNetwork: network.allowPrivateNetwork === true,
    timeoutMsText:
      network.timeoutMs !== undefined && network.timeoutMs !== null
        ? String(network.timeoutMs)
        : "",
    maxResponseBytesText:
      network.maxResponseBytes !== undefined && network.maxResponseBytes !== null
        ? String(network.maxResponseBytes)
        : "",
  };
}

export function buildProviderConnectionPayload(values: ProviderConnectionFormValues) {
  const network: Record<string, unknown> = {};
  const allowedHosts = parseCommaList(values.allowedHostsText).map((host) => host.toLowerCase());
  if (allowedHosts.length > 0) network.allowedHosts = allowedHosts;
  if (values.allowPrivateNetwork) network.allowPrivateNetwork = true;
  if (values.timeoutMsText.trim()) network.timeoutMs = Number(values.timeoutMsText);
  if (values.maxResponseBytesText.trim()) {
    network.maxResponseBytes = Number(values.maxResponseBytesText);
  }
  return {
    name: values.name.trim(),
    providerKey: values.providerKey,
    ownership: values.ownership,
    endpointUrl: values.endpointUrl.trim(),
    apiKey: values.apiKey.trim(),
    modelAllowlist: parseCommaList(values.modelAllowlistText),
    ...(Object.keys(network).length > 0 ? { network } : {}),
    scopeType: values.scopeType,
    scopeId: values.scopeId,
  };
}

export function buildProviderConnectionUpdatePayload(
  values: ProviderConnectionFormValues,
) {
  const network: Record<string, unknown> = {};
  const allowedHosts = parseCommaList(values.allowedHostsText).map((host) => host.toLowerCase());
  if (allowedHosts.length > 0) network.allowedHosts = allowedHosts;
  if (values.allowPrivateNetwork) network.allowPrivateNetwork = true;
  if (values.timeoutMsText.trim()) network.timeoutMs = Number(values.timeoutMsText);
  if (values.maxResponseBytesText.trim()) {
    network.maxResponseBytes = Number(values.maxResponseBytesText);
  }
  return {
    name: values.name.trim(),
    endpointUrl: values.endpointUrl.trim(),
    modelAllowlist: parseCommaList(values.modelAllowlistText),
    ...(Object.keys(network).length > 0 ? { network } : {}),
  };
}

export interface ExecutableModelFormValues {
  scopeType: string;
  scopeId: string;
  connectionId: string;
  modelKey: string;
  displayName: string;
  capabilities: string[];
  contextWindowTokensText: string;
  maxOutputTokensText: string;
  inputCostPerMillionUsdText: string;
  outputCostPerMillionUsdText: string;
}

export function validateExecutableModelForm(values: ExecutableModelFormValues): FormErrors {
  const errors: FormErrors = {};
  if (!values.scopeType || !values.scopeId) {
    errors.scope = "Choose where this executable model belongs.";
  }
  if (!values.connectionId) {
    errors.connectionId = "Choose an active provider connection at this level.";
  }
  const modelKey = values.modelKey.trim();
  if (!modelKey) errors.modelKey = "Choose a provider model id.";
  else if (modelKey.length > 160 || !MODEL_KEY_PATTERN.test(modelKey)) {
    errors.modelKey = "Provider model id contains characters that are not accepted.";
  }
  const displayName = values.displayName.trim();
  if (!displayName) errors.displayName = "Enter a display name for reviewers.";
  else if (displayName.length > 200)
    errors.displayName = "Display name must be 200 characters or fewer.";

  const capabilities = new Set(values.capabilities);
  if (capabilities.size === 0) {
    errors.capabilities = "Select at least one capability.";
  } else if (
    [...capabilities].some(
      (capability) => !CAPABILITY_OPTIONS.some((option) => option.value === capability),
    )
  ) {
    errors.capabilities = "Choose capabilities from the supported list.";
  }

  const context = Number(values.contextWindowTokensText);
  if (!Number.isInteger(context) || context < 1_024 || context > 2_000_000) {
    errors.contextWindowTokens =
      "Context window must be a whole number between 1,024 and 2,000,000 tokens.";
  }
  const maxOutput = Number(values.maxOutputTokensText);
  if (!Number.isInteger(maxOutput) || maxOutput < 256 || maxOutput > 128_000) {
    errors.maxOutputTokens = "Maximum output must be between 256 and 128,000 tokens.";
  } else if (Number.isInteger(context) && maxOutput > context) {
    errors.maxOutputTokens = "Maximum output cannot exceed the context window.";
  }

  for (const [key, text, label] of [
    ["inputCostPerMillionUsd", values.inputCostPerMillionUsdText, "Input price"],
    ["outputCostPerMillionUsd", values.outputCostPerMillionUsdText, "Output price"],
  ] as const) {
    if (!text.trim()) {
      errors[key] = `Enter ${label.toLowerCase()} in USD per million tokens. Use 0 if unknown.`;
      continue;
    }
    const amount = Number(text);
    if (!Number.isFinite(amount) || amount < 0 || amount > 10_000) {
      errors[key] = `${label} must be between 0 and 10,000 USD per million tokens.`;
    }
  }
  return errors;
}

export function buildExecutableModelPayload(values: ExecutableModelFormValues) {
  return {
    connectionId: values.connectionId,
    modelKey: values.modelKey.trim(),
    displayName: values.displayName.trim(),
    capabilities: values.capabilities,
    contextWindowTokens: Number(values.contextWindowTokensText),
    maxOutputTokens: Number(values.maxOutputTokensText),
    inputCostPerMillionUsd: Number(values.inputCostPerMillionUsdText),
    outputCostPerMillionUsd: Number(values.outputCostPerMillionUsdText),
  };
}

export function buildExecutableModelUpdatePayload(values: ExecutableModelFormValues) {
  const payload = buildExecutableModelPayload(values);
  return {
    displayName: payload.displayName,
    capabilities: payload.capabilities,
    contextWindowTokens: payload.contextWindowTokens,
    maxOutputTokens: payload.maxOutputTokens,
    inputCostPerMillionUsd: payload.inputCostPerMillionUsd,
    outputCostPerMillionUsd: payload.outputCostPerMillionUsd,
  };
}

export interface TaskCataloguePermission {
  code: string;
  scope_type: string;
  scope_id: string | null;
}

export interface TaskCatalogueOption {
  key: string;
  label: string;
  description: string;
}

/**
 * Filters the server task catalogue by supported scope and by holding every
 * module read permission required by the task at the exact selected scope.
 * There is no hard-coded fallback: an unavailable catalogue must not bypass
 * module permission checks.
 */
export function taskCatalogueOptionsForScope(
  catalogue: readonly JsonRecord[],
  permissions: readonly TaskCataloguePermission[],
  scopeType: string,
  scopeId: string,
): TaskCatalogueOption[] {
  if (!scopeType || !scopeId) return [];
  return catalogue
    .filter((row) => {
      const supported = Array.isArray(row.supportedScopeTypes)
        ? row.supportedScopeTypes.map((entry) => String(entry))
        : [];
      if (!supported.includes(scopeType)) return false;
      const required = Array.isArray(row.requiredPermissions)
        ? row.requiredPermissions.map((entry) => String(entry)).filter(Boolean)
        : [];
      if (required.length === 0) return false;
      return required.every((code) =>
        permissions.some(
          (permission) =>
            permission.code === code &&
            permission.scope_type === scopeType &&
            permission.scope_id === scopeId,
        ),
      );
    })
    .map((row) => ({
      key: String(row.key ?? ""),
      label: String(row.title ?? taskKeyLabel(row.key)),
      description: String(row.description ?? ""),
    }))
    .filter((option) => option.key.length > 0);
}

export interface TaskRunFormValues {
  scopeType: string;
  scopeId: string;
  modelId: string;
  taskKey: string;
  periodDaysText: string;
  maxRecordsText: string;
  focus: string;
}

export function validateTaskRunForm(
  values: TaskRunFormValues,
  options: { allowedTaskKeys?: readonly string[] } = {},
): FormErrors {
  const errors: FormErrors = {};
  if (!values.scopeType || !values.scopeId) {
    errors.scope = "Choose where this task run applies.";
  }
  if (!values.modelId) {
    errors.modelId = "Choose an active executable model at this level.";
  }
  const allowedKeys = options.allowedTaskKeys ?? TASK_KEY_OPTIONS.map((option) => option.value);
  if (!allowedKeys.includes(values.taskKey)) {
    errors.taskKey = "Choose a task available at this level.";
  }
  const period = Number(values.periodDaysText);
  if (!Number.isInteger(period) || period < 1 || period > 365) {
    errors.periodDays = "Period must be a whole number between 1 and 365 days.";
  }
  const maxRecords = Number(values.maxRecordsText);
  if (!Number.isInteger(maxRecords) || maxRecords < 1 || maxRecords > 50) {
    errors.maxRecords = "Record limit must be a whole number between 1 and 50.";
  }
  const focus = values.focus.trim();
  if (focus.length > 1_000) {
    errors.focus = "Focus must be 1,000 characters or fewer.";
  }
  return errors;
}

export function buildTaskRunPayload(values: TaskRunFormValues, idempotencyKey: string) {
  const focus = values.focus.trim();
  return {
    taskKey: values.taskKey,
    modelId: values.modelId,
    idempotencyKey,
    parameters: {
      periodDays: Number(values.periodDaysText),
      maxRecords: Number(values.maxRecordsText),
      ...(focus ? { focus } : {}),
    },
    scopeType: values.scopeType,
    scopeId: values.scopeId,
  };
}

export function validateTaskReviewForm(values: {
  decision: string;
  conclusion: string;
}): FormErrors {
  const errors: FormErrors = {};
  if (!TASK_REVIEW_DECISIONS.some((option) => option.value === values.decision)) {
    errors.decision = "Choose a review decision.";
  }
  const conclusion = values.conclusion.trim();
  if (!conclusion) errors.conclusion = "Explain the basis for your review decision.";
  else if (conclusion.length > 5_000) {
    errors.conclusion = "Conclusion must be 5,000 characters or fewer.";
  }
  return errors;
}

export function scopeNodeOptions(nodes: readonly NodeChoice[]): NodeChoice[] {
  return [...nodes];
}

export function formatCostRate(value: unknown): string {
  return `${formatUsd(value)} / 1M tokens`;
}

export function modelSummaryLine(row: JsonRecord): string {
  const capabilities = Array.isArray(row.capabilities)
    ? row.capabilities.map((entry) => capabilityLabel(entry)).join(", ")
    : "No capabilities";
  return `${capabilities} · context ${formatTokenCount(row.contextWindowTokens)} · output ${formatTokenCount(row.maxOutputTokens)} tokens`;
}

export function connectionStatusLabel(value: unknown): string {
  const key = String(value ?? "").trim();
  if (key === "active") return "Active";
  if (key === "revoked") return "Revoked";
  return key || "Unknown";
}

export function modelStatusLabel(value: unknown): string {
  const key = String(value ?? "").trim();
  if (key === "active") return "Active";
  if (key === "archived") return "Archived";
  return key || "Unknown";
}

export function friendlyInfrastructureError(status: number, body: unknown): string {
  const record =
    typeof body === "object" && body !== null
      ? (body as { code?: unknown; message?: unknown })
      : {};
  const code = typeof record.code === "string" ? record.code : "";
  const message = typeof record.message === "string" ? record.message : "";
  if (status === 401 || code === "unauthenticated" || code === "session_expired") {
    return "Your session has ended. Sign in again; nothing was saved.";
  }
  if (status === 403 || code === "permission_denied") {
    if (message.includes("not available through the proxy")) {
      return "This update is not enabled through the web app yet. Nothing was saved; ask an operator to deploy the latest web build or use the API directly.";
    }
    return "You do not have permission to do this at the selected level. Nothing was saved.";
  }
  if (
    code === "ai_credential_key_not_configured" ||
    code === "ai_credential_key_version_unavailable"
  ) {
    return "Server-side credential encryption is not configured for the active key version. Nothing was saved. Ask an operator to configure the AI credential key before adding credentials.";
  }
  if (code === "ai_idempotency_conflict") {
    return "This request key was already used for a different task request. Submit the form again to create a new request.";
  }
  if (code === "ai_usage_budget_reached") {
    return "This month's AI usage budget for this level has been reached. Ask an administrator to review the budget before starting new analyses.";
  }
  if (code === "ai_budget_exists") {
    return "This level already has an active AI usage budget. Update or archive it instead.";
  }
  if (code === "ai_finding_already_submitted") {
    return "This finding has already been sent to Workflow.";
  }
  if (code === "ai_schedule_slot_already_queued") {
    return "This schedule slot has already been queued. Nothing was duplicated.";
  }
  if (code === "ai_task_already_reviewed") {
    return "This AI output already has a human review recorded.";
  }
  if (code === "ai_task_not_found") {
    return "That task run was not found, or you cannot view it at this level.";
  }
  if (code === "ai_task_scope_unsupported" || code === "ai_task_unknown") {
    return "That analysis task is not available at the selected level. Choose another level or task; nothing was queued.";
  }
  if (code === "ai_provider_allowlist_active_models") {
    return "This connection could not be saved because an active executable model still uses a provider model id removed from the allowlist. Archive that model first, or apply the latest database update so removed ids are archived automatically when you save. Nothing was saved.";
  }
  if (code === "ai_configuration_invalid" || code === "ai_task_request_invalid" || status === 400) {
    return message
      ? `The request was not accepted: ${message} Nothing was saved.`
      : "Some details were not accepted. Check the fields and try again; nothing was saved.";
  }
  if (code === "ai_record_conflict" || status === 409) {
    return "A record with those details already exists. Nothing was duplicated.";
  }
  if (code === "database_session_failed") {
    return "The server could not save this change because of a database error. Nothing was saved; try again after the latest database migration is applied, or ask an operator to check API logs.";
  }
  if (status === 503 || code === "service_unavailable") {
    return "BOMI is temporarily unavailable. Nothing was saved; your entries are still here.";
  }
  return "The request could not be completed. Nothing was saved; your entries are still here.";
}
