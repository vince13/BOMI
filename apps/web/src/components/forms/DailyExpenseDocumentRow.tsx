import { Fragment } from "react";
import {
  dailyExpenseBreakdownLineTotal,
  dailyExpenseBreakdownRows,
  dailyExpenseRowInItemizedMode,
  dailyExpenseRowPaidDisplay,
  dailyLineTotal,
  type FormData,
  type FormField,
} from "../../lib/forms-schema";
import { formatFormAmount, isFormMoneyFieldKey } from "../../lib/form-display";

function valueText(value: unknown): string {
  if (value === null || value === undefined || value === "") return "–";
  return String(value);
}

function cellText(column: FormField, value: unknown, currency: string): string {
  if (isFormMoneyFieldKey(column.key, column.type)) {
    return formatFormAmount(value, currency);
  }
  return valueText(value);
}

export function DailyExpenseDocumentItemRows({
  row,
  columns,
  currency,
}: {
  row: FormData;
  columns: readonly FormField[];
  currency: string;
}) {
  const itemized = dailyExpenseRowInItemizedMode(row as Record<string, unknown>);
  const children = dailyExpenseBreakdownRows(row as Record<string, unknown>);
  const parentTotal = dailyLineTotal(row);

  if (!itemized) {
    return (
      <tr className="border-b border-[var(--bomi-border)] last:border-0">
        {columns.map((column) => (
          <td key={column.key} className="px-2 py-2 align-top">
            {column.key === "paid"
              ? dailyExpenseRowPaidDisplay(row)
              : cellText(column, row[column.key], currency)}
          </td>
        ))}
      </tr>
    );
  }

  const parentDescription =
    typeof row.description === "string" && row.description.trim()
      ? row.description.trim()
      : "";

  return (
    <Fragment>
      <tr className="border-b border-[var(--bomi-border)] bg-[color-mix(in_srgb,var(--bomi-accent-soft)_18%,transparent)]">
        {columns.map((column) => (
          <td key={column.key} className="px-2 py-2 align-top">
            {column.key === "description" ? (
              <div>
                <span className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                  Payment
                </span>
                <p className="mt-0.5 text-sm">
                  {parentDescription || "Itemized payment"}
                </p>
              </div>
            ) : column.key === "quantity" || column.key === "unitPrice" ? (
              "–"
            ) : column.key === "lineTotal" ? (
              <span className="font-semibold tabular-nums">
                {formatFormAmount(parentTotal, currency)}
              </span>
            ) : column.key === "paid" ? (
              dailyExpenseRowPaidDisplay(row)
            ) : (
              cellText(column, row[column.key], currency)
            )}
          </td>
        ))}
      </tr>
      <tr className="border-b border-[var(--bomi-border)] last:border-0">
        <td colSpan={columns.length} className="px-2 py-3">
          <div className="rounded-md border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
              Items on this receipt
            </p>
            {children.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--bomi-text-muted)]">No itemized lines recorded.</p>
            ) : (
              <ul className="mt-2 space-y-2 text-sm">
                {children.map((child, childIndex) => {
                  const line = child as FormData;
                  const amount =
                    dailyExpenseBreakdownLineTotal(line as Record<string, unknown>) ??
                    line.lineTotal;
                  const desc =
                    typeof line.description === "string" && line.description.trim()
                      ? line.description.trim()
                      : `Item ${childIndex + 1}`;
                  const qty = valueText(line.quantity);
                  const price = formatFormAmount(line.unitPrice, currency);
                  return (
                    <li
                      key={String(line.id ?? childIndex)}
                      className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-[var(--bomi-border)] border-dashed pb-2 last:border-0 last:pb-0"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="mr-2 text-[var(--bomi-copper)]" aria-hidden="true">
                          •
                        </span>
                        {desc}
                        <span className="mt-0.5 block text-xs text-[var(--bomi-text-muted)]">
                          {qty} × {price}
                        </span>
                      </span>
                      <span className="shrink-0 font-medium tabular-nums">
                        {formatFormAmount(amount, currency)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-3 text-right text-sm font-semibold tabular-nums">
              Payment total: {formatFormAmount(parentTotal, currency)}
            </p>
          </div>
        </td>
      </tr>
    </Fragment>
  );
}