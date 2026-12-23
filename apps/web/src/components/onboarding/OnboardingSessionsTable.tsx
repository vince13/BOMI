"use client";

import Link from "next/link";
import { Fragment, useMemo, useState, type ReactNode } from "react";
import type { OnboardingSessionDisplayRow } from "../../lib/onboarding-session-display-types";

const PAGE_SIZE = 10;

export function OnboardingSessionsTable({
  title,
  description,
  rows,
  empty,
}: {
  title: string;
  description?: string;
  rows: OnboardingSessionDisplayRow[];
  empty: string;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      [
        row.businessLabel,
        row.businessSubtitle,
        row.ownerLabel,
        row.status,
        row.details.scopeLabel,
        row.details.legalName,
        row.details.operatingName,
      ]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [rows, query]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const slice = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  return (
    <section
      className="mt-0 rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 shadow-[var(--bomi-shadow-sm)] sm:p-5"
      data-testid="onboarding-sessions"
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
        <span className="text-xs font-medium text-[var(--bomi-text-muted)]">
          {filtered.length} {filtered.length === 1 ? "session" : "sessions"}
        </span>
      </div>

      {rows.length > 0 ? (
        <label className="mt-3 block text-sm">
          <span className="sr-only">Search sessions</span>
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder="Search by business name, scope, or owner…"
            className="bomi-input bomi-focus-ring max-w-md"
          />
        </label>
      ) : null}

      {filtered.length === 0 ? (
        <div
          className="mt-4 rounded-[var(--bomi-radius-md)] border border-dashed border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-4 py-8 text-center"
          data-testid="empty-state"
        >
          <p className="text-sm text-[var(--bomi-text-muted)]">
            {query ? "No rows match your search." : empty}
          </p>
        </div>
      ) : (
        <>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="bg-[color-mix(in_srgb,var(--bomi-paper)_50%,var(--bomi-surface-raised))]">
                  {["Business", "Status", "Owner", "Updated", "More"].map((label) => (
                    <th
                      key={label}
                      scope="col"
                      className="border-b border-[var(--bomi-border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {slice.map((row) => {
                  const expanded = openId === row.id;
                  return (
                    <Fragment key={row.id}>
                      <tr
                        className="border-b border-[var(--bomi-border)] even:bg-[color-mix(in_srgb,var(--bomi-paper)_35%,transparent)]"
                      >
                        <td className="px-3 py-2.5 align-top">
                          <Link
                            href={row.href}
                            className="bomi-focus-ring font-semibold text-[var(--bomi-copper)] hover:underline"
                          >
                            {row.businessLabel}
                          </Link>
                          <p className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">
                            {row.businessSubtitle}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 align-top capitalize">
                          {row.status.replaceAll("_", " ")}
                        </td>
                        <td className="px-3 py-2.5 align-top">{row.ownerLabel}</td>
                        <td className="px-3 py-2.5 align-top text-xs">{row.updatedLabel}</td>
                        <td className="px-3 py-2.5 align-top">
                          <button
                            type="button"
                            className="bomi-focus-ring text-xs font-semibold text-[var(--bomi-copper)]"
                            aria-expanded={expanded}
                            onClick={() => setOpenId(expanded ? null : row.id)}
                          >
                            {expanded ? "Hide" : "More info"}
                          </button>
                        </td>
                      </tr>
                      {expanded ? (
                        <tr className="border-b border-[var(--bomi-border)]">
                          <td colSpan={5} className="bg-[var(--bomi-surface)] px-4 py-3">
                            <dl className="grid gap-2 sm:grid-cols-2">
                              <motionless>
                                <dt className="text-xs font-semibold uppercase text-[var(--bomi-text-muted)]">
                                  Scope
                                </dt>
                                <dd>{row.details.scopeLabel}</dd>
                              </motionless>
                              <motionless>
                                <dt className="text-xs font-semibold uppercase text-[var(--bomi-text-muted)]">
                                  Revision
                                </dt>
                                <dd>{row.details.revision}</dd>
                              </motionless>
                              <motionless>
                                <dt className="text-xs font-semibold uppercase text-[var(--bomi-text-muted)]">
                                  Legal name (draft)
                                </dt>
                                <dd>{row.details.legalName || "–"}</dd>
                              </motionless>
                              <motionless>
                                <dt className="text-xs font-semibold uppercase text-[var(--bomi-text-muted)]">
                                  Operating name (draft)
                                </dt>
                                <dd>{row.details.operatingName || "–"}</dd>
                              </motionless>
                              <motionless className="sm:col-span-2">
                                <dt className="text-xs font-semibold uppercase text-[var(--bomi-text-muted)]">
                                  Profile (draft)
                                </dt>
                                <dd className="text-[var(--bomi-text-muted)]">{row.details.profileSnippet}</dd>
                              </motionless>
                              <motionless>
                                <dt className="text-xs font-semibold uppercase text-[var(--bomi-text-muted)]">
                                  Owner contact (draft)
                                </dt>
                                <dd>{row.details.ownerContactSummary}</dd>
                              </motionless>
                              <motionless>
                                <dt className="text-xs font-semibold uppercase text-[var(--bomi-text-muted)]">
                                  Session login owner
                                </dt>
                                <dd>{row.ownerLabel}</dd>
                              </motionless>
                            </dl>
                            <Link
                              href={row.href}
                              className="bomi-focus-ring mt-3 inline-flex text-sm font-semibold text-[var(--bomi-copper)]"
                            >
                              Open session →
                            </Link>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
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

function motionless({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={className}>{children}</div>;
}