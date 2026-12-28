"use client";

import { useEffect, useMemo, useState } from "react";
import {
  appendToCommaList,
  filterProviderModelSuggestions,
  parseCommaList,
  providerOption,
  providerRecommendedModels,
  type ProviderKey,
  type ProviderModelSuggestion,
} from "../../lib/ai-infrastructure";
import { getBomiJson } from "../../lib/intelligence";
import { describedBy, FieldError, FieldHelp, FieldLabel } from "./FormSupport";

interface SuggestionsPayload {
  recommended?: ProviderModelSuggestion[];
  models?: ProviderModelSuggestion[];
  catalogUrl?: string | null;
  source?: string;
}

function suggestionSearchParams(providerKey: string, query: string): string {
  const params = new URLSearchParams({ providerKey, limit: "30" });
  if (query.trim()) params.set("q", query.trim());
  return params.toString();
}

function matchesNeedle(entry: ProviderModelSuggestion, needle: string): boolean {
  if (!needle) return true;
  const haystack = `${entry.id} ${entry.label} ${entry.detail ?? ""}`.toLowerCase();
  return haystack.includes(needle);
}

export function ProviderModelAllowlistField({
  id,
  value,
  onChange,
  providerKey,
  error,
  helpId,
  errorId,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  providerKey: ProviderKey | string;
  error?: string;
  helpId: string;
  errorId: string;
}) {
  const provider = providerOption(providerKey);
  const catalogUrl = provider?.modelCatalogUrl ?? null;
  const allowlist = useMemo(() => parseCommaList(value), [value]);
  const providerLabel = provider?.label ?? "this provider";

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [remoteCatalog, setRemoteCatalog] = useState<ProviderModelSuggestion[]>([]);
  const [catalogNote, setCatalogNote] = useState<string | null>(null);

  useEffect(() => {
    setSearch("");
    setRemoteCatalog([]);
  }, [providerKey]);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      const result = await getBomiJson(
        `/api/bomi/ai/provider-model-suggestions?${suggestionSearchParams(String(providerKey), search)}`,
      );
      if (cancelled) return;
      setLoading(false);
      if (!result.ok) {
        setCatalogNote(
          `Showing ${providerLabel} starters on this device. Connect to the live catalog when the API is available.`,
        );
        setRemoteCatalog([]);
        return;
      }
      const payload = result.data as SuggestionsPayload;
      const models = Array.isArray(payload.models) ? payload.models : [];
      setRemoteCatalog(models);
      if (payload.source === "catalog") {
        setCatalogNote(
          search.trim()
            ? `Filtering live ${providerLabel} catalog results as you type.`
            : `Live ${providerLabel} catalog is available — type to search all models.`,
        );
      } else if (providerKey === "openai_compatible") {
        setCatalogNote("Enter exact model ids from your endpoint’s documentation.");
      } else {
        setCatalogNote(
          `Showing curated ${providerLabel} models. Open the provider catalog for the full list.`,
        );
      }
    }, search ? 260 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [providerKey, search, providerLabel]);

  const needle = search.trim().toLowerCase();

  const suggestedForProvider = useMemo(() => {
    const picks =
      remoteCatalog.length > 0 && !needle
        ? remoteCatalog.slice(0, 8)
        : providerRecommendedModels(providerKey);
    return picks.filter(
      (entry) => !allowlist.some((key) => key.toLowerCase() === entry.id.toLowerCase()),
    );
  }, [allowlist, needle, providerKey, remoteCatalog]);

  const matchingModels = useMemo(() => {
    const merged = new Map<string, ProviderModelSuggestion>();
    for (const entry of [
      ...filterProviderModelSuggestions(providerKey, search, 30),
      ...remoteCatalog,
    ]) {
      if (!merged.has(entry.id)) merged.set(entry.id, entry);
    }
    return [...merged.values()]
      .filter(
        (entry) =>
          matchesNeedle(entry, needle) &&
          !allowlist.some((key) => key.toLowerCase() === entry.id.toLowerCase()),
      )
      .slice(0, 12);
  }, [allowlist, needle, providerKey, remoteCatalog, search]);

  function addModel(modelId: string) {
    onChange(appendToCommaList(value, modelId));
  }

  return (
    <div className="sm:col-span-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <FieldLabel htmlFor={id} required>
          Allowed provider model ids
        </FieldLabel>
        {catalogUrl ? (
          <a
            href={catalogUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-[var(--bomi-copper)] underline-offset-2 hover:underline"
            data-testid="provider-model-catalog-link"
          >
            Browse full {providerLabel} model list
          </a>
        ) : null}
      </div>
      <FieldHelp id={helpId}>
        Provider model ids for <strong>{providerLabel}</strong> that this connection may call — not
        API secrets. Separate ids with commas or new lines (each id is one model). Pick from
        suggestions below or paste ids from the provider catalog.
      </FieldHelp>

      {allowlist.length > 0 ? (
        <ul
          className="mt-3 flex flex-wrap gap-1.5"
          aria-label="Parsed provider model ids"
          data-testid="provider-model-allowlist-chips"
        >
          {allowlist.map((key) => (
            <li key={key}>
              <span className="inline-flex rounded-full border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] px-2 py-0.5 font-mono text-xs text-[var(--bomi-ink)]">
                {key}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <label className="mt-3 block text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
        Find models for {providerLabel}
      </label>
      <input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={`Search ${providerLabel} models, for example gpt-4.1 or llama`}
        autoComplete="off"
        data-testid="provider-model-suggestions-search"
        className="bomi-input bomi-focus-ring mt-1"
      />
      {catalogNote ? (
        <p
          className="mt-1 text-xs text-[var(--bomi-text-muted)]"
          data-testid="provider-model-suggestions-note"
        >
          {loading ? "Loading suggestions…" : catalogNote}
        </p>
      ) : null}

      {needle && matchingModels.length > 0 ? (
        <SuggestionGroup
          title="Matching models"
          testId="provider-model-suggestions-matches"
          entries={matchingModels}
          onAdd={addModel}
        />
      ) : null}

      {!needle && suggestedForProvider.length > 0 ? (
        <SuggestionGroup
          title={`Suggested for BOMI analysis (${providerLabel})`}
          testId="provider-model-suggestions-recommended"
          entries={suggestedForProvider}
          onAdd={addModel}
        />
      ) : null}

      {!loading && needle && matchingModels.length === 0 ? (
        <p className="mt-2 text-xs text-[var(--bomi-text-muted)]">
          No matching {providerLabel} models. Try another name or add the exact key manually below.
        </p>
      ) : null}

      <textarea
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={3}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(helpId, error && errorId)}
        data-testid={id}
        className={`bomi-input bomi-focus-ring mt-3 ${error ? "border-red-600" : ""}`}
      />
      <FieldError id={errorId} message={error} />
    </div>
  );
}

function SuggestionGroup({
  title,
  testId,
  entries,
  onAdd,
}: {
  title: string;
  testId: string;
  entries: ProviderModelSuggestion[];
  onAdd: (modelId: string) => void;
}) {
  return (
    <div className="mt-3" data-testid={testId}>
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
        {title}
      </p>
      <ul className="mt-2 space-y-2" role="list">
        {entries.slice(0, 8).map((entry) => (
          <li
            key={entry.id}
            className="flex flex-wrap items-start justify-between gap-2 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] px-3 py-2"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--bomi-ink)]">{entry.label}</p>
              <p className="font-mono text-xs text-[var(--bomi-text-muted)]">{entry.id}</p>
              {entry.detail ? (
                <p className="mt-0.5 text-xs leading-snug text-[var(--bomi-text-muted)]">
                  {entry.detail}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              className="bomi-btn-secondary bomi-focus-ring shrink-0 text-xs font-semibold"
              onClick={() => onAdd(entry.id)}
              data-testid={`provider-model-add-${entry.id.replace(/[^a-zA-Z0-9_-]+/g, "_")}`}
            >
              Add
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}