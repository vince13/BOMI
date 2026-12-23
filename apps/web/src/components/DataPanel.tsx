import type { ReactNode } from "react";
import type { ApiResult } from "../lib/api.server";
import type { JsonRecord } from "../lib/records";
import { Callout } from "./Callout";
import { DataTable, type DataColumn } from "./DataTable";

/** @deprecated Prefer DataTable – DataPanel wraps DataTable for legacy pages. */
export function DataPanel({
  title,
  result,
  columns,
  empty = "No records are visible to this actor.",
  testId,
  className,
  description,
  create,
}: {
  title: string;
  description?: string;
  result: ApiResult<JsonRecord[]>;
  columns: readonly string[] | readonly DataColumn[];
  empty?: string;
  testId?: string;
  className?: string;
  create?: { label: string; form: ReactNode; variant?: "icon" | "text" };
}) {
  const cols: DataColumn[] = columns.map((c) => (typeof c === "string" ? { key: c } : c));
  return (
    <DataTable
      title={title}
      description={description}
      result={result}
      columns={cols}
      empty={empty}
      testId={testId}
      className={className}
      create={create}
    />
  );
}
export function Unavailable({ result }: { result: Extract<ApiResult<unknown>, { ok: false }> }) {
  return (
    <div className="mt-3" data-testid="unavailable-state">
      <Callout tone="warn" title={`Unavailable: ${result.message}`}>
        Code {result.code}. This is not an empty list – we do not guess permissions or show zero.
      </Callout>
    </div>
  );
}
export function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "–";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
