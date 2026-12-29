"use client";

import { useCallback, useEffect, useState } from "react";
import type { EntityOption } from "../../lib/entity-options";
import {
  inventoryItemsToOptions,
  locationsToOptions,
  procurementPurchaseOrdersToOptions,
  suppliersToOptions,
} from "../../lib/entity-options";
import type { JsonRecord } from "../../lib/records";

type ListKind = "procurement-suppliers" | "inventory-items" | "inventory-locations" | "procurement-purchase-orders";

const pathByKind: Record<ListKind, string> = {
  "procurement-suppliers": "/api/bomi/operational/procurement/suppliers",
  "inventory-items": "/api/bomi/operational/inventory/items",
  "inventory-locations": "/api/bomi/operational/inventory/locations",
  "procurement-purchase-orders": "/api/bomi/operational/procurement/purchase-order-documents",
};

function toOptions(kind: ListKind, rows: JsonRecord[]): EntityOption[] {
  if (kind === "procurement-suppliers") return suppliersToOptions(rows);
  if (kind === "inventory-items") return inventoryItemsToOptions(rows);
  if (kind === "inventory-locations") return locationsToOptions(rows);
  return procurementPurchaseOrdersToOptions(rows);
}

export function FormEntitySelect({
  label,
  listKind,
  scopeType,
  scopeId,
  value,
  disabled,
  required,
  onChange,
  help,
}: {
  label: string;
  listKind: ListKind;
  scopeType: string;
  scopeId: string;
  value: string;
  disabled?: boolean;
  required?: boolean;
  onChange: (id: string, option: EntityOption | null) => void;
  help?: string;
}) {
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<EntityOption[]>([]);
  const [selectedLabel, setSelectedLabel] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchOptions = useCallback(
    async (q: string) => {
      if (!scopeType || !scopeId) return;
      setLoading(true);
      setError("");
      const params = new URLSearchParams({ scopeType, scopeId, limit: "50", offset: "0" });
      if (q.trim()) params.set("q", q.trim());
      try {
        const res = await fetch(`${pathByKind[listKind]}?${params}`, { credentials: "same-origin" });
        const body = (await res.json()) as JsonRecord[] | { message?: string };
        if (!res.ok) {
          setError("Records could not be loaded.");
          setOptions([]);
          return;
        }
        const rows = Array.isArray(body) ? body : [];
        const mapped = toOptions(listKind, rows);
        setOptions(mapped);
        if (value) {
          const match = mapped.find((o) => o.id === value);
          if (match) setSelectedLabel(match.label);
        }
      } catch {
        setError("Records could not be loaded.");
        setOptions([]);
      } finally {
        setLoading(false);
      }
    },
    [listKind, scopeId, scopeType, value],
  );

  useEffect(() => {
    const timer = setTimeout(() => void fetchOptions(query), 250);
    return () => clearTimeout(timer);
  }, [fetchOptions, query]);

  useEffect(() => {
    if (!value) {
      setSelectedLabel("");
      return;
    }
    const match = options.find((o) => o.id === value);
    if (match) setSelectedLabel(match.label);
  }, [options, value]);

  const current = options.find((o) => o.id === value);

  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-medium">
        {label}
        {required ? (
          <span className="ml-1 text-[var(--bomi-copper)]" aria-hidden="true">
            *
          </span>
        ) : null}
      </span>
      {help ? <p className="text-xs text-[var(--bomi-text-muted)]">{help}</p> : null}
      {value && selectedLabel && !current ? (
        <p className="text-xs text-[var(--bomi-text-muted)]">Selected: {selectedLabel}</p>
      ) : null}
      <input
        type="search"
        value={query}
        disabled={disabled}
        placeholder="Search…"
        onChange={(e) => setQuery(e.target.value)}
        className="bomi-input bomi-focus-ring w-full text-sm"
      />
      {loading ? <p className="text-xs text-[var(--bomi-text-muted)]">Searching…</p> : null}
      {error ? (
        <p role="alert" className="text-xs text-red-800">
          {error}
        </p>
      ) : null}
      {value && current ? (
        <p className="text-xs font-medium text-[var(--bomi-good)]">Selected: {current.label}</p>
      ) : null}
      <ul className="max-h-36 overflow-y-auto rounded-md border border-[var(--bomi-border)]">
        {options.length === 0 && !loading ? (
          <li className="px-2 py-2 text-xs text-[var(--bomi-text-muted)]">No matches.</li>
        ) : (
          options.map((opt) => (
            <li key={opt.id}>
              <button
                type="button"
                disabled={disabled || opt.disabled}
                onClick={() => {
                  onChange(opt.id, opt);
                  setQuery(opt.label);
                  setSelectedLabel(opt.label);
                }}
                className={`w-full px-2 py-2 text-left text-sm hover:bg-[var(--bomi-surface)] disabled:opacity-50 ${
                  value === opt.id ? "bg-[var(--bomi-surface)] font-medium" : ""
                }`}
              >
                {opt.label}
                {opt.detail ? (
                  <span className="ml-1 text-xs text-[var(--bomi-text-muted)]">{opt.detail}</span>
                ) : null}
              </button>
            </li>
          ))
        )}
      </ul>
      {value && !disabled ? (
        <button
          type="button"
          className="text-left text-xs text-[var(--bomi-warn)] underline"
          onClick={() => {
            onChange("", null);
            setQuery("");
            setSelectedLabel("");
          }}
        >
          Clear selection
        </button>
      ) : null}
    </div>
  );
}