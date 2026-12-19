"use client";

import { useMemo, useState } from "react";
import type { EntityOption } from "../lib/entity-options";

export function EntityPicker({
  id,
  name,
  label,
  required,
  options,
  help,
  defaultValue,
  onValueChange,
}: {
  id: string;
  name: string;
  label: string;
  required?: boolean;
  options: readonly EntityOption[];
  help?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(defaultValue ?? "");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options.slice(0, 50);
    return options
      .filter(
        (o) =>
          o.label.toLowerCase().includes(q) ||
          o.id.toLowerCase().includes(q) ||
          (o.detail?.toLowerCase().includes(q) ?? false),
      )
      .slice(0, 50);
  }, [options, query]);

  const current = options.find((o) => o.id === selected);

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
        {required ? " *" : ""}
      </label>
      <input type="hidden" name={name} value={selected} required={required} />
      <input
        id={id}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search by name…"
        autoComplete="off"
        className="mt-1 w-full rounded-md border border-[var(--bomi-border)] px-3 py-2 text-sm"
        aria-describedby={help ? `${id}-help` : undefined}
      />
      {current ? (
        <p className="mt-1 text-sm text-[var(--bomi-good)]">
          Selected: <strong>{current.label}</strong>
          {current.detail ? ` – ${current.detail}` : ""}
        </p>
      ) : (
        <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">Choose a record from the list.</p>
      )}
      <ul
        className="mt-2 max-h-40 overflow-y-auto rounded-md border border-[var(--bomi-border)]"
        role="listbox"
        aria-label={`${label} options`}
      >
        {filtered.length === 0 ? (
          <li className="px-3 py-2 text-sm text-[var(--bomi-text-muted)]">No matches.</li>
        ) : (
          filtered.map((opt) => (
            <li key={opt.id}>
              <button
                type="button"
                role="option"
                aria-selected={selected === opt.id}
                aria-disabled={opt.disabled === true}
                disabled={opt.disabled === true}
                onClick={() => {
                  if (opt.disabled) return;
                  setSelected(opt.id);
                  setQuery(opt.label);
                  onValueChange?.(opt.id);
                }}
                className={`w-full px-3 py-2 text-left text-sm ${
                  opt.disabled
                    ? "cursor-not-allowed opacity-60"
                    : "hover:bg-[var(--bomi-surface)]"
                } ${selected === opt.id ? "bg-[var(--bomi-surface)] font-medium" : ""}`}
              >
                <span>{opt.label}</span>
                {opt.detail ? (
                  <span className="ml-2 text-xs text-[var(--bomi-text-muted)]">{opt.detail}</span>
                ) : null}
              </button>
            </li>
          ))
        )}
      </ul>
      {help ? (
        <p id={`${id}-help`} className="mt-1 text-xs text-[var(--bomi-text-muted)]">
          {help}
        </p>
      ) : null}
    </div>
  );
}