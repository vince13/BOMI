"use client";

import { useMemo, useState } from "react";
import type { ApiResult } from "../../lib/api.server";
import type { JsonRecord } from "../../lib/records";
import { formatDateTimeWithDisplay } from "../../lib/format";
import { useBusinessTimeDisplay } from "../TimeZoneProvider";
import { Unavailable, formatValue } from "../DataPanel";
import {
  auditPayloadHighlights,
  auditPayloadJson,
  formatAuditActionLabel,
} from "../../lib/audit-display";

const PAGE_SIZE = 10;

export function AuditHistoryTable({
  result,
  scopeOptions,
}: {
  result: ApiResult<JsonRecord[]>;
  scopeOptions: readonly { id: string; label: string }[];
}) {
  const timeDisplay = useBusinessTimeDisplay();
  const [scopeFilter, setScopeFilter] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());

  const filtered = useMemo(() => {
    if (!result.ok) return [];
    let rows = result.data;
    if (scopeFilter) {
      rows = rows.filter((row) => String(row.scope_id ?? "") === scopeFilter);
    }
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      [
        row.actor_label,
        row.action,
        row.object_type,
        row.scope_label,
        row.object_id,
      ]
        .map((part) => String(part ?? "").toLowerCase())
        .some((part) => part.includes(q)),
    );
  }, [result, scopeFilter, query]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const slice = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  function toggle(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (!result.ok) return <Unavailable result={result} />;

  return (
    <div>
      <label className="mb-3 block max-w-md text-xs font-medium text-[var(--bomi-text-muted)]">
        Filter by organisational place
        <select
          className="bomi-input bomi-focus-ring mt-1 w-full"
          value={scopeFilter}
          onChange={(event) => {
            setScopeFilter(event.target.value);
            setPage(0);
          }}
        >
          <option value="">All visible scopes</option>
          {scopeOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      {result.data.length > 0 ? (
        <label className="mb-3 block max-w-md text-sm">
          <span className="sr-only">Search audit history</span>
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder="Search actor, action, object…"
            className="bomi-input bomi-focus-ring w-full"
          />
        </label>
      ) : null}
      <section
        className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 shadow-[var(--bomi-shadow-sm)] sm:p-5"
        aria-label="Audit history"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[var(--bomi-ink)]">Audit history</h2>
          <span className="text-xs font-medium text-[var(--bomi-text-muted)]">
            {filtered.length} {filtered.length === 1 ? "event" : "events"}
          </span>
        </div>
        <p className="mt-1 text-xs text-[var(--bomi-text-muted)]">
          Expand a row for the actor, object id, scope, and change payload.
        </p>
        {filtered.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--bomi-text-muted)]">
            {query || scopeFilter ? "No audit events match this filter." : "No audit events match this filter."}
          </p>
        ) : (
          <>
            <table className="mt-3 w-full border-collapse text-left text-sm">
              <thead>
                <tr className="bg-[color-mix(in_srgb,var(--bomi-paper)_50%,var(--bomi-surface-raised))]">
                  <th className="border-b border-[var(--bomi-border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                    When · what
                  </th>
                  <th className="hidden border-b border-[var(--bomi-border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)] sm:table-cell">
                    Actor
                  </th>
                  <th className="border-b border-[var(--bomi-border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                    Scope
                  </th>
                  <th className="border-b border-[var(--bomi-border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                    Details
                  </th>
                </tr>
              </thead>
              <tbody>
                {slice.map((row, index) => {
                  const id = String(row.id ?? `audit-${safePage}-${index}`);
                  const open = expanded.has(id);
                  const highlights = auditPayloadHighlights(row.payload);
                  return (
                    <tr
                      key={id}
                      className="border-b border-[var(--bomi-border)] align-top even:bg-[color-mix(in_srgb,var(--bomi-paper)_35%,transparent)]"
                    >
                      <td className="px-3 py-2.5">
                        <p className="text-xs text-[var(--bomi-text-muted)]">
                          {formatDateTimeWithDisplay(row.occurred_at, timeDisplay)}
                        </p>
                        <p className="mt-0.5 font-medium capitalize text-[var(--bomi-ink)]">
                          {formatAuditActionLabel(row.action, row.object_type)}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--bomi-text-muted)] sm:hidden">
                          {formatValue(row.actor_label)}
                        </p>
                      </td>
                      <td className="hidden px-3 py-2.5 sm:table-cell">{formatValue(row.actor_label)}</td>
                      <td className="px-3 py-2.5 text-xs">{formatValue(row.scope_label)}</td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          className="bomi-focus-ring inline-flex h-8 w-8 items-center justify-center rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)]"
                          aria-expanded={open}
                          aria-label={open ? "Hide audit details" : "Show audit details"}
                          onClick={() => toggle(id)}
                        >
                          <span
                            aria-hidden
                            className={`inline-block text-xs transition-transform ${open ? "rotate-90" : ""}`}
                          >
                            ▸
                          </span>
                        </button>
                        {open ? (
                          <div className="mt-2 space-y-2 text-xs">
                            <dl className="grid gap-1.5">
                              <div>
                                <dt className="font-semibold text-[var(--bomi-text-muted)]">Actor</dt>
                                <dd>{formatValue(row.actor_label)}</dd>
                                {row.actor_email ? (
                                  <dd className="text-[var(--bomi-text-muted)]">{String(row.actor_email)}</dd>
                                ) : null}
                              </div>
                              <div>
                                <dt className="font-semibold text-[var(--bomi-text-muted)]">Object id</dt>
                                <dd className="break-all font-mono">{formatValue(row.object_id)}</dd>
                              </div>
                              <div>
                                <dt className="font-semibold text-[var(--bomi-text-muted)]">Object type</dt>
                                <dd>{formatValue(row.object_type)}</dd>
                              </div>
                            </dl>
                            {highlights.length > 0 ? (
                              <dl className="grid gap-1.5 rounded-md border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-2">
                                {highlights.map((item) => (
                                  <div key={item.label}>
                                    <dt className="font-semibold capitalize text-[var(--bomi-text-muted)]">
                                      {item.label}
                                    </dt>
                                    <dd className="break-words">{item.value}</dd>
                                  </div>
                                ))}
                              </dl>
                            ) : null}
                            <details className="rounded-md border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-2">
                              <summary className="cursor-pointer font-semibold text-[var(--bomi-ink)]">
                                Full payload
                              </summary>
                              <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all font-mono text-[10px]">
                                {auditPayloadJson(row.payload)}
                              </pre>
                            </details>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
    </div>
  );
}