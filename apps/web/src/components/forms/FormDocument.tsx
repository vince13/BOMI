import {
  dailyExpenseColumns,
  dailyExpenseRowPaidDisplay,
  DAILY_EXPENSE_TEMPLATE_CODE,
  isLineItems,
  lineRows,
  type FormData,
  type FormField,
  type FormSchema,
} from "../../lib/forms-schema";
import { formatFormAmount, isFormMoneyFieldKey } from "../../lib/form-display";
import { DailyExpenseDocumentItemRows } from "./DailyExpenseDocumentRow";

function valueText(value: unknown): string {
  if (value === null || value === undefined || value === "") return "–";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function cellText(column: FormField, value: unknown, currency?: string): string {
  if (isFormMoneyFieldKey(column.key, column.type)) {
    return formatFormAmount(value, currency);
  }
  return valueText(value);
}

function documentColumns(
  columns: readonly FormField[],
  data: FormData,
  sectionKey: string,
): FormField[] {
  const perLineVendor = data.vendorMode === "per_line" && sectionKey === "items";
  const custom = Array.isArray(data.__columns)
    ? data.__columns
        .map((item) =>
          typeof item === "object" && item !== null ? (item as Record<string, unknown>) : null,
        )
        .filter((item): item is Record<string, unknown> => item !== null)
    : [];
  const baseColumns = perLineVendor
    ? [
        ...columns.slice(0, 1),
        { key: "vendorName", label: "Vendor", type: "text" as const },
        ...columns.slice(1),
      ]
    : [...columns];
  if (custom.length === 0) return baseColumns;
  const byKey = new Map(baseColumns.map((column) => [column.key, column]));
  const ordered: FormField[] = [];
  for (const item of custom) {
    const key = typeof item.key === "string" ? item.key : "";
    const column = byKey.get(key);
    if (!column) continue;
    const label = typeof item.label === "string" && item.label.trim() ? item.label : column.label;
    ordered.push({ ...column, label });
    byKey.delete(key);
  }
  for (const column of byKey.values()) ordered.push(column);
  if (perLineVendor) {
    const vendorIndex = ordered.findIndex((column) => column.key === "vendorName");
    if (vendorIndex > 1) {
      const [vendorColumn] = ordered.splice(vendorIndex, 1);
      ordered.splice(1, 0, vendorColumn);
    }
  }
  return ordered;
}

const DAILY_EXPENSE_HEADER_EXTRAS: FormField[] = [
  { key: "vendorAccountNumber", label: "Vendor account number", type: "text" },
  { key: "vendorBank", label: "Vendor bank", type: "text" },
];

export function FormDocument({
  schema,
  data,
  templateCode,
}: {
  schema: FormSchema;
  data: FormData;
  templateCode?: string;
}) {
  const isDailyExpense = templateCode === DAILY_EXPENSE_TEMPLATE_CODE;
  const currency =
    typeof data.currency === "string" && data.currency.trim() ? data.currency.trim() : "NGN";
  if (schema.sections.length === 0) {
    return (
      <p className="text-sm text-[var(--bomi-text-muted)]">
        No fields are defined for this template version.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-8">
      {schema.sections.map((section) => (
        <section key={section.key}>
          <h3 className="text-base font-semibold text-[var(--bomi-ink)]">{section.title}</h3>
          {isLineItems(section) ? (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
                <thead>
                  <tr>
                    {(isDailyExpense && section.key === "items"
                      ? dailyExpenseColumns(schema, data)
                      : documentColumns(section.columns, data, section.key)
                    ).map((column) => (
                      <th
                        key={column.key}
                        scope="col"
                        className="border-b border-[var(--bomi-border)] px-2 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]"
                      >
                        {column.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {lineRows(data, section.key).length === 0 ? (
                    <tr>
                      <td
                        colSpan={
                          (isDailyExpense && section.key === "items"
                            ? dailyExpenseColumns(schema, data)
                            : documentColumns(section.columns, data, section.key)
                          ).length
                        }
                        className="px-2 py-3 text-sm text-[var(--bomi-text-muted)]"
                      >
                        No lines recorded.
                      </td>
                    </tr>
                  ) : (
                    lineRows(data, section.key).map((row, index) =>
                      isDailyExpense && section.key === "items" ? (
                        <DailyExpenseDocumentItemRows
                          key={String(row.id ?? index)}
                          row={row}
                          columns={dailyExpenseColumns(schema, data)}
                          currency={currency}
                        />
                      ) : (
                        <tr
                          key={index}
                          className="border-b border-[var(--bomi-border)] last:border-0"
                        >
                          {documentColumns(section.columns, data, section.key).map((column) => (
                            <td key={column.key} className="px-2 py-2 align-top">
                              {column.key === "paid"
                                ? dailyExpenseRowPaidDisplay(row)
                                : cellText(column, row[column.key], currency)}
                            </td>
                          ))}
                        </tr>
                      ),
                    )
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {[
                ...(section.fields ?? []).filter(
                  (field) =>
                    data.vendorMode !== "per_line" ||
                    ![
                      "shopName",
                      "shopAddress",
                      "vendorPhone",
                      "vendorAccountNumber",
                      "vendorBank",
                    ].includes(field.key),
                ),
                ...(isDailyExpense &&
                section.key === "header" &&
                data.vendorMode !== "per_line"
                  ? DAILY_EXPENSE_HEADER_EXTRAS.filter(
                      (extra) =>
                        !(section.fields ?? []).some((field) => field.key === extra.key),
                    )
                  : []),
              ].map((field) => (
                  <div key={field.key} className="min-w-0">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                      {field.label}
                    </dt>
                    <dd className="mt-0.5 break-words text-sm text-[var(--bomi-text)]">
                      {cellText(field, data[field.key], currency)}
                    </dd>
                  </div>
                ))}
            </dl>
          )}
        </section>
      ))}
    </div>
  );
}
