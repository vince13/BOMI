"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import type { ApiResult } from "../lib/api.server";
import type { JsonRecord } from "../lib/records";
import { columnLabel } from "../lib/column-labels";
import { Unavailable, formatValue } from "./DataPanel";
import { formatDateTimeWithDisplay } from "../lib/format";
import { useBusinessTimeDisplay } from "./TimeZoneProvider";

const PAGE_SIZE = 10;

export interface DataColumn {
  key: string;
  label?: string;
  format?: "datetime" | "text";
}

export function DataTable({
  title,
  result,
  columns,
  empty = "No records are visible to this actor.",
  testId,
  searchable = true,
  className = "",
  description,
  create,
  rowActions,
  viewToggle,
}: {
  title: string;
  description?: string;
  result: ApiResult<JsonRecord[]>;
  columns: readonly DataColumn[] | readonly string[];
  empty?: string;
  testId?: string;
  searchable?: boolean;
  className?: string;
  create?: { label: string; form: ReactNode; variant?: "icon" | "text" };
  rowActions?: (row: JsonRecord) => ReactNode;
  viewToggle?: ReactNode;
}) {
  const createPanelId = useId();
  const timeDisplay = useBusinessTimeDisplay();
  const [createOpen, setCreateOpen] = useState(false);
  const normalized: DataColumn[] = columns.map((c) =>
    typeof c === "string" ? { key: c, label: columnLabel(c) } : c,
  );
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);

  const cell = (col: DataColumn, value: unknown) => {
    if (col.format === "datetime" || (col.format === undefined && /_at$/i.test(col.key))) {
      return formatDateTimeWithDisplay(value, timeDisplay);
    }
    return formatValue(value);
  };

  const filtered = useMemo(() => {
    if (!result.ok) return [];
    const q = query.trim().toLowerCase();
    if (!q) return result.data;
    return result.data.filter((row) =>
      normalized.some((col) => cell(col, row[col.key]).toLowerCase().includes(q)),
    );
  }, [result, query, normalized]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const slice = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  return (
    <section
      className={`rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 shadow-[var(--bomi-shadow-sm)] sm:p-5 ${className || "mt-6"}`}
      data-testid={testId ?? `table-${title}`}
      aria-label={title}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-[var(--bomi-ink)]">{title}</h2>
          {description ? (
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--bomi-text-muted)]">
              {description}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <div className="flex items-center gap-3">
            {result.ok && (
              <span className="text-xs font-medium text-[var(--bomi-text-muted)]">
                {filtered.length} {filtered.length === 1 ? "record" : "records"}
              </span>
            )}
            {create ? (
            <button
              type="button"
              aria-label={createOpen ? "Close form" : create.label}
              aria-expanded={createOpen}
              aria-controls={createPanelId}
              title={createOpen ? "Close form" : create.label}
              onClick={() => setCreateOpen((value) => !value)}
              className={
                create.variant === "text"
                  ? "bomi-btn-secondary bomi-focus-ring text-sm font-semibold"
                  : "bomi-focus-ring inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] text-lg font-semibold leading-none text-[var(--bomi-ink)] transition-colors hover:border-[var(--bomi-ink)] hover:bg-[var(--bomi-surface)]"
              }
              data-testid={`create-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
            >
              {create.variant === "text" ? (createOpen ? "Close" : create.label) : createOpen ? "×" : "+"}
            </button>
            ) : null}
          </div>
          {viewToggle}
        </div>
      </div>
      {create && createOpen ? (
        <div
          id={createPanelId}
          role="region"
          aria-label={create.label}
          className="mt-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3 [&_section]:mt-0"
        >
          {create.form}
        </div>
      ) : null}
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
            className="bomi-input bomi-focus-ring max-w-md"
          />
        </label>
      ) : null}
      {!result.ok ? (
        <Unavailable result={result} />
      ) : filtered.length === 0 ? (
        <div
          className="mt-4 rounded-[var(--bomi-radius-md)] border border-dashed border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-4 py-8 text-center"
          data-testid="empty-state"
        >
          <p className="text-sm leading-relaxed text-[var(--bomi-text-muted)]">
            {query ? "No rows match your search." : empty}
          </p>
        </div>
      ) : (
        <>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">{title}</caption>
              <thead>
                <tr className="bg-[color-mix(in_srgb,var(--bomi-paper)_50%,var(--bomi-surface-raised))]">
                  {normalized.map((col) => (
                    <th
                      key={col.key}
                      scope="col"
                      className="border-b border-[var(--bomi-border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]"
                    >
                      {col.label ?? columnLabel(col.key)}
                    </th>
                  ))}
                  {rowActions ? (
                    <th
                      scope="col"
                      className="border-b border-[var(--bomi-border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]"
                    >
                      Actions
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {slice.map((row, index) => (
                  <tr
                    key={String(row.id ?? `${title}-${safePage}-${index}`)}
                    className="border-b border-[var(--bomi-border)] last:border-0 even:bg-[color-mix(in_srgb,var(--bomi-paper)_35%,transparent)]"
                  >
                    {normalized.map((col) => (
                      <td key={col.key} className="px-3 py-2.5 align-top text-[var(--bomi-text)]">
                        {cell(col, row[col.key])}
                      </td>
                    ))}
                    {rowActions ? (
                      <td className="px-3 py-2.5 align-top text-[var(--bomi-text)]">
                        {rowActions(row)}
                      </td>
                    ) : null}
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
                className="bomi-btn-secondary bomi-focus-ring disabled:opacity-40"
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
                className="bomi-btn-secondary bomi-focus-ring disabled:opacity-40"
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
