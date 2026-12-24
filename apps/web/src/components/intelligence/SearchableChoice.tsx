"use client";

import { useMemo, useState } from "react";
import type { ChoiceOption } from "../../lib/intelligence";
import { describedBy, FieldError, FieldHelp, FieldLabel } from "./FormSupport";

export function SearchableChoice({
  id,
  label,
  value,
  options,
  onChange,
  help,
  error,
  placeholder = "Search by name…",
  emptyMessage = "No matching options are available.",
  loading = false,
  disabled = false,
  testId,
}: {
  id: string;
  label: string;
  value: string;
  options: readonly ChoiceOption[];
  onChange: (value: string) => void;
  help?: string;
  error?: string;
  placeholder?: string;
  emptyMessage?: string;
  loading?: boolean;
  disabled?: boolean;
  testId?: string;
}) {
  const [query, setQuery] = useState("");
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const listboxId = `${id}-listbox`;

  const selected = useMemo(
    () => options.find((option) => option.id === value) ?? null,
    [options, value],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return options.slice(0, 50);
    return options
      .filter((option) =>
        `${option.label} ${option.detail ?? ""} ${option.searchText ?? ""}`
          .toLowerCase()
          .includes(needle),
      )
      .slice(0, 50);
  }, [options, query]);

  return (
    <div>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {help ? <FieldHelp id={helpId}>{help}</FieldHelp> : null}
      {selected ? (
        <p
          className="mt-2 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-good)]/40 bg-[color-mix(in_srgb,var(--bomi-good)_10%,var(--bomi-surface-raised))] px-3 py-2 text-sm text-[var(--bomi-ink)]"
          data-testid={testId ? `${testId}-selected` : undefined}
          role="status"
        >
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
            Selected
          </span>
          <span className="mt-0.5 block font-medium">{selected.label}</span>
          {selected.detail ? (
            <span className="mt-0.5 block text-xs text-[var(--bomi-text-muted)]">
              {selected.detail}
            </span>
          ) : null}
        </p>
      ) : null}
      {!disabled ? (
        <>
          <input
            id={id}
            type="search"
            role="combobox"
            aria-expanded={filtered.length > 0}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(help && helpId, error && errorId)}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={placeholder}
            autoComplete="off"
            className={`bomi-input bomi-focus-ring mt-2 ${error ? "border-red-600" : ""}`}
            data-testid={testId}
          />
          {loading ? (
            <p role="status" className="mt-2 text-sm text-[var(--bomi-text-muted)]">
              Loading options…
            </p>
          ) : null}
          <ul
            id={listboxId}
            role="listbox"
            aria-label={`${label} options`}
            className="mt-2 max-h-44 overflow-y-auto rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)]"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-2.5 text-sm text-[var(--bomi-text-muted)]">
                {loading ? "Loading options…" : emptyMessage}
              </li>
            ) : (
              filtered.map((option) => {
                const active = option.id === value;
                return (
                  <li key={option.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => onChange(option.id)}
                      className={`flex w-full flex-col items-start px-3 py-2 text-left text-sm transition-colors hover:bg-[var(--bomi-surface)] ${
                        active
                          ? "bg-[color-mix(in_srgb,var(--bomi-copper)_10%,var(--bomi-surface))] font-medium"
                          : ""
                      }`}
                    >
                      <span className="text-[var(--bomi-ink)]">{option.label}</span>
                      {option.detail ? (
                        <span className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">
                          {option.detail}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </>
      ) : null}
      <FieldError id={errorId} message={error} />
    </div>
  );
}
