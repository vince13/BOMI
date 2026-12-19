"use client";

import { useMemo, useState } from "react";
import type { ApiResult } from "../../lib/api.server";
import type { JsonRecord } from "../../lib/records";
import { DataTable } from "../DataTable";

export function AuditHistoryTable({
  result,
  scopeOptions,
}: {
  result: ApiResult<JsonRecord[]>;
  scopeOptions: readonly { id: string; label: string }[];
}) {
  const [scopeFilter, setScopeFilter] = useState("");

  const filtered = useMemo(() => {
    if (!result.ok) return result;
    if (!scopeFilter) return result;
    return {
      ok: true as const,
      data: result.data.filter((row) => String(row.scope_id ?? "") === scopeFilter),
    };
  }, [result, scopeFilter]);

  return (
    <div>
      <label className="mb-3 block max-w-md text-xs font-medium text-[var(--bomi-text-muted)]">
        Filter by organisational place
        <select
          className="bomi-input bomi-focus-ring mt-1 w-full"
          value={scopeFilter}
          onChange={(event) => setScopeFilter(event.target.value)}
        >
          <option value="">All visible scopes</option>
          {scopeOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <DataTable
        title="Audit history"
        className="mt-0"
        result={filtered}
        columns={[
          { key: "occurred_at", label: "When" },
          { key: "actor_label", label: "Actor" },
          { key: "action", label: "Action" },
          { key: "scope_label", label: "Scope" },
          { key: "object_type", label: "Object" },
        ]}
        empty="No audit events match this filter."
      />
    </div>
  );
}