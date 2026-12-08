import type { ApiResult } from "../lib/api.server";
import type { JsonRecord } from "../lib/records";
import { DataTable, type DataColumn } from "./DataTable";

/** @deprecated Prefer DataTable — DataPanel wraps DataTable for legacy pages. */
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
  const cols: DataColumn[] = columns.map((c) =>
    typeof c === "string" ? { key: c } : c,
  );
  return (
    <DataTable title={title} result={result} columns={cols} empty={empty} testId={testId} />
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
