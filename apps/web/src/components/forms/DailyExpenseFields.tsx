"use client";

import { useEffect, useMemo, useState } from "react";
import {
  dailyExpenseColumns,
  dailyExpenseTotal,
  dailyLineTotal,
  isDailyExpenseRowPaid,
  lineRows,
  type DailyExpenseColumn,
  type FormData,
  type FormSchema,
} from "../../lib/forms-schema";

const inputClass = "bomi-input bomi-focus-ring w-full";

function newRowId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `row-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function text(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

export function DailyExpenseFields({
  schema,
  data,
  onChange,
  disabled = false,
}: {
  schema: FormSchema;
  data: FormData;
  onChange: (next: FormData) => void;
  disabled?: boolean;
}) {
  const columns = useMemo(() => dailyExpenseColumns(schema, data), [schema, data]);
  const [editingHeadings, setEditingHeadings] = useState(false);
  const rows = lineRows(data, "items");
  const total = dailyExpenseTotal(data);
  const paidCount = rows.filter(isDailyExpenseRowPaid).length;

  useEffect(() => {
    if (rows.some((row) => !row.id)) {
      const normalised = rows.map((row) => (row.id ? row : { ...row, id: newRowId() }));
      onChange({ ...data, items: normalised });
    }
  }, [data, onChange, rows]);

  function setHeader(key: string, value: string) {
    onChange({ ...data, [key]: value });
  }

  function commitRows(nextRows: FormData[]) {
    const totalValue =
      Math.round(nextRows.reduce((sum, row) => sum + (dailyLineTotal(row) ?? 0), 0) * 100) / 100;
    onChange({
      ...data,
      items: nextRows,
      subtotal: totalValue.toFixed(2),
      total: totalValue.toFixed(2),
    });
  }

  function setRow(index: number, key: string, value: string) {
    const next = rows.map((row, rowIndex) => {
      if (rowIndex !== index) return row;
      const ensured = row.id ? row : { ...row, id: newRowId() };
      if (isDailyExpenseRowPaid(ensured)) return ensured;
      const updated = { ...ensured, [key]: value };
      const lineTotal = dailyLineTotal(updated);
      if (lineTotal !== null) return { ...updated, lineTotal: lineTotal.toFixed(2) };
      const withoutTotal = { ...updated };
      delete withoutTotal.lineTotal;
      return withoutTotal;
    });
    commitRows(next);
  }

  function addRow() {
    commitRows([...rows, { id: newRowId(), paid: false }]);
  }

  function removeRow(index: number) {
    if (disabled) return;
    const row = rows[index];
    if (row && isDailyExpenseRowPaid(row)) return;
    commitRows(rows.filter((_, rowIndex) => rowIndex !== index));
  }

  function markPaid(index: number) {
    if (disabled) return;
    const next = rows.map((row, rowIndex) => {
      if (rowIndex !== index) return row;
      if (isDailyExpenseRowPaid(row)) return row;
      return { ...row, id: row.id ?? newRowId(), paid: true, paidAt: new Date().toISOString() };
    });
    commitRows(next);
  }

  function moveColumn(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= columns.length) return;
    const next = [...columns];
    [next[index], next[target]] = [next[target], next[index]];
    onChange({ ...data, __columns: next });
  }

  function renameColumn(key: string, label: string) {
    const next: DailyExpenseColumn[] = columns.map((column) =>
      column.key === key ? { ...column, label } : column,
    );
    onChange({ ...data, __columns: next });
  }

  function resetColumns() {
    const next = { ...data };
    delete next.__columns;
    onChange(next);
  }

  function columnInput(column: DailyExpenseColumn, row: FormData, index: number) {
    const paid = isDailyExpenseRowPaid(row);
    if (column.key === "paid") {
      return (
        <div className="flex flex-col gap-1">
          {paid ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--bomi-good)]/40 bg-[color-mix(in_srgb,var(--bomi-good)_12%,transparent)] px-2 py-1 text-xs font-medium">
              Paid · locked
            </span>
          ) : (
            <button
              type="button"
              onClick={() => markPaid(index)}
              disabled={disabled}
              className="bomi-btn-secondary bomi-focus-ring text-xs disabled:opacity-50"
            >
              Mark paid
            </button>
          )}
          {paid && row.paidAt ? (
            <span className="text-[0.65rem] text-[var(--bomi-text-muted)]">
              {String(row.paidAt).slice(0, 16).replace("T", " ")}
            </span>
          ) : null}
        </div>
      );
    }
    if (column.key === "lineTotal") {
      return <span className="font-medium">{dailyLineTotal(row)?.toFixed(2) ?? "–"}</span>;
    }
    const value = text(row[column.key]);
    const numeric = column.key === "unitPrice" || column.key === "quantity";
    return (
      <input
        className={inputClass}
        type={numeric ? "number" : "text"}
        inputMode={numeric ? "decimal" : undefined}
        step={
          column.key === "unitPrice" ? "0.01" : column.key === "quantity" ? "0.0001" : undefined
        }
        min={numeric ? "0" : undefined}
        value={value}
        disabled={disabled || paid}
        onChange={(event) => setRow(index, column.key, event.target.value)}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-base font-semibold text-[var(--bomi-ink)]">Daily purchase</h3>
          <span className="rounded-full border border-[var(--bomi-border)] px-2 py-0.5 font-mono text-xs">
            {text(data.serial) || "Serial assigned on save"}
          </span>
        </div>
        <p className="mt-1 text-sm text-[var(--bomi-text-muted)]">
          One day only. The purchase date and serial are fixed. A row locks as soon as it is marked
          paid.
        </p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Purchase date
            <input
              className={`${inputClass} bg-[var(--bomi-surface)]`}
              type="date"
              value={text(data.purchaseDate)}
              readOnly
              disabled
            />
          </label>
          <label className="block text-sm font-medium">
            Currency
            <input
              className={inputClass}
              value={text(data.currency)}
              disabled={disabled}
              placeholder="NGN"
              onChange={(event) => setHeader("currency", event.target.value)}
            />
          </label>
          <label className="block text-sm font-medium">
            Shop name
            <input
              className={inputClass}
              value={text(data.shopName)}
              disabled={disabled}
              onChange={(event) => setHeader("shopName", event.target.value)}
            />
          </label>
          <label className="block text-sm font-medium">
            Vendor phone
            <input
              className={inputClass}
              value={text(data.vendorPhone)}
              disabled={disabled}
              inputMode="tel"
              onChange={(event) => setHeader("vendorPhone", event.target.value)}
            />
          </label>
          <label className="block text-sm font-medium sm:col-span-2">
            Shop address
            <textarea
              className={`${inputClass} min-h-20`}
              value={text(data.shopAddress)}
              disabled={disabled}
              onChange={(event) => setHeader("shopAddress", event.target.value)}
            />
          </label>
          <label className="block text-sm font-medium sm:col-span-2">
            Notes
            <textarea
              className={`${inputClass} min-h-20`}
              value={text(data.notes)}
              disabled={disabled}
              onChange={(event) => setHeader("notes", event.target.value)}
            />
          </label>
        </div>
      </section>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-[var(--bomi-ink)]">Items purchased</h3>
          {!disabled ? (
            <button
              type="button"
              onClick={() => setEditingHeadings((current) => !current)}
              className="bomi-btn-secondary bomi-focus-ring text-xs"
            >
              {editingHeadings ? "Done with headings" : "Edit headings"}
            </button>
          ) : null}
        </div>

        {editingHeadings ? (
          <div className="mt-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3">
            <p className="text-xs text-[var(--bomi-text-muted)]">
              Rename a heading or move it left and right. The data stays attached to its column.
            </p>
            <ul className="mt-3 space-y-2">
              {columns.map((column, index) => (
                <li key={column.key} className="flex flex-wrap items-center gap-2">
                  <input
                    className={`${inputClass} max-w-xs`}
                    value={column.label}
                    disabled={disabled || column.key === "lineTotal" || column.key === "paid"}
                    onChange={(event) => renameColumn(column.key, event.target.value)}
                  />
                  <span className="font-mono text-[0.65rem] text-[var(--bomi-text-muted)]">
                    {column.key}
                  </span>
                  <button
                    type="button"
                    className="bomi-btn-secondary bomi-focus-ring px-2 py-1 text-xs"
                    onClick={() => moveColumn(index, -1)}
                    disabled={disabled || index === 0}
                  >
                    Move left
                  </button>
                  <button
                    type="button"
                    className="bomi-btn-secondary bomi-focus-ring px-2 py-1 text-xs"
                    onClick={() => moveColumn(index, 1)}
                    disabled={disabled || index === columns.length - 1}
                  >
                    Move right
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={resetColumns}
              disabled={disabled}
              className="mt-3 text-xs underline"
            >
              Reset headings
            </button>
          </div>
        ) : null}

        <div className="mt-3 hidden overflow-x-auto sm:block">
          <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
            <thead>
              <tr>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className="border-b border-[var(--bomi-border)] px-2 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]"
                  >
                    {column.label}
                  </th>
                ))}
                <th scope="col" className="w-20 border-b border-[var(--bomi-border)] px-2 py-2">
                  <span className="sr-only">Row actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length + 1}
                    className="px-2 py-4 text-sm text-[var(--bomi-text-muted)]"
                  >
                    No items yet. Add the first item purchased today.
                  </td>
                </tr>
              ) : null}
              {rows.map((row, index) => {
                const paid = isDailyExpenseRowPaid(row);
                return (
                  <tr
                    key={text(row.id) || index}
                    className={`align-top ${paid ? "bg-[color-mix(in_srgb,var(--bomi-good)_6%,transparent)]" : ""}`}
                  >
                    {columns.map((column) => (
                      <td key={column.key} className="px-2 py-2">
                        {columnInput(column, row, index)}
                      </td>
                    ))}
                    <td className="px-2 py-2">
                      {!disabled && !paid ? (
                        <button
                          type="button"
                          onClick={() => removeRow(index)}
                          className="text-xs font-medium text-[var(--bomi-warn)] underline"
                        >
                          Remove
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-3 flex flex-col gap-3 sm:hidden">
          {rows.map((row, index) => {
            const paid = isDailyExpenseRowPaid(row);
            return (
              <div
                key={text(row.id) || index}
                className={`rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] p-3 ${
                  paid
                    ? "bg-[color-mix(in_srgb,var(--bomi-good)_8%,transparent)]"
                    : "bg-[var(--bomi-surface)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                    Item {index + 1}
                  </p>
                  {paid ? (
                    <span className="text-xs font-medium text-[var(--bomi-good)]">
                      Paid · locked
                    </span>
                  ) : null}
                </div>
                <div className="mt-2 flex flex-col gap-3">
                  {columns.map((column) => (
                    <label key={column.key} className="block text-sm font-medium">
                      {column.label}
                      <span className="mt-1 block">{columnInput(column, row, index)}</span>
                    </label>
                  ))}
                </div>
                {!disabled && !paid ? (
                  <button
                    type="button"
                    onClick={() => removeRow(index)}
                    className="mt-3 text-xs font-medium text-[var(--bomi-warn)] underline"
                  >
                    Remove item
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>

        {!disabled ? (
          <button
            type="button"
            onClick={addRow}
            className="bomi-btn-secondary bomi-focus-ring mt-3"
          >
            Add item
          </button>
        ) : null}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-4 py-3">
        <div className="text-sm text-[var(--bomi-text-muted)]">
          {rows.length} item{rows.length === 1 ? "" : "s"} · {paidCount} paid and locked
        </div>
        <p className="text-lg font-semibold text-[var(--bomi-ink)]">
          Total: {total.toFixed(2)} {text(data.currency) || "NGN"}
        </p>
      </div>
    </div>
  );
}
