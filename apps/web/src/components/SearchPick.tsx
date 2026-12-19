"use client";

import { useMemo, useState } from "react";
import type { EntityOption } from "../lib/entity-options";

export function SearchPick({
  label,
  value,
  onChange,
  options,
  placeholder,
  required,
  testId,
}: {
  label: string;
  value: string;
  onChange: (id: string) => void;
  options: EntityOption[];
  placeholder?: string;
  required?: boolean;
  testId?: string;
}) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options.slice(0, 40);
    return options
      .filter(
        (o) =>
          o.label.toLowerCase().includes(q) ||
          o.id.toLowerCase().includes(q) ||
          (o.detail?.toLowerCase().includes(q) ?? false),
      )
      .slice(0, 40);
  }, [options, query]);
  const current = options.find((o) => o.id === value);
  return (
    <div data-testid={testId}>
      <span className="block text-sm font-medium">
        {label}
        {required ? " *" : ""}
      </span>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={placeholder}
        className="mt-1 w-full rounded-md border border-[var(--bomi-border)] px-3 py-2 text-sm"
        aria-autocomplete="list"
        aria-label={label}
      />
      {current ? (
        <p className="mt-1 text-sm text-[var(--bomi-good)]">Selected: {current.label}</p>
      ) : null}
      <ul
        className="mt-2 max-h-36 overflow-y-auto rounded-md border border-[var(--bomi-border)]"
        role="listbox"
        aria-label={label}
      >
        {filtered.length === 0 ? (
          <li className="px-3 py-2 text-sm text-[var(--bomi-text-muted)]">No matches.</li>
        ) : (
          filtered.map((opt) => (
            <li key={opt.id}>
              <button
                type="button"
                role="option"
                aria-selected={value === opt.id}
                aria-disabled={opt.disabled === true}
                disabled={opt.disabled === true}
                onClick={() => {
                  if (opt.disabled) return;
                  onChange(opt.id);
                  setQuery(opt.label);
                }}
                className={`w-full px-3 py-2 text-left text-sm ${
                  opt.disabled
                    ? "cursor-not-allowed opacity-60"
                    : "hover:bg-[var(--bomi-surface)]"
                } ${value === opt.id ? "bg-[var(--bomi-surface)] font-medium" : ""}`}
              >
                {opt.label}
                {opt.detail ? (
                  <span className="ml-2 text-xs text-[var(--bomi-text-muted)]">{opt.detail}</span>
                ) : null}
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
