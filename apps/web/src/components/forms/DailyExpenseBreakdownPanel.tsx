"use client";

import {
  clampToWordLimit,
  DAILY_EXPENSE_DESCRIPTION_MAX_WORDS,
  formatFormAmount,
  wordCount,
} from "../../lib/form-display";
import {
  dailyExpenseBreakdownLineTotal,
  dailyExpenseBreakdownRows,
  dailyExpenseBreakdownSum,
  type FormData,
} from "../../lib/forms-schema";
import { FormMoneyDisplay, FormMoneyInput } from "./FormMoneyInput";

const inputClass = "bomi-input bomi-focus-ring w-full";
const descriptionClass = `${inputClass} min-h-[2.5rem] resize-y text-sm leading-snug`;

function text(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

function newChildId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `child-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function DailyExpenseBreakdownPanel({
  parentIndex,
  row,
  currency,
  disabled,
  collapsed,
  onToggleCollapsed,
  onChangeLines,
  onUseSimpleLine,
}: {
  parentIndex: number;
  row: FormData;
  currency: string;
  disabled: boolean;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onChangeLines: (next: FormData[]) => void;
  onUseSimpleLine: () => void;
}) {
  const children = dailyExpenseBreakdownRows(row as Record<string, unknown>);
  const sum = dailyExpenseBreakdownSum(row as Record<string, unknown>);

  function updateChild(childIndex: number, key: string, value: string) {
    onChangeLines(
      children.map((child, index) => {
        if (index !== childIndex) return child as FormData;
        const updated = { ...(child as FormData), [key]: value };
        const lineTotal = dailyExpenseBreakdownLineTotal(updated as Record<string, unknown>);
        if (lineTotal !== null) {
          return { ...updated, lineTotal: lineTotal.toFixed(2) };
        }
        const without = { ...updated };
        delete without.lineTotal;
        return without;
      }),
    );
  }

  function addChild() {
    onChangeLines([...children, { id: newChildId() } as FormData]);
  }

  function removeChild(childIndex: number) {
  const next = children.filter((_, index) => index !== childIndex) as FormData[];
    onChangeLines(next);
  }

  const summaryLabel =
    children.length === 0
      ? "Itemize payment — add what made up this total"
      : `${children.length} item${children.length === 1 ? "" : "s"} · ${formatFormAmount(sum, currency)}`;

  return (
    <div className="rounded-[var(--bomi-radius-md)] border border-[color-mix(in_srgb,var(--bomi-copper)_22%,var(--bomi-border))] bg-[color-mix(in_srgb,var(--bomi-accent-soft)_35%,var(--bomi-surface))]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bomi-border)] px-3 py-2">
        <button
          type="button"
          onClick={onToggleCollapsed}
          className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium text-[var(--bomi-ink)]"
        >
          <span
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[var(--bomi-border)] bg-[var(--bomi-surface)] text-xs"
            aria-hidden="true"
          >
            {collapsed ? "▶" : "▼"}
          </span>
          <span className="truncate">{summaryLabel}</span>
        </button>
        {!disabled ? (
          <button
            type="button"
            onClick={onUseSimpleLine}
            className="shrink-0 text-xs font-medium text-[var(--bomi-copper)] underline"
          >
            Use simple line
          </button>
        ) : null}
      </div>

      {!collapsed ? (
        <div className="space-y-3 p-3">
          <p className="text-xs text-[var(--bomi-text-muted)]">
            Payment line {parentIndex + 1}: list each product with its own quantity and unit price.
            The payment total updates from these lines.
          </p>
          {children.length === 0 ? (
            <p className="text-sm text-[var(--bomi-text-muted)]">No itemized lines yet.</p>
          ) : (
            <ul className="space-y-3">
              {children.map((child, childIndex) => {
                const line = child as FormData;
                const lineTotal = dailyExpenseBreakdownLineTotal(line as Record<string, unknown>);
                const desc = text(line.description);
                const words = wordCount(desc);
                return (
                  <li
                    key={text(line.id) || childIndex}
                    className="rounded-md border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                        Item {childIndex + 1}
                      </span>
                      {!disabled ? (
                        <button
                          type="button"
                          onClick={() => removeChild(childIndex)}
                          className="text-xs text-[var(--bomi-warn)] underline"
                        >
                          Remove
                        </button>
                      ) : null}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <label className="block space-y-1 sm:col-span-2 lg:col-span-2">
                        <span className="text-xs font-medium text-[var(--bomi-text-muted)]">
                          Description *
                        </span>
                        <textarea
                          className={descriptionClass}
                          rows={2}
                          value={desc}
                          disabled={disabled}
                          placeholder="What was bought"
                          onChange={(event) => {
                            const next = clampToWordLimit(
                              event.target.value,
                              DAILY_EXPENSE_DESCRIPTION_MAX_WORDS,
                            );
                            updateChild(childIndex, "description", next);
                          }}
                        />
                        {!disabled && words > 0 ? (
                          <span className="text-[0.65rem] text-[var(--bomi-text-muted)]">
                            {words}/{DAILY_EXPENSE_DESCRIPTION_MAX_WORDS} words
                          </span>
                        ) : null}
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-medium text-[var(--bomi-text-muted)]">
                          Quantity *
                        </span>
                        <input
                          type="number"
                          className={`${inputClass} text-right tabular-nums`}
                          min="0"
                          step="0.0001"
                          disabled={disabled}
                          value={text(line.quantity)}
                          onChange={(event) =>
                            updateChild(childIndex, "quantity", event.target.value)
                          }
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-medium text-[var(--bomi-text-muted)]">
                          Unit price *
                        </span>
                        <FormMoneyInput
                          value={line.unitPrice}
                          disabled={disabled}
                          onChange={(value) => updateChild(childIndex, "unitPrice", value)}
                        />
                      </label>
                    </div>
                    <p className="mt-2 text-right text-sm font-medium tabular-nums">
                      Line:{" "}
                      <FormMoneyDisplay value={lineTotal ?? line.lineTotal} currency={currency} />
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
          {!disabled ? (
            <button type="button" onClick={addChild} className="bomi-btn-secondary bomi-focus-ring text-sm">
              Add itemized line
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}