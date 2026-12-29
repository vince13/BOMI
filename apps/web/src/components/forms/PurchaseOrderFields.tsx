"use client";

import { useMemo, type Dispatch, type SetStateAction } from "react";
import {
  deriveTotals,
  isLineItems,
  lineRows,
  moneyValue,
  recalcLineItems,
  type FormData,
  type FormSchema,
} from "../../lib/forms-schema";
import { FormEntitySelect } from "./FormEntitySelect";
import { FormMoneyDisplay, FormMoneyInput } from "./FormMoneyInput";

const inputClass = "bomi-input bomi-focus-ring w-full";

function newRowId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `row-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function text(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

function lineTotal(qty: unknown, unitCost: unknown): number | null {
  const q = moneyValue(qty);
  const u = moneyValue(unitCost);
  if (q === null || u === null || q <= 0) return null;
  return Math.round(q * u * 100) / 100;
}

export function PurchaseOrderFields({
  schema,
  data,
  onChange,
  scopeType,
  scopeId,
  disabled = false,
}: {
  schema: FormSchema;
  data: FormData;
  onChange: Dispatch<SetStateAction<FormData>>;
  scopeType: string;
  scopeId: string;
  disabled?: boolean;
}) {
  const headerSection = schema.sections.find((s) => s.type !== "line_items");
  const lineSection = schema.sections.find((s) => s.type === "line_items");
  const rows = lineRows(data, lineSection?.key ?? "items");
  const totals = useMemo(() => deriveTotals(schema, data), [schema, data]);
  const currency =
    typeof data.currency === "string" && data.currency.trim() ? data.currency.trim() : "NGN";

  function withRecalc(data: FormData): FormData {
    if (!lineSection || !isLineItems(lineSection)) return data;
    const rows = recalcLineItems(lineSection, lineRows(data, lineSection.key));
    return { ...data, [lineSection.key]: rows };
  }

  function patch(next: Partial<FormData>) {
    onChange((prev) => withRecalc({ ...prev, ...next }));
  }

  function setLine(index: number, key: string, value: unknown) {
    onChange((prev) => {
      const keyName = lineSection?.key ?? "items";
      const current = lineRows(prev, keyName);
      const row = { ...(current[index] ?? {}), [key]: value } as FormData;
      if (key === "qty" || key === "unitCost") {
        const lt = lineTotal(row.qty, row.unitCost);
        if (lt !== null) row.lineTotal = lt;
      }
      const nextRows = [...current];
      nextRows[index] = row;
      return withRecalc({ ...prev, [keyName]: nextRows });
    });
  }

  function addLine() {
    const keyName = lineSection?.key ?? "items";
    onChange((prev) =>
      withRecalc({ ...prev, [keyName]: [...lineRows(prev, keyName), { id: newRowId() }] }),
    );
  }

  function removeLine(index: number) {
    const keyName = lineSection?.key ?? "items";
    onChange((prev) =>
      withRecalc({
        ...prev,
        [keyName]: lineRows(prev, keyName).filter((_, i) => i !== index),
      }),
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-4">
        <h3 className="text-base font-semibold">{headerSection?.title ?? "Order"}</h3>
        <FormEntitySelect
          label="Supplier"
          listKind="procurement-suppliers"
          scopeType={scopeType}
          scopeId={scopeId}
          value={text(data.supplierId)}
          disabled={disabled}
          required
          help="Choose an authorised supplier. Free-text names are not posted to procurement."
          onChange={(id, option) =>
            patch({
              supplierId: id,
              supplierName: option?.label ?? "",
              supplier: option?.label ?? text(data.supplier),
            })
          }
        />
        {(headerSection?.fields ?? [])
          .filter((f) => f.key !== "supplier")
          .map((field) => (
            <label key={field.key} className="flex flex-col gap-1 text-sm">
              <span className="font-medium">
                {field.label}
                {field.required ? (
                  <span className="ml-1 text-[var(--bomi-copper)]" aria-hidden="true">
                    *
                  </span>
                ) : null}
              </span>
              {field.type === "textarea" ? (
                <textarea
                  className={`${inputClass} min-h-20`}
                  disabled={disabled}
                  value={text(data[field.key])}
                  onChange={(e) => patch({ [field.key]: e.target.value })}
                />
              ) : (
                <input
                  className={inputClass}
                  type={field.type === "date" ? "date" : field.type === "number" ? "number" : "text"}
                  disabled={disabled}
                  value={text(data[field.key])}
                  onChange={(e) => patch({ [field.key]: e.target.value })}
                />
              )}
            </label>
          ))}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold">{lineSection?.title ?? "Items"}</h3>
          {!disabled ? (
            <button type="button" className="bomi-btn-secondary text-sm" onClick={addLine}>
              Add line
            </button>
          ) : null}
        </div>
        {rows.length === 0 ? (
          <p className="text-sm text-[var(--bomi-text-muted)]">Add at least one line item.</p>
        ) : (
          <div className="flex flex-col gap-6">
            {rows.map((row, index) => (
              <div
                key={text(row.id) || `line-${index}`}
                className="rounded-lg border border-[var(--bomi-border)] p-4"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">Line {index + 1}</span>
                  {!disabled && rows.length > 1 ? (
                    <button
                      type="button"
                      className="text-xs text-[var(--bomi-warn)] underline"
                      onClick={() => removeLine(index)}
                    >
                      Remove
                    </button>
                  ) : null}
                </div>
                <div className="mb-4">
                  <FormEntitySelect
                    label="Stock item"
                    listKind="inventory-items"
                    scopeType={scopeType}
                    scopeId={scopeId}
                    value={text(row.itemId)}
                    disabled={disabled}
                    required
                    onChange={(id, option) => {
                      setLine(index, "itemId", id);
                      if (option?.label) setLine(index, "itemName", option.label);
                      const desc = text(row.description);
                      if (!desc.trim() && option?.label) setLine(index, "description", option.label);
                    }}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(lineSection?.columns ?? []).map((col) => {
                    if (col.key === "description") {
                      return (
                        <label key={col.key} className="flex flex-col gap-1 text-sm sm:col-span-2">
                          <span className="font-medium">{col.label}</span>
                          <input
                            className={inputClass}
                            disabled={disabled}
                            value={text(row[col.key])}
                            onChange={(e) => setLine(index, col.key, e.target.value)}
                          />
                        </label>
                      );
                    }
                    if (col.type === "money") {
                      return (
                        <label key={col.key} className="flex flex-col gap-1 text-sm">
                          <span className="font-medium">{col.label}</span>
                          <FormMoneyInput
                            disabled={disabled}
                            value={row[col.key]}
                            onChange={(v) => setLine(index, col.key, v)}
                          />
                        </label>
                      );
                    }
                    return (
                      <label key={col.key} className="flex flex-col gap-1 text-sm">
                        <span className="font-medium">{col.label}</span>
                        <input
                          className={inputClass}
                          type={col.type === "number" ? "number" : "text"}
                          disabled={disabled}
                          value={text(row[col.key])}
                          onChange={(e) => setLine(index, col.key, e.target.value)}
                        />
                      </label>
                    );
                  })}
                </div>
                <p className="mt-2 text-right text-sm">
                  Line total:{" "}
                  <FormMoneyDisplay value={row.lineTotal} currency={currency} className="inline font-medium" />
                </p>
              </div>
            ))}
          </div>
        )}
        <p className="text-right text-sm font-semibold">
          Order total:{" "}
          <FormMoneyDisplay value={totals.total ?? totals.subtotal} currency={currency} className="inline" />
        </p>
      </section>
    </div>
  );
}