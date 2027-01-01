"use client";

import { useMemo, useState } from "react";
import type { ApiResult } from "../../lib/api.server";
import type { JsonRecord } from "../../lib/records";
import { formatDateTimeWithDisplay } from "../../lib/format";
import { useBusinessTimeDisplay } from "../TimeZoneProvider";
import { Unavailable, formatValue } from "../DataPanel";

const PAGE_SIZE = 8;

export function GrantAuditEventsTable({
  result,
  empty = "No grant audit events are visible.",
}: {
  result: ApiResult<JsonRecord[]>;
  empty?: string;
}) {
  const timeDisplay = useBusinessTimeDisplay();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [page, setPage] = useState(0);

  const pageCount = Math.max(1, Math.ceil((result.ok ? result.data.length : 0) / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const slice = useMemo(() => {
    if (!result.ok) return [];
    const start = safePage * PAGE_SIZE;
    return result.data.slice(start, start + PAGE_SIZE);
  }, [result, safePage]);

  if (!result.ok) return <Unavailable result={result} />;
  if (result.data.length === 0) {
    return (
      <section className="mt-0 rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 sm:p-5">
        <h2 className="text-base font-semibold text-[var(--bomi-ink)]">Recent grant-related audit events</h2>
        <p className="mt-3 text-sm text-[var(--bomi-text-muted)]">{empty}</p>
      </section>
    );
  }

  function toggle(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <section className="mt-0 rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 sm:p-5">
      <h2 className="text-base font-semibold text-[var(--bomi-ink)]">Recent grant-related audit events</h2>
      <p className="mt-1 text-xs text-[var(--bomi-text-muted)]">
        {result.data.length} event{result.data.length === 1 ? "" : "s"} — showing{" "}
        {slice.length} per page. Expand a row for full detail.
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="bg-[color-mix(in_srgb,var(--bomi-paper)_50%,var(--bomi-surface-raised))]">
              <th className="border-b border-[var(--bomi-border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                Summary
              </th>
              <th className="hidden border-b border-[var(--bomi-border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)] sm:table-cell">
                Actor
              </th>
              <th className="border-b border-[var(--bomi-border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                More
              </th>
            </tr>
          </thead>
          <tbody>
            {slice.map((row, index) => {
              const id = String(row.id ?? `audit-${index}`);
              const open = expanded.has(id);
              return (
                <tr
                  key={id}
                  className="border-b border-[var(--bomi-border)] align-top even:bg-[color-mix(in_srgb,var(--bomi-paper)_35%,transparent)]"
                >
                  <td className="px-3 py-2.5 align-middle text-[var(--bomi-text)]">
                    <p className="text-xs text-[var(--bomi-text-muted)]">
                      {formatDateTimeWithDisplay(row.occurred_at, timeDisplay)}
                    </p>
                    <p className="mt-0.5 font-medium capitalize text-[var(--bomi-ink)]">
                      {formatValue(row.action)} ·{" "}
                      <span className="font-normal text-[var(--bomi-text-muted)]">
                        {formatValue(row.object_type).replace(/_/g, " ")}
                      </span>
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-[var(--bomi-text-muted)] sm:hidden">
                      {formatValue(row.actor_label)}
                    </p>
                  </td>
                  <td className="hidden px-3 py-2.5 align-middle sm:table-cell">
                    {formatValue(row.actor_label)}
                  </td>
                  <td className="px-3 py-2.5 align-middle">
                    <button
                      type="button"
                      className="bomi-focus-ring inline-flex h-8 w-8 items-center justify-center rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)]"
                      aria-expanded={open}
                      aria-label={open ? "Hide grant audit details" : "Show grant audit details"}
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
                      <dl className="mt-2 grid gap-2 text-xs">
                        <Detail label="Actor name" value={formatValue(row.actor_label)} />
                        <Detail
                          label="Actor email"
                          value={row.actor_email ? String(row.actor_email) : "No email on file"}
                        />
                        <Detail label="Grantee (subject)" value={formatValue(row.grantee_label)} />
                        <Detail
                          label="Grantee email"
                          value={row.grantee_email ? String(row.grantee_email) : "No email on file"}
                        />
                        <Detail label="Permission / route" value={formatValue(row.permission_code)} />
                        <Detail label="What it means" value={formatValue(row.permission_meaning)} />
                        <Detail label="Scope" value={formatValue(row.scope_summary)} />
                        <Detail
                          label="Status transition"
                          value={formatValue(row.status_transition ?? row.status_after)}
                        />
                        {row.status_before && row.status_before !== "–" ? (
                          <Detail label="Status before" value={formatValue(row.status_before)} />
                        ) : null}
                        <Detail label="Status in event" value={formatValue(row.status_after)} />
                      </dl>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {pageCount > 1 ? (
        <div className="mt-3 flex items-center justify-between text-sm">
          <button
            type="button"
            disabled={safePage <= 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="bomi-btn-secondary bomi-focus-ring disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-xs text-[var(--bomi-text-muted)]">
            Page {safePage + 1} of {pageCount}
          </span>
          <button
            type="button"
            disabled={safePage >= pageCount - 1}
            onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
            className="bomi-btn-secondary bomi-focus-ring disabled:opacity-40"
          >
            Next
          </button>
        </div>
      ) : null}
    </section>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-semibold text-[var(--bomi-text-muted)]">{label}</dt>
      <dd className="mt-0.5 break-words text-[var(--bomi-text)]">{value}</dd>
    </div>
  );
}