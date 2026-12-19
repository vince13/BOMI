"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { ApiResult } from "../../lib/api.server";
import type { JsonRecord } from "../../lib/records";
import { columnLabel } from "../../lib/column-labels";
import { Unavailable, formatValue } from "../DataPanel";
import {
  MANAGEMENT_WORKFORCE_ANCHORS,
  withManagementReturn,
} from "../../lib/management-workforce-links";

const PAGE_SIZE = 10;

export type StaffLinkageEditHints = {
  canEditStaffStatus: boolean;
  canEditAssignments: boolean;
  canEditAccess: boolean;
  canLinkLoginOnPeople: boolean;
};

const COLUMNS = [
  "legal_name",
  "status",
  "position_label",
  "role_label",
  "login_label",
  "scope_type",
] as const;

export function StaffLinkageTable({
  result,
  empty = "No staff records visible. Add staff below when authorised.",
  editHints,
  returnPath = "/management/people",
}: {
  result: ApiResult<JsonRecord[]>;
  empty?: string;
  editHints: StaffLinkageEditHints;
  returnPath?: string;
}) {
  const managementHref = (anchor: string) =>
    withManagementReturn(`/management#${anchor}`, returnPath);
  const accessHref = withManagementReturn("/management/access", returnPath);
  const peopleLinkAnchor = `${returnPath}#link-login`;

  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    if (!result.ok) return [];
    const q = query.trim().toLowerCase();
    if (!q) return result.data;
    return result.data.filter((row) =>
      COLUMNS.some((key) => formatValue(row[key]).toLowerCase().includes(q)),
    );
  }, [result, query]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const slice = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const showActions =
    editHints.canEditStaffStatus ||
    editHints.canEditAssignments ||
    editHints.canEditAccess ||
    editHints.canLinkLoginOnPeople;

  return (
    <section
      className="mt-0 rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 shadow-[var(--bomi-shadow-sm)] sm:p-5"
      aria-label="Staff and login linkage"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="min-w-0 truncate text-base font-semibold text-[var(--bomi-ink)]">
          Staff and login linkage
        </h2>
        {result.ok ? (
          <span className="text-xs font-medium text-[var(--bomi-text-muted)]">
            {filtered.length} {filtered.length === 1 ? "record" : "records"}
          </span>
        ) : null}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
        This table is read-only. Use <strong className="font-medium text-[var(--bomi-ink)]">Where to change</strong>{" "}
        to open the workspace that owns each kind of update. You may need to find the person in a list
        there — links take you to the right area, not always the exact row.
      </p>

      {!result.ok ? (
        <Unavailable result={result} />
      ) : (
        <>
          {result.data.length > 0 ? (
            <label className="mt-3 block text-sm">
              <span className="sr-only">Search staff</span>
              <input
                type="search"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(0);
                }}
                placeholder="Search visible rows…"
                className="bomi-input bomi-focus-ring max-w-md"
              />
            </label>
          ) : null}
          {filtered.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--bomi-text-muted)]">
              {query ? "No rows match your search." : empty}
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="bg-[color-mix(in_srgb,var(--bomi-paper)_50%,var(--bomi-surface-raised))]">
                    {COLUMNS.map((key) => (
                      <th
                        key={key}
                        scope="col"
                        className="border-b border-[var(--bomi-border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]"
                      >
                        {columnLabel(key)}
                      </th>
                    ))}
                    {showActions ? (
                      <th
                        scope="col"
                        className="border-b border-[var(--bomi-border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]"
                      >
                        Where to change
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {slice.map((row, index) => {
                    const loginLabel = formatValue(row.login_label);
                    const needsLogin = loginLabel === "–" || loginLabel === "Not linked";
                    return (
                      <tr
                        key={String(row.id ?? index)}
                        className="border-b border-[var(--bomi-border)] align-top even:bg-[color-mix(in_srgb,var(--bomi-paper)_35%,transparent)]"
                      >
                        {COLUMNS.map((key) => (
                          <td key={key} className="px-3 py-2.5 text-[var(--bomi-text)]">
                            {formatValue(row[key])}
                          </td>
                        ))}
                        {showActions ? (
                          <td className="px-3 py-2.5 text-xs">
                            <ul className="flex flex-col gap-1.5">
                              {editHints.canEditStaffStatus ? (
                                <li>
                                  <EditLink
                                    href={managementHref(MANAGEMENT_WORKFORCE_ANCHORS.members)}
                                    label="Status (staff record)"
                                  />
                                </li>
                              ) : null}
                              {editHints.canEditAssignments ? (
                                <>
                                  <li>
                                    <EditLink
                                      href={managementHref(MANAGEMENT_WORKFORCE_ANCHORS.assignments)}
                                      label="Position & scope (assignments)"
                                    />
                                  </li>
                                  <li>
                                    <EditLink
                                      href={managementHref(
                                        MANAGEMENT_WORKFORCE_ANCHORS.assignmentReplace,
                                      )}
                                      label="Move assignment"
                                    />
                                  </li>
                                </>
                              ) : null}
                              {editHints.canEditAccess ? (
                                <li>
                                  <EditLink href={accessHref} label="Role & permissions" />
                                </li>
                              ) : null}
                              {editHints.canLinkLoginOnPeople && needsLogin ? (
                                <li>
                                  <EditLink href={peopleLinkAnchor} label="Link login (this page)" />
                                </li>
                              ) : null}
                            </ul>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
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

function EditLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="font-medium text-[var(--bomi-copper)] underline-offset-2 hover:underline">
      {label}
    </Link>
  );
}