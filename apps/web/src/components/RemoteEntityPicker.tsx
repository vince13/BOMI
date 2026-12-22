"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { EntityOption } from "../lib/entity-options";
import {
  suppliersToOptions,
  inventoryItemsToOptions,
  ledgerAccountsToOptions,
  productsToOptions,
  menusToOptions,
  serviceOrdersToOptions,
  locationsToOptions,
  genericNameOptions,
  procurementOrdersToOptions,
  procurementReceiptsToOptions,
  financeInvoicesToOptions,
  tasksToOptions,
} from "../lib/entity-options";
import type { JsonRecord } from "../lib/records";

type ListKind =
  | "procurement-suppliers"
  | "inventory-items"
  | "inventory-locations"
  | "finance-ledger-accounts"
  | "fb-products"
  | "fb-menus"
  | "fb-service-orders"
  | "hosp-room-categories"
  | "hosp-rooms"
  | "hosp-guests"
  | "hosp-reservations"
  | "hosp-stays"
  | "cons-projects"
  | "cons-wbs-nodes"
  | "cons-work-packages"
  | "cons-activities"
  | "cons-boq-versions"
  | "cons-project-budgets"
  | "procurement-orders"
  | "procurement-receipts"
  | "workflow-tasks"
  | "finance-invoices";

const pathByKind: Record<ListKind, string> = {
  "procurement-suppliers": "/api/bomi/operational/procurement/suppliers",
  "inventory-items": "/api/bomi/operational/inventory/items",
  "inventory-locations": "/api/bomi/operational/inventory/locations",
  "finance-ledger-accounts": "/api/bomi/operational/finance/ledger-accounts",
  "fb-products": "/api/bomi/operational/fb/products",
  "fb-menus": "/api/bomi/operational/fb/menus",
  "fb-service-orders": "/api/bomi/operational/fb/service-orders",
  "hosp-room-categories": "/api/bomi/operational/hosp/room-categories",
  "hosp-rooms": "/api/bomi/operational/hosp/rooms",
  "hosp-guests": "/api/bomi/operational/hosp/guests",
  "hosp-reservations": "/api/bomi/operational/hosp/reservations",
  "hosp-stays": "/api/bomi/operational/hosp/stays",
  "cons-projects": "/api/bomi/operational/cons/projects",
  "cons-wbs-nodes": "/api/bomi/operational/cons/wbs-nodes",
  "cons-work-packages": "/api/bomi/operational/cons/work-packages",
  "cons-activities": "/api/bomi/operational/cons/activities",
  "cons-boq-versions": "/api/bomi/operational/cons/boq-versions",
  "cons-project-budgets": "/api/bomi/operational/cons/project-budgets",
  "procurement-orders": "/api/bomi/operational/procurement/orders",
  "procurement-receipts": "/api/bomi/operational/procurement/receipts",
  "workflow-tasks": "/api/bomi/workflow/tasks",
  "finance-invoices": "/api/bomi/operational/finance/invoices",
};

function toOptions(kind: ListKind, rows: JsonRecord[]): EntityOption[] {
  if (kind === "procurement-suppliers") return suppliersToOptions(rows);
  if (kind === "inventory-items") return inventoryItemsToOptions(rows);
  if (kind === "inventory-locations") return locationsToOptions(rows);
  if (kind === "fb-products") return productsToOptions(rows);
  if (kind === "fb-menus") return menusToOptions(rows);
  if (kind === "fb-service-orders") return serviceOrdersToOptions(rows);
  if (kind === "hosp-room-categories") return genericNameOptions(rows, "name");
  if (kind === "hosp-rooms")
    return rows.map((row) => ({
      id: String(row.id),
      label: `Room ${String(row.room_number ?? row.id)}`,
      detail: row.occupancy != null ? `Sleeps ${row.occupancy}` : undefined,
    }));
  if (kind === "hosp-guests") return genericNameOptions(rows, "display_name");
  if (kind === "hosp-reservations") return genericNameOptions(rows, "source_label");
  if (kind === "hosp-stays")
    return rows.map((row) => ({
      id: String(row.id),
      label: `Check-in ${String(row.reservation_id ?? row.id).slice(0, 8)}…`,
    }));
  if (kind === "cons-projects")
    return rows.map((row) => ({
      id: String(row.id),
      label: `${String(row.project_code ?? "")} – ${String(row.name ?? row.id)}`,
    }));
  if (kind === "cons-wbs-nodes" || kind === "cons-work-packages")
    return genericNameOptions(rows, "code");
  if (kind === "cons-activities")
    return rows.map((row) => ({
      id: String(row.id),
      label: `${String(row.code ?? "")} – ${String(row.name ?? row.id)}`,
      detail: String(row.progress_method ?? ""),
    }));
  if (kind === "cons-boq-versions")
    return rows.map((row) => ({
      id: String(row.id),
      label: `v${String(row.version_number ?? "")} – ${String(row.title ?? row.id)}`,
    }));
  if (kind === "cons-project-budgets")
    return rows.map((row) => ({
      id: String(row.id),
      label: `Budget v${String(row.version_number ?? "")} (${String(row.currency_code ?? "")})`,
    }));
  if (kind === "procurement-orders") return procurementOrdersToOptions(rows);
  if (kind === "procurement-receipts") return procurementReceiptsToOptions(rows);
  if (kind === "workflow-tasks") return tasksToOptions(rows);
  if (kind === "finance-invoices") return financeInvoicesToOptions(rows);
  return ledgerAccountsToOptions(rows);
}

export function RemoteEntityPicker({
  id,
  name,
  label,
  required,
  listKind,
  scopeType,
  scopeId,
  help,
  onValueChange,
}: {
  id: string;
  name: string;
  label: string;
  required?: boolean;
  listKind: ListKind;
  scopeType: string;
  scopeId: string;
  help?: string;
  onValueChange?: (value: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const [options, setOptions] = useState<EntityOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchOptions = useCallback(
    async (q: string) => {
      if (!scopeType || !scopeId) return;
      setLoading(true);
      setError("");
      const params = new URLSearchParams({
        scopeType,
        scopeId,
        limit: "50",
        offset: "0",
      });
      if (q.trim()) params.set("q", q.trim());
      try {
        const res = await fetch(`${pathByKind[listKind]}?${params.toString()}`, {
          credentials: "same-origin",
        });
        const body = (await res.json()) as JsonRecord[] | { message?: string };
        if (!res.ok) {
          setError(
            typeof body === "object" && body !== null && "message" in body
              ? String((body as { message?: string }).message)
              : "List unavailable.",
          );
          setOptions([]);
          return;
        }
        setOptions(toOptions(listKind, Array.isArray(body) ? body : []));
      } catch {
        setError("Could not load records.");
        setOptions([]);
      } finally {
        setLoading(false);
      }
    },
    [listKind, scopeId, scopeType],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchOptions(query);
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchOptions, query]);

  const current = useMemo(() => options.find((o) => o.id === selected), [options, selected]);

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
        placeholder="Search by name or code…"
        autoComplete="off"
        className="mt-1 w-full rounded-md border border-[var(--bomi-border)] px-3 py-2 text-sm"
        data-testid={`remote-picker-${name}`}
      />
      {help ? (
        <p id={`${id}-help`} className="mt-1 text-xs text-[var(--bomi-text-muted)]">
          {help}
        </p>
      ) : null}
      {loading ? (
        <p role="status" className="mt-1 text-sm text-[var(--bomi-text-muted)]">
          Searching…
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-1 text-sm text-red-800">
          {error}
        </p>
      ) : null}
      {current ? (
        <p className="mt-1 text-sm text-[var(--bomi-good)]">
          Selected: <strong>{current.label}</strong>
        </p>
      ) : null}
      <ul
        className="mt-2 max-h-40 overflow-y-auto rounded-md border border-[var(--bomi-border)]"
        role="listbox"
        aria-label={`${label} options`}
      >
        {options.length === 0 && !loading ? (
          <li className="px-3 py-2 text-sm text-[var(--bomi-text-muted)]">No matches.</li>
        ) : (
          options.map((opt) => (
            <li key={opt.id}>
              <button
                type="button"
                role="option"
                aria-selected={selected === opt.id}
                onClick={() => {
                  setSelected(opt.id);
                  setQuery(opt.label);
                  onValueChange?.(opt.id);
                }}
                className={`w-full px-3 py-2 text-left text-sm hover:bg-[var(--bomi-surface)] ${
                  selected === opt.id ? "bg-[var(--bomi-surface)] font-medium" : ""
                }`}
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