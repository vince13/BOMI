import {
  isLineItems,
  lineRows,
  type FormData,
  type FormField,
  type FormSchema,
} from "../../lib/forms-schema";

function valueText(value: unknown): string {
  if (value === null || value === undefined || value === "") return "–";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function documentColumns(columns: readonly FormField[], data: FormData): FormField[] {
  const custom = Array.isArray(data.__columns)
    ? data.__columns
        .map((item) =>
          typeof item === "object" && item !== null ? (item as Record<string, unknown>) : null,
        )
        .filter((item): item is Record<string, unknown> => item !== null)
    : [];
  if (custom.length === 0) return [...columns];
  const byKey = new Map(columns.map((column) => [column.key, column]));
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
  return ordered;
}

export function FormDocument({ schema, data }: { schema: FormSchema; data: FormData }) {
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
                    {documentColumns(section.columns, data).map((column) => (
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
                        colSpan={documentColumns(section.columns, data).length}
                        className="px-2 py-3 text-sm text-[var(--bomi-text-muted)]"
                      >
                        No lines recorded.
                      </td>
                    </tr>
                  ) : (
                    lineRows(data, section.key).map((row, index) => (
                      <tr
                        key={index}
                        className="border-b border-[var(--bomi-border)] last:border-0"
                      >
                        {documentColumns(section.columns, data).map((column) => (
                          <td key={column.key} className="px-2 py-2 align-top">
                            {column.key === "paid"
                              ? row.paid === true || row.paid === "true"
                                ? "Paid (locked)"
                                : "Unpaid"
                              : valueText(row[column.key])}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {(section.fields ?? []).map((field) => (
                <div key={field.key} className="min-w-0">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                    {field.label}
                  </dt>
                  <dd className="mt-0.5 break-words text-sm text-[var(--bomi-text)]">
                    {valueText(data[field.key])}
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
