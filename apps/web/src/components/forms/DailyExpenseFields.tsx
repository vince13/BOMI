"use client";

import {
  Fragment,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { dailyExpenseMarkPaidGaps } from "../../lib/form-submit-readiness";
import {
  dailyExpenseColumns,
  dailyExpenseRowInItemizedMode,
  dailyExpenseTotal,
  dailyLineTotal,
  expenseVendorMode,
  isDailyExpenseRowPaid,
  lineRows,
  normalizeDailyExpenseParentRow,
  type DailyExpenseColumn,
  type ExpenseVendor,
  type FormData,
  type FormSchema,
  type VendorProcurementPromotionScope,
} from "../../lib/forms-schema";
import { DailyExpenseBreakdownPanel } from "./DailyExpenseBreakdownPanel";
import {
  clampToWordLimit,
  DAILY_EXPENSE_DESCRIPTION_MAX_WORDS,
  formatFormAmount,
  wordCount,
} from "../../lib/form-display";
import { FormMoneyDisplay, FormMoneyInput } from "./FormMoneyInput";
import { VendorControl, type VendorValue } from "./VendorControl";

const inputClass = "bomi-input bomi-focus-ring w-full";
const descriptionClass = `${inputClass} min-h-[2.75rem] resize-y leading-snug`;

function dailyExpenseColumnClass(key: string): string {
  if (key === "description") return "min-w-[9rem] max-w-[14rem]";
  if (key === "unitPrice" || key === "lineTotal") return "w-[7.5rem] text-right";
  if (key === "quantity") return "w-[5.5rem] text-right";
  if (key === "transactionNumber") return "min-w-[8rem]";
  if (key === "paid") return "w-[7.25rem] whitespace-nowrap";
  return "";
}

function newRowId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `row-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function text(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

function localDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function DailyExpenseFields({
  schema,
  data,
  onChange,
  vendors,
  disabled = false,
  persistVendors = true,
  allowMarkPaid = true,
  allowEditHeadings = true,
  onPersistHint,
  promotionScopes = [],
}: {
  schema: FormSchema;
  data: FormData;
  onChange: Dispatch<SetStateAction<FormData>>;
  vendors: readonly ExpenseVendor[];
  disabled?: boolean;
  persistVendors?: boolean;
  allowMarkPaid?: boolean;
  allowEditHeadings?: boolean;
  /** Fired after a change that should be persisted soon (e.g. mark paid). */
  onPersistHint?: () => void;
  promotionScopes?: readonly VendorProcurementPromotionScope[];
}) {
  const columns = useMemo(() => dailyExpenseColumns(schema, data), [schema, data]);
  const [editingHeadings, setEditingHeadings] = useState(false);
  const [markPaidError, setMarkPaidError] = useState("");
  const [vendorList, setVendorList] = useState<ExpenseVendor[]>([...vendors]);
  const [collapsedItemized, setCollapsedItemized] = useState<Set<string>>(() => new Set());
  const rows = lineRows(data, "items");
  const total = dailyExpenseTotal(data);
  const paidCount = rows.filter(isDailyExpenseRowPaid).length;
  const vendorMode = expenseVendorMode(data);
  const perLineVendor = vendorMode === "per_line";

  useEffect(() => {
    setVendorList([...vendors]);
  }, [vendors]);

  const rowsMissingIds = rows.some((row) => !row.id);
  useEffect(() => {
    if (!rowsMissingIds) return;
    onChange((prev) => {
      const items = lineRows(prev, "items");
      if (!items.some((row) => !row.id)) return prev;
      return {
        ...prev,
        items: items.map((row) => (row.id ? row : { ...row, id: newRowId() })),
      };
    });
  }, [onChange, rowsMissingIds]);

  function setHeader(key: string, value: string) {
    onChange((prev) => ({ ...prev, [key]: value }));
  }

  function rememberVendor(vendor: ExpenseVendor) {
    setVendorList((current) => {
      const next = current.filter((item) => item.id !== vendor.id);
      next.push(vendor);
      return next.sort((left, right) => left.name.localeCompare(right.name));
    });
  }

  function singleVendor(): VendorValue {
    return {
      vendorId: typeof data.vendorId === "string" ? data.vendorId : null,
      name: text(data.shopName || data.vendorName),
      address: text(data.shopAddress || data.vendorAddress),
      phone: text(data.vendorPhone),
      accountNumber: text(data.vendorAccountNumber),
      bank: text(data.vendorBank),
    };
  }

  function setSingleVendor(value: VendorValue) {
    onChange((prev) => ({
      ...prev,
      vendorMode: "single",
      vendorId: value.vendorId,
      vendorName: value.name,
      shopName: value.name,
      shopAddress: value.address,
      vendorPhone: value.phone,
      vendorAccountNumber: value.accountNumber,
      vendorBank: value.bank,
    }));
  }

  function rowVendor(row: FormData): VendorValue {
    return {
      vendorId: typeof row.vendorId === "string" ? row.vendorId : null,
      name: text(row.vendorName),
      address: text(row.vendorAddress),
      phone: text(row.vendorPhone),
      accountNumber: text(row.vendorAccountNumber),
      bank: text(row.vendorBank),
    };
  }

  function setRowVendor(index: number, value: VendorValue) {
    updateItems((items) => {
      const row = items[index];
      if (!row || isDailyExpenseRowPaid(row)) return null;
      return items.map((current, rowIndex) =>
        rowIndex === index
          ? {
              ...current,
              vendorId: value.vendorId,
              vendorName: value.name,
              vendorAddress: value.address,
              vendorPhone: value.phone,
              vendorAccountNumber: value.accountNumber,
              vendorBank: value.bank,
            }
          : current,
      );
    });
  }

  function setVendorMode(mode: "single" | "per_line") {
    onChange((prev) => ({
      ...prev,
      vendorMode: mode,
      vendorId: mode === "single" ? (prev.vendorId ?? null) : prev.vendorId,
    }));
  }

  function normalizeParentRow(row: FormData): FormData {
    return normalizeDailyExpenseParentRow(row as Record<string, unknown>) as FormData;
  }

  function updateItems(mutator: (items: FormData[]) => FormData[] | null) {
    onChange((prev) => {
      const items = lineRows(prev, "items");
      const next = mutator(items);
      if (next === null) return prev;
      const normalized = next.map((row) => normalizeParentRow(row));
      const totalValue =
        Math.round(
          normalized.reduce((sum, row) => sum + (dailyLineTotal(row) ?? 0), 0) * 100,
        ) / 100;
      return {
        ...prev,
        items: normalized,
        subtotal: totalValue.toFixed(2),
        total: totalValue.toFixed(2),
      };
    });
  }

  function rowCollapseKey(row: FormData, index: number): string {
    return text(row.id) || `line-${index}`;
  }

  function setBreakdownLines(parentIndex: number, lines: FormData[]) {
    updateItems((items) =>
      items.map((row, rowIndex) => {
        if (rowIndex !== parentIndex) return row;
        if (lines.length === 0) {
          const record = { ...row } as Record<string, unknown>;
          delete record.breakdown;
          return record as FormData;
        }
        return { ...row, breakdown: lines };
      }),
    );
    onPersistHint?.();
  }

  function startItemization(parentIndex: number) {
    if (disabled) return;
    const row = rows[parentIndex];
    if (!row || isDailyExpenseRowPaid(row)) return;
    const key = rowCollapseKey(row, parentIndex);
    setCollapsedItemized((current) => {
      const next = new Set(current);
      next.delete(key);
      return next;
    });
    updateItems((items) =>
      items.map((r, i) => (i === parentIndex ? { ...r, breakdown: [] } : r)),
    );
  }

  function useSimpleLine(parentIndex: number) {
    if (disabled) return;
    updateItems((items) =>
      items.map((row, rowIndex) => {
        if (rowIndex !== parentIndex) return row;
        const record = { ...row } as Record<string, unknown>;
        delete record.breakdown;
        return record as FormData;
      }),
    );
  }

  function toggleItemizedCollapsed(key: string) {
    setCollapsedItemized((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function setRow(index: number, key: string, value: string) {
    updateItems((items) =>
      items.map((row, rowIndex) => {
        if (rowIndex !== index) return row;
        const ensured = row.id ? row : { ...row, id: newRowId() };
        if (isDailyExpenseRowPaid(ensured)) return ensured;
        const updated = { ...ensured, [key]: value };
        const lineTotal = dailyLineTotal(updated);
        if (lineTotal !== null) return { ...updated, lineTotal: lineTotal.toFixed(2) };
        const withoutTotal = { ...updated };
        delete withoutTotal.lineTotal;
        return withoutTotal;
      }),
    );
  }

  function addRow() {
    updateItems((items) => [...items, { id: newRowId(), paid: false }]);
  }

  function removeRow(index: number) {
    if (disabled) return;
    updateItems((items) => {
      const row = items[index];
      if (row && isDailyExpenseRowPaid(row)) return null;
      return items.filter((_, rowIndex) => rowIndex !== index);
    });
  }

  function markPaid(index: number) {
    if (disabled) return;
    const row = rows[index];
    if (!row || isDailyExpenseRowPaid(row)) return;
    const gaps = dailyExpenseMarkPaidGaps(data, row, index);
    if (gaps.length > 0) {
      setMarkPaidError(gaps[0] ?? "Complete required fields before marking paid.");
      return;
    }
    const reference = text(row.transactionNumber).trim();
    setMarkPaidError("");
    onChange((prev) => {
      const items = lineRows(prev, "items");
      const next = items.map((current, rowIndex) => {
        if (rowIndex !== index) return current;
        return {
          ...current,
          id: current.id ?? newRowId(),
          transactionNumber: reference,
          paid: true,
          paidAt: new Date().toISOString(),
        };
      });
      const totalValue =
        Math.round(next.reduce((sum, r) => sum + (dailyLineTotal(r) ?? 0), 0) * 100) / 100;
      return {
        ...prev,
        items: next,
        subtotal: totalValue.toFixed(2),
        total: totalValue.toFixed(2),
      };
    });
    onPersistHint?.();
  }

  function unmarkPaid(index: number) {
    if (disabled || !allowMarkPaid) return;
    const row = rows[index];
    if (!row || !isDailyExpenseRowPaid(row)) return;
    setMarkPaidError("");
    onChange((prev) => {
      const items = lineRows(prev, "items").map((current, rowIndex) => {
        if (rowIndex !== index) return current;
        const unlocked: Record<string, unknown> = { ...current, paid: false };
        delete unlocked.paidAt;
        return unlocked;
      });
      return { ...prev, items };
    });
    onPersistHint?.();
  }

  function moveColumn(index: number, direction: -1 | 1) {
    onChange((prev) => {
      const cols = dailyExpenseColumns(schema, prev);
      const target = index + direction;
      if (target < 0 || target >= cols.length) return prev;
      const next = [...cols];
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, __columns: next };
    });
  }

  function renameColumn(key: string, label: string) {
    onChange((prev) => {
      const cols = dailyExpenseColumns(schema, prev);
      const next: DailyExpenseColumn[] = cols.map((column) =>
        column.key === key ? { ...column, label } : column,
      );
      return { ...prev, __columns: next };
    });
  }

  function resetColumns() {
    onChange((prev) => {
      const next = { ...prev };
      delete next.__columns;
      return next;
    });
  }

  const currencyCode = text(data.currency) || "NGN";

  function columnRequired(column: DailyExpenseColumn, row: FormData): boolean {
    const itemized = dailyExpenseRowInItemizedMode(row as Record<string, unknown>);
    if (itemized && (column.key === "quantity" || column.key === "unitPrice")) return false;
    if (itemized && column.key === "description") return false;
    return ["description", "quantity", "unitPrice"].includes(column.key);
  }

  function columnInput(column: DailyExpenseColumn, row: FormData, index: number) {
    const paid = isDailyExpenseRowPaid(row);
    const itemized = dailyExpenseRowInItemizedMode(row as Record<string, unknown>);
    const cellValue = text(row[column.key]);
    if (itemized && (column.key === "quantity" || column.key === "unitPrice")) {
      return (
        <span className="block text-center text-xs text-[var(--bomi-text-muted)]" title="Set on itemized lines below">
          —
        </span>
      );
    }
    if (column.key === "description") {
      const words = wordCount(cellValue);
      return (
        <div className="space-y-1">
          <textarea
            className={descriptionClass}
            rows={itemized ? 1 : 2}
            value={cellValue}
            disabled={disabled || paid}
            maxLength={2000}
            placeholder={
              itemized ? "General note (optional)" : "What was purchased"
            }
            onChange={(event) => {
              const next = clampToWordLimit(event.target.value, DAILY_EXPENSE_DESCRIPTION_MAX_WORDS);
              setRow(index, column.key, next);
            }}
          />
          {!paid && words > 0 ? (
            <p className="text-[0.65rem] tabular-nums text-[var(--bomi-text-muted)]">
              {words}/{DAILY_EXPENSE_DESCRIPTION_MAX_WORDS} words
            </p>
          ) : null}
        </div>
      );
    }
    if (column.key === "transactionNumber") {
      return (
        <input
          className={inputClass}
          value={cellValue}
          disabled={disabled || paid}
          placeholder={paid ? "—" : "Required when paid"}
          onChange={(event) => {
            setMarkPaidError("");
            setRow(index, column.key, event.target.value);
          }}
        />
      );
    }
    if (column.key === "paid") {
      return (
        <div className="flex flex-col items-start gap-1">
          {paid ? (
            <>
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--bomi-good)]/40 bg-[color-mix(in_srgb,var(--bomi-good)_12%,transparent)] px-2 py-0.5 text-[0.7rem] font-medium leading-tight">
                Paid · locked
              </span>
              {!disabled && allowMarkPaid ? (
                <button
                  type="button"
                  onClick={() => unmarkPaid(index)}
                  className="text-xs font-medium text-[var(--bomi-copper)] underline"
                >
                  Unlock to edit
                </button>
              ) : null}
            </>
          ) : allowMarkPaid ? (
            <button
              type="button"
              onClick={() => markPaid(index)}
              disabled={disabled}
              className="bomi-btn-secondary bomi-focus-ring text-xs disabled:opacity-50"
            >
              Mark paid
            </button>
          ) : (
            <span className="text-xs text-[var(--bomi-text-muted)]">Unpaid</span>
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
      const lineTotal = dailyLineTotal(row) ?? row.lineTotal;
      return (
        <div className="space-y-0.5 text-right">
          <FormMoneyDisplay
            value={lineTotal}
            currency={currencyCode}
            className="block font-medium"
          />
          {itemized ? (
            <span className="block text-[0.65rem] text-[var(--bomi-text-muted)]">
              Payment total
            </span>
          ) : null}
        </div>
      );
    }
    if (column.key === "unitPrice") {
      return (
        <FormMoneyInput
          value={row[column.key]}
          disabled={disabled || paid}
          onChange={(value) => setRow(index, column.key, value)}
        />
      );
    }
    const value = text(row[column.key]);
    if (column.key === "quantity") {
      return (
        <input
          className={`${inputClass} text-right tabular-nums`}
          type="number"
          inputMode="decimal"
          step="0.0001"
          min="0"
          value={value}
          disabled={disabled || paid}
          onChange={(event) => setRow(index, column.key, event.target.value)}
        />
      );
    }
    return (
      <input
        className={inputClass}
        type="text"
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
          One form per person per purchase day. Past dates are allowed for catch-up. While the form
          is still editable (draft or clarification required), you can change the purchase date; the
          serial updates when you save. A row locks as soon as it is marked paid.
        </p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Purchase date
            <input
              className={`${inputClass} ${disabled ? "bg-[var(--bomi-surface)]" : ""}`}
              type="date"
              value={text(data.purchaseDate)}
              max={localDateString()}
              readOnly={disabled}
              disabled={disabled}
              onChange={(event) => setHeader("purchaseDate", event.target.value)}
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
        </div>

        <fieldset className="mt-4" disabled={disabled}>
          <legend className="text-sm font-medium">How are vendors recorded?</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <label className="flex cursor-pointer items-start gap-2 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3 text-sm">
              <input
                type="radio"
                name="vendor-mode"
                className="mt-1"
                checked={!perLineVendor}
                onChange={() => setVendorMode("single")}
              />
              <span>
                <span className="font-medium">One vendor for this form</span>
                <span className="mt-0.5 block text-xs text-[var(--bomi-text-muted)]">
                  Use this when everything was bought from the same shop.
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3 text-sm">
              <input
                type="radio"
                name="vendor-mode"
                className="mt-1"
                checked={perLineVendor}
                onChange={() => setVendorMode("per_line")}
              />
              <span>
                <span className="font-medium">A vendor on each line</span>
                <span className="mt-0.5 block text-xs text-[var(--bomi-text-muted)]">
                  Use this when items came from different shops. Reuse a saved vendor or save a new
                  one.
                </span>
              </span>
            </label>
          </div>
        </fieldset>

        {perLineVendor ? (
          <p className="mt-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3 text-sm text-[var(--bomi-text-muted)]">
            The vendor is recorded on each line below. The same saved vendor can be selected on more
            than one line.
          </p>
        ) : (
          <div className="mt-3">
            <VendorControl
              vendors={vendorList}
              value={singleVendor()}
              onChange={setSingleVendor}
              onVendorSaved={rememberVendor}
              disabled={disabled}
              persistEnabled={persistVendors}
              label="Vendor for this form *"
              promotionScopes={promotionScopes}
            />
          </div>
        )}

        <label className="mt-4 block text-sm font-medium">
          Notes
          <textarea
            className={`${inputClass} min-h-20`}
            value={text(data.notes)}
            disabled={disabled}
            onChange={(event) => setHeader("notes", event.target.value)}
          />
        </label>
      </section>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-[var(--bomi-ink)]">Items purchased</h3>
          {!disabled && allowEditHeadings ? (
            <button
              type="button"
              onClick={() => setEditingHeadings((current) => !current)}
              className="bomi-btn-secondary bomi-focus-ring text-xs"
            >
              {editingHeadings ? "Done with headings" : "Edit headings"}
            </button>
          ) : null}
        </div>

        {markPaidError ? (
          <p role="alert" className="mt-2 text-xs text-red-900">
            {markPaidError}
          </p>
        ) : null}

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
                    disabled={
                      disabled ||
                      column.key === "lineTotal" ||
                      column.key === "paid" ||
                      column.key === "transactionNumber"
                    }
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

        <p className="mt-2 text-xs text-[var(--bomi-text-muted)]">
          Use <span className="font-medium text-[var(--bomi-ink)]">Itemize payment</span> when one
          vendor payment covers several different products. Simple lines keep description, quantity,
          and unit price on the row.
        </p>

        <div className="mt-3 hidden overflow-x-auto sm:block">
          <table className="w-full min-w-[52rem] border-collapse text-left text-sm">
            <thead>
              <tr>
                {perLineVendor ? (
                  <th
                    scope="col"
                    className="border-b border-[var(--bomi-border)] px-2 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]"
                  >
                    Vendor
                    <span className="ml-1 text-[var(--bomi-copper)]" aria-hidden="true">
                      *
                    </span>
                  </th>
                ) : null}
                {columns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className="border-b border-[var(--bomi-border)] px-2 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]"
                  >
                    {column.label}
                    {["description", "quantity", "unitPrice"].includes(column.key) ? (
                      <span className="ml-1 text-[var(--bomi-copper)]" aria-hidden="true">
                        *
                      </span>
                    ) : null}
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
                    colSpan={columns.length + 1 + (perLineVendor ? 1 : 0)}
                    className="px-2 py-4 text-sm text-[var(--bomi-text-muted)]"
                  >
                    No items yet. Add the first item purchased for this date.
                  </td>
                </tr>
              ) : null}
              {rows.map((row, index) => {
                const paid = isDailyExpenseRowPaid(row);
                const itemized = dailyExpenseRowInItemizedMode(row as Record<string, unknown>);
                const collapseKey = rowCollapseKey(row, index);
                const panelCollapsed = collapsedItemized.has(collapseKey);
                const colSpan = columns.length + 1 + (perLineVendor ? 1 : 0);
                return (
                  <Fragment key={text(row.id) || String(index)}>
                    <tr
                      className={`align-top border-b border-[var(--bomi-border)] ${
                        itemized ? "" : "last:border-0"
                      } ${
                        paid
                          ? "bg-[color-mix(in_srgb,var(--bomi-good)_6%,transparent)]"
                          : itemized
                            ? "bg-[color-mix(in_srgb,var(--bomi-accent-soft)_25%,transparent)]"
                            : "bg-transparent"
                      }`}
                    >
                      {perLineVendor ? (
                        <td className="w-[12rem] min-w-[12rem] align-top px-2 py-2.5">
                          <VendorControl
                            vendors={vendorList}
                            value={rowVendor(row)}
                            onChange={(value) => setRowVendor(index, value)}
                            onVendorSaved={rememberVendor}
                            disabled={disabled || paid}
                            persistEnabled={persistVendors}
                            compact
                            tableRow
                            hideSelectLabel
                            label="Vendor"
                            promotionScopes={promotionScopes}
                          />
                        </td>
                      ) : null}
                      {columns.map((column) => (
                        <td
                          key={column.key}
                          className={`align-top px-2 py-2.5 ${dailyExpenseColumnClass(column.key)}`}
                        >
                          {columnInput(column, row, index)}
                        </td>
                      ))}
                      <td className="px-2 py-2 align-top">
                        <div className="flex flex-col gap-1.5">
                          {!disabled && !paid && !itemized ? (
                            <button
                              type="button"
                              onClick={() => startItemization(index)}
                              className="text-left text-xs font-medium text-[var(--bomi-copper)] underline"
                            >
                              Itemize payment
                            </button>
                          ) : null}
                          {!disabled && !paid ? (
                            <button
                              type="button"
                              onClick={() => removeRow(index)}
                              className="text-left text-xs font-medium text-[var(--bomi-warn)] underline"
                            >
                              Remove
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                    {itemized ? (
                      <tr
                        key={`${text(row.id) || index}-breakdown`}
                        className="border-b border-[var(--bomi-border)] last:border-0"
                      >
                        <td colSpan={colSpan} className="px-2 py-3">
                          <DailyExpenseBreakdownPanel
                            parentIndex={index}
                            row={row}
                            currency={currencyCode}
                            disabled={disabled || paid}
                            collapsed={panelCollapsed}
                            onToggleCollapsed={() => toggleItemizedCollapsed(collapseKey)}
                            onChangeLines={(lines) => setBreakdownLines(index, lines)}
                            onUseSimpleLine={() => useSimpleLine(index)}
                          />
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-3 flex flex-col gap-3 sm:hidden">
          {rows.map((row, index) => {
            const paid = isDailyExpenseRowPaid(row);
            const itemized = dailyExpenseRowInItemizedMode(row as Record<string, unknown>);
            const collapseKey = rowCollapseKey(row, index);
            const panelCollapsed = collapsedItemized.has(collapseKey);
            return (
              <div
                key={text(row.id) || index}
                className={`rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] p-3 ${
                  paid
                    ? "bg-[color-mix(in_srgb,var(--bomi-good)_8%,transparent)]"
                    : itemized
                      ? "bg-[color-mix(in_srgb,var(--bomi-accent-soft)_20%,var(--bomi-surface))]"
                      : "bg-[var(--bomi-surface)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                    {itemized ? `Payment ${index + 1}` : `Item ${index + 1}`}
                  </p>
                  {paid ? (
                    <span className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--bomi-good)]">
                      Paid · locked
                      {!disabled && allowMarkPaid ? (
                        <button
                          type="button"
                          onClick={() => unmarkPaid(index)}
                          className="font-medium text-[var(--bomi-copper)] underline"
                        >
                          Unlock
                        </button>
                      ) : null}
                    </span>
                  ) : null}
                </div>
                <div className="mt-2 flex flex-col gap-3">
                  {perLineVendor ? (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                        Vendor
                      </p>
                      <div className="mt-1">
                        <VendorControl
                          vendors={vendorList}
                          value={rowVendor(row)}
                          onChange={(value) => setRowVendor(index, value)}
                          onVendorSaved={rememberVendor}
                          disabled={disabled || paid}
                          persistEnabled={persistVendors}
                          compact
                          label="Vendor"
                          promotionScopes={promotionScopes}
                        />
                      </div>
                    </div>
                  ) : null}
                  {columns.map((column) => (
                    <label key={column.key} className="block text-sm font-medium">
                      {column.label}
                      {!columnRequired(column, row) ? (
                        <span className="ml-1 text-xs font-normal text-[var(--bomi-text-muted)]">
                          {itemized && column.key === "description" ? "(optional)" : ""}
                        </span>
                      ) : null}
                      <span className="mt-1 block">{columnInput(column, row, index)}</span>
                    </label>
                  ))}
                </div>
                {itemized ? (
                  <div className="mt-3">
                    <DailyExpenseBreakdownPanel
                      parentIndex={index}
                      row={row}
                      currency={currencyCode}
                      disabled={disabled || paid}
                      collapsed={panelCollapsed}
                      onToggleCollapsed={() => toggleItemizedCollapsed(collapseKey)}
                      onChangeLines={(lines) => setBreakdownLines(index, lines)}
                      onUseSimpleLine={() => useSimpleLine(index)}
                    />
                  </div>
                ) : null}
                {!disabled && !paid ? (
                  <div className="mt-3 flex flex-wrap gap-3">
                    {!itemized ? (
                      <button
                        type="button"
                        onClick={() => startItemization(index)}
                        className="text-xs font-medium text-[var(--bomi-copper)] underline"
                      >
                        Itemize payment
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => removeRow(index)}
                      className="text-xs font-medium text-[var(--bomi-warn)] underline"
                    >
                      Remove {itemized ? "payment" : "item"}
                    </button>
                  </div>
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
        <p className="text-lg font-semibold tabular-nums text-[var(--bomi-ink)]">
          Total: {formatFormAmount(total, currencyCode)}
        </p>
      </div>
    </div>
  );
}
