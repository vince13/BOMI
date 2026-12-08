"use client";

import { useMemo, useState } from "react";
import type { ApiResult } from "../lib/api.server";
import type { JsonRecord } from "../lib/records";
import { columnLabel } from "../lib/column-labels";
import { Unavailable, formatValue } from "./DataPanel";

const PAGE_SIZE = 10;

export interface DataColumn {
  key: string;
  label?: string;
}

export function DataTable({
  title,
  result,
  columns,
  empty = "No records are visible to this actor.",
  testId,
  searchable = true,
}: {
  title: string;
  result: ApiResult<JsonRecord[]>;
  columns: readonly DataColumn[] | readonly string[];
  empty?: string;
  testId?: string;
  searchable?: boolean;
}) {
  const normalized: DataColumn[] = columns.map((c) =>
    typeof c === "string" ? { key: c, label: columnLabel(c) } : c,
  );
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    if (!result.ok) return [];
    const q = query.trim().toLowerCase();
    if (!q) return result.data;
    return result.data.filter((row) =>
      normalized.some((col) => formatValue(row[col.key]).toLowerCase().includes(q)),
    );
  }, [result, query, normalized]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const slice = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  return (
    <section
      className="mt-6 rounded-xl border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 shadow-sm"
      data-testid={testId ?? `table-${title}`}
      aria-label={title}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-lg font-semibold">{title}</h2>
        {result.ok && (
          <span className="text-xs text-[var(--bomi-text-muted)]">{filtered.length} records</span>
        )}
      </div>
      {searchable && result.ok && result.data.length > 0 ? (
        <label className="mt-3 block text-sm">
          <span className="sr-only">Search {title}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder="Search visible rows…"
            className="w-full max-w-md rounded-md border border-[var(--bomi-border)] px-3 py-2 text-sm"
          />
        </label>
      ) : null}
      {!result.ok ? (
        <Unavailable result={result} />
      ) : filtered.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--bomi-text-muted)]" data-testid="empty-state">
          {query ? "No rows match your search." : empty}
        </p>
      ) : (
        <>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">{title}</caption>
              <thead>
                <tr>
                  {normalized.map((col) => (
                    <th
                      key={col.key}
                      scope="col"
                      className="border-b border-[var(--bomi-border)] px-3 py-2 font-semibold"
                    >
                      {col.label ?? columnLabel(col.key)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {slice.map((row, index) => (
                  <tr
                    key={String(row.id ?? `${title}-${safePage}-${index}`)}
                    className="border-b border-[var(--bomi-border)] last:border-0"
                  >
                    {normalized.map((col) => (
                      <td key={col.key} className="px-3 py-2 align-top">
                        {formatValue(row[col.key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pageCount > 1 ? (
            <div className="mt-3 flex items-center justify-between text-sm">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setPage((p) => p - 1)}
                className="rounded border border-[var(--bomi-border)] px-2 py-1 disabled:opacity-40"
              >
                Previous
              </button>
              <span>
                Page {safePage + 1} of {pageCount}
              </span>
              <button
                type="button"
                disabled={safePage >= pageCount - 1}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-[var(--bomi-border)] px-2 py-1 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}