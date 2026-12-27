import {
  AI_PROVIDER_MODEL_CATALOG_URLS,
  AI_RECOMMENDED_MODEL_SUGGESTIONS,
  type AiProviderKey,
  type AiProviderModelSuggestionsQuery,
} from "@bomi/validation";

export interface ProviderModelSuggestion {
  id: string;
  label: string;
  detail?: string;
}

export interface ProviderModelSuggestionsResponse {
  providerKey: AiProviderKey;
  catalogUrl: string | null;
  recommended: readonly ProviderModelSuggestion[];
  models: ProviderModelSuggestion[];
  source: "catalog" | "curated_only";
}

const OPENROUTER_MODELS_URL = "https://openrouter.ai/api/v1/models";
const CATALOG_CACHE_MS = 15 * 60 * 1000;

let openRouterCache: { fetchedAt: number; models: ProviderModelSuggestion[] } | null = null;

function normalizeNeedle(value: string): string {
  return value.trim().toLowerCase();
}

function matchesQuery(suggestion: ProviderModelSuggestion, needle: string): boolean {
  if (!needle) return true;
  const haystack = `${suggestion.id} ${suggestion.label} ${suggestion.detail ?? ""}`.toLowerCase();
  return haystack.includes(needle);
}

function rankSuggestions(
  suggestions: ProviderModelSuggestion[],
  needle: string,
  limit: number,
): ProviderModelSuggestion[] {
  const ranked = needle
    ? suggestions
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
        .sort((left, right) => right.score - left.score || left.entry.id.localeCompare(right.entry.id))
        .map((row) => row.entry)
    : suggestions;
  return ranked.slice(0, limit);
}

async function loadOpenRouterCatalog(): Promise<ProviderModelSuggestion[]> {
  const now = Date.now();
  if (openRouterCache && now - openRouterCache.fetchedAt < CATALOG_CACHE_MS) {
    return openRouterCache.models;
  }
  const response = await fetch(OPENROUTER_MODELS_URL, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    throw new Error(`openrouter_catalog_http_${response.status}`);
  }
  const payload = (await response.json()) as {
    data?: Array<{ id?: string; name?: string; description?: string }>;
  };
  const models = (payload.data ?? [])
    .map((row) => {
      const id = String(row.id ?? "").trim();
      if (!id) return null;
      const name = String(row.name ?? "").trim();
      const description = String(row.description ?? "").trim();
      const suggestion: ProviderModelSuggestion = {
        id,
        label: name || id,
        ...(description ? { detail: description.slice(0, 240) } : {}),
      };
      return suggestion;
    })
    .filter((entry): entry is ProviderModelSuggestion => entry !== null);
  openRouterCache = { fetchedAt: now, models };
  return models;
}

function groqCatalog(): ProviderModelSuggestion[] {
  return AI_RECOMMENDED_MODEL_SUGGESTIONS.groq.map((entry) => ({ ...entry }));
}

export async function listProviderModelSuggestions(
  query: AiProviderModelSuggestionsQuery,
): Promise<ProviderModelSuggestionsResponse> {
  const providerKey = query.providerKey;
  const needle = normalizeNeedle(query.q ?? "");
  const limit = query.limit;
  const recommended = AI_RECOMMENDED_MODEL_SUGGESTIONS[providerKey].map((entry) => ({ ...entry }));
  const catalogUrl = AI_PROVIDER_MODEL_CATALOG_URLS[providerKey];

  if (providerKey === "openai_compatible") {
    return {
      providerKey,
      catalogUrl,
      recommended,
      models: rankSuggestions(recommended, needle, limit),
      source: "curated_only",
    };
  }

  if (providerKey === "groq") {
    const catalog = groqCatalog();
    return {
      providerKey,
      catalogUrl,
      recommended,
      models: rankSuggestions(catalog, needle, limit),
      source: "curated_only",
    };
  }

  try {
    const catalog = await loadOpenRouterCatalog();
    const merged = new Map<string, ProviderModelSuggestion>();
    for (const entry of [...recommended, ...catalog]) {
      if (!merged.has(entry.id)) merged.set(entry.id, entry);
    }
    return {
      providerKey,
      catalogUrl,
      recommended,
      models: rankSuggestions([...merged.values()], needle, limit),
      source: "catalog",
    };
  } catch {
    return {
      providerKey,
      catalogUrl,
      recommended,
      models: rankSuggestions(recommended, needle, limit),
      source: "curated_only",
    };
  }
}

/** Test helper — resets in-process OpenRouter cache between cases. */
export function resetProviderModelSuggestionsCacheForTests(): void {
  openRouterCache = null;
}