import type { ApiResult } from "../lib/api.server";
import type { JsonRecord } from "../lib/records";
export function DataPanel({
  title,
  result,
  columns,
  empty = "No records are visible to this actor.",
  testId,
}: {
  title: string;
  result: ApiResult<JsonRecord[]>;
  columns: readonly string[];
  empty?: string;
  testId?: string;
}) {
  return (
    <section
      className="mt-6 rounded-xl border border-[var(--bomi-line)] bg-white/70 p-4 shadow-sm"
      data-testid={testId ?? `panel-${title}`}
      aria-label={title}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {result.ok && (
          <span className="rounded bg-[var(--bomi-paper)] px-2 py-1 text-xs">
            {result.data.length} shown
          </span>
        )}
      </div>
      {!result.ok ? (
        <Unavailable result={result} />
      ) : result.data.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--bomi-muted)]" data-testid="empty-state">
          {empty}
        </p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column} className="border-b border-[var(--bomi-line)] px-3 py-2">
                    {label(column)}
                  </th>
                ))}
                <th className="border-b border-[var(--bomi-line)] px-3 py-2">Details</th>
              </tr>
            </thead>
            <tbody>
              {result.data.map((row, index) => (
                <tr
                  key={String(row.id ?? `${title}-${index}`)}
                  className="border-b border-[var(--bomi-line)] last:border-0"
                >
                  {columns.map((column) => (
                    <td key={column} className="px-3 py-2 align-top">
                      {formatValue(row[column])}
                    </td>
                  ))}
                  <td className="px-3 py-2 align-top">
                    <details>
                      <summary className="cursor-pointer">View record</summary>
                      <dl className="mt-3 grid min-w-72 gap-2 sm:grid-cols-2">
                        {Object.entries(row).map(([key, value]) => (
                          <div key={key} className="min-w-0">
                            <dt className="text-xs font-semibold uppercase text-[var(--bomi-muted)]">
                              {label(key)}
                            </dt>
                            <dd className="break-words">{formatValue(value)}</dd>
                          </div>
                        ))}
                      </dl>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
export function Unavailable({ result }: { result: Extract<ApiResult<unknown>, { ok: false }> }) {
  return (
    <div
      className="mt-3 rounded border border-amber-300 bg-amber-50 p-3 text-sm"
      role="status"
      data-testid="unavailable-state"
    >
      <strong>Unavailable: {result.message}</strong>
      <p className="mt-1">
        Code {result.code}; this is not an empty record list. No permission has been inferred.
      </p>
    </div>
  );
}
export function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
function label(value: string): string {
  return value.replaceAll("_", " ");
}
