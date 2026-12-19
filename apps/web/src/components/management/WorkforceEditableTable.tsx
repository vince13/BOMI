"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { ApiResult } from "../../lib/api.server";
import type { JsonRecord } from "../../lib/records";
import { columnLabel } from "../../lib/column-labels";
import { useBusinessTimeDisplay } from "../TimeZoneProvider";
import { formatDateTimeWithDisplay } from "../../lib/format";
import { Unavailable, formatValue } from "../DataPanel";
import { useToast } from "../ToastProvider";

const PAGE_SIZE = 10;

export type WorkforceEditField = {
  key: string;
  type: "text" | "select" | "textarea";
  options?: readonly string[];
};

export type WorkforceStatusPartition = {
  /** Row field that holds lifecycle status (usually `status`). */
  statusKey: string;
  activeValues: readonly string[];
  archiveValues: readonly string[];
  /** PATCH value used by **Restore to active** in the archive view. */
  restoreValue: string;
};

type RecordScope = "active" | "archive";

export function WorkforceEditableTable({
  title,
  result,
  columns,
  empty = "No records are visible to this actor.",
  emptyArchive = "Nothing here yet. When you archive a record, it moves here and stays out of your active list.",
  editable = false,
  create,
  resource,
  editFields = [],
  showLoginLinkHint = false,
  statusPartition,
  anchorId,
}: {
  title: string;
  result: ApiResult<JsonRecord[]>;
  columns: readonly string[];
  empty?: string;
  emptyArchive?: string;
  editable?: boolean;
  create?: { label: string; form: ReactNode };
  resource: string;
  editFields?: readonly WorkforceEditField[];
  showLoginLinkHint?: boolean;
  statusPartition?: WorkforceStatusPartition;
  /** Hash target for deep links from People and other workspaces. */
  anchorId?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const timeDisplay = useBusinessTimeDisplay();
  const [createOpen, setCreateOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [formError, setFormError] = useState("");
  const [recordScope, setRecordScope] = useState<RecordScope>("active");

  const rowStatus = (row: JsonRecord) => String(row[statusPartition?.statusKey ?? "status"] ?? "");

  const { activeRows, archiveRows } = useMemo(() => {
    if (!result.ok || !statusPartition) {
      return { activeRows: result.ok ? result.data : [], archiveRows: [] as JsonRecord[] };
    }
    const active = new Set(statusPartition.activeValues);
    const archive = new Set(statusPartition.archiveValues);
    const activeRows: JsonRecord[] = [];
    const archiveRows: JsonRecord[] = [];
    for (const row of result.data) {
      const status = rowStatus(row);
      if (archive.has(status)) archiveRows.push(row);
      else if (active.has(status)) activeRows.push(row);
      else activeRows.push(row);
    }
    return { activeRows, archiveRows };
  }, [result, statusPartition]);

  const scopedRows = statusPartition
    ? recordScope === "archive"
      ? archiveRows
      : activeRows
    : result.ok
      ? result.data
      : [];

  const displayColumns = useMemo(() => {
    if (!statusPartition || recordScope !== "active") return columns;
    return columns.filter((key) => key !== statusPartition.statusKey);
  }, [columns, statusPartition, recordScope]);

  const normalized = displayColumns.map((key) => ({ key, label: columnLabel(key) }));

  const cell = (key: string, value: unknown) => {
    if (/_at$/i.test(key)) return formatDateTimeWithDisplay(value, timeDisplay);
    return formatValue(value);
  };

  const filtered = useMemo(() => {
    if (!result.ok) return [];
    const q = query.trim().toLowerCase();
    if (!q) return scopedRows;
    return scopedRows.filter((row) =>
      normalized.some((col) => cell(col.key, row[col.key]).toLowerCase().includes(q)),
    );
  }, [result.ok, scopedRows, query, normalized, timeDisplay]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const slice = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  function startEdit(row: JsonRecord) {
    setEditingId(String(row.id));
    setDraft(
      Object.fromEntries(
        editFields.map((field) => [field.key, String(row[field.key] ?? "")]),
      ),
    );
    setFormError("");
  }

  function cancelEdit() {
    setEditingId(null);
    setFormError("");
  }

  const canSaveEdit =
    !busy &&
    editFields.every((field) => {
      const value = draft[field.key] ?? "";
      if (field.type === "text" || field.type === "textarea") return value.trim().length > 0;
      return value.length > 0;
    });

  async function saveEdit(memberId: string) {
    if (!canSaveEdit) return;
    setBusy(true);
    setBusyId(memberId);
    setFormError("");
    const body: Record<string, string> = {};
    for (const field of editFields) {
      const apiKey = field.key === "legal_name" ? "legalName" : field.key;
      let value = draft[field.key] ?? "";
      if (field.type === "text" || field.type === "textarea") value = value.trim();
      body[apiKey] = value;
    }
    try {
      const response = await fetch(
        `/api/bomi/workforce/${resource}/${encodeURIComponent(memberId)}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json", "x-bomi-request": "1" },
          credentials: "same-origin",
          body: JSON.stringify(body),
        },
      );
      const payload = (await response.json()) as { message?: string };
      if (!response.ok) {
        setFormError(payload.message ?? "The update was refused.");
        return;
      }
      toast.success("Saved. The change is recorded in the audit log.");
      cancelEdit();
      router.refresh();
    } catch {
      setFormError("The update could not be completed.");
    } finally {
      setBusy(false);
      setBusyId(null);
    }
  }

  const canRestore =
    editable &&
    statusPartition &&
    recordScope === "archive" &&
    editFields.some((f) => f.key === statusPartition.statusKey);

  async function restoreRecord(memberId: string) {
    if (!statusPartition || !canRestore) return;
    setBusy(true);
    setBusyId(memberId);
    setFormError("");
    try {
      const response = await fetch(
        `/api/bomi/workforce/${resource}/${encodeURIComponent(memberId)}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json", "x-bomi-request": "1" },
          credentials: "same-origin",
          body: JSON.stringify({ status: statusPartition.restoreValue }),
        },
      );
      const payload = (await response.json()) as { message?: string };
      if (!response.ok) {
        toast.error(payload.message ?? "Restore was refused.");
        return;
      }
      toast.success("Restored to active. The change is recorded in the audit log.");
      cancelEdit();
      router.refresh();
    } catch {
      toast.error("Restore could not be completed.");
    } finally {
      setBusy(false);
      setBusyId(null);
    }
  }

  function renderEditControl(field: WorkforceEditField) {
    if (field.type === "select") {
      return (
        <select
          className="bomi-input bomi-focus-ring"
          value={draft[field.key] ?? ""}
          onChange={(event) => setDraft((d) => ({ ...d, [field.key]: event.target.value }))}
          aria-label={columnLabel(field.key)}
        >
          {field.options?.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      );
    }
    if (field.type === "textarea") {
      return (
        <textarea
          className="bomi-input bomi-focus-ring min-h-16 w-full min-w-[12rem]"
          value={draft[field.key] ?? ""}
          onChange={(event) => setDraft((d) => ({ ...d, [field.key]: event.target.value }))}
          aria-label={columnLabel(field.key)}
        />
      );
    }
    return (
      <input
        className="bomi-input bomi-focus-ring w-full min-w-[10rem]"
        value={draft[field.key] ?? ""}
        onChange={(event) => setDraft((d) => ({ ...d, [field.key]: event.target.value }))}
        aria-label={columnLabel(field.key)}
      />
    );
  }

  const sectionSurface =
    statusPartition && recordScope === "archive"
      ? "border-dashed border-[var(--bomi-border)] bg-[var(--bomi-surface)]"
      : "border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)]";

  return (
    <section
      id={anchorId}
      className={`mt-0 scroll-mt-24 rounded-[var(--bomi-radius-lg)] border p-4 shadow-[var(--bomi-shadow-sm)] sm:p-5 ${sectionSurface}`}
      aria-label={title}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="min-w-0 truncate text-base font-semibold text-[var(--bomi-ink)]">{title}</h2>
        <div className="flex items-center gap-3">
          {result.ok && (
            <span className="text-xs font-medium text-[var(--bomi-text-muted)]">
              {filtered.length} {filtered.length === 1 ? "record" : "records"}
            </span>
          )}
          {create && recordScope === "active" ? (
            <button
              type="button"
              className="bomi-btn-secondary bomi-focus-ring text-xs"
              aria-expanded={createOpen}
              onClick={() => setCreateOpen((open) => !open)}
            >
              {createOpen ? "Close" : create.label}
            </button>
          ) : null}
        </div>
      </div>

      {statusPartition && result.ok ? (
        <div
          className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
          role="group"
          aria-label={`${title} — active or archive`}
        >
          <div
            className="inline-flex rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-0.5"
            role="tablist"
            aria-label={`${title} lists`}
          >
            <button
              type="button"
              role="tab"
              id={`${resource}-tab-active`}
              aria-selected={recordScope === "active"}
              aria-controls={`${resource}-panel`}
              className={`bomi-focus-ring rounded-[calc(var(--bomi-radius-md)-2px)] px-3 py-1.5 text-xs font-medium transition-colors ${
                recordScope === "active"
                  ? "bg-[var(--bomi-surface-raised)] text-[var(--bomi-ink)] shadow-[var(--bomi-shadow-sm)]"
                  : "text-[var(--bomi-text-muted)] hover:text-[var(--bomi-ink)]"
              }`}
              onClick={() => {
                setRecordScope("active");
                setPage(0);
                setCreateOpen(false);
                cancelEdit();
              }}
            >
              Active
              <span className="ml-1.5 tabular-nums text-[var(--bomi-text-muted)]">
                {activeRows.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              id={`${resource}-tab-archive`}
              aria-selected={recordScope === "archive"}
              aria-controls={`${resource}-panel`}
              className={`bomi-focus-ring rounded-[calc(var(--bomi-radius-md)-2px)] px-3 py-1.5 text-xs font-medium transition-colors ${
                recordScope === "archive"
                  ? "bg-[var(--bomi-surface-raised)] text-[var(--bomi-ink)] shadow-[var(--bomi-shadow-sm)]"
                  : "text-[var(--bomi-text-muted)] hover:text-[var(--bomi-ink)]"
              }`}
              onClick={() => {
                setRecordScope("archive");
                setPage(0);
                setCreateOpen(false);
                cancelEdit();
              }}
            >
              Archive
              <span className="ml-1.5 tabular-nums text-[var(--bomi-text-muted)]">
                {archiveRows.length}
              </span>
            </button>
          </div>
          {recordScope === "archive" ? (
            <p className="text-xs text-[var(--bomi-text-muted)]">
              Archived records stay in history and out of day-to-day pickers. Restore when you need
              them again.
            </p>
          ) : archiveRows.length > 0 ? (
            <button
              type="button"
              className="bomi-focus-ring text-left text-xs font-medium text-[var(--bomi-text-muted)] underline-offset-2 hover:text-[var(--bomi-ink)] hover:underline"
              onClick={() => {
                setRecordScope("archive");
                setPage(0);
                cancelEdit();
              }}
            >
              {archiveRows.length} archived — open archive
            </button>
          ) : null}
        </div>
      ) : null}

      {editable ? (
        <p className="mt-2 text-xs text-[var(--bomi-text-muted)]">
          Edits apply at the record&apos;s organisational scope. Changes are written to the tenant
          audit log (Evidence &amp; audit).
          {showLoginLinkHint ? (
            <>
              {" "}
              To attach a sign-in account, use{" "}
              <Link href="/management/people" className="font-medium text-[var(--bomi-ink)]">
                People &amp; team
              </Link>
              .
            </>
          ) : null}
        </p>
      ) : null}

      {createOpen && create && recordScope === "active" ? (
        <div className="mt-4 border-t border-[var(--bomi-border)] pt-4">{create.form}</div>
      ) : null}

      {!result.ok ? (
        <Unavailable result={result} />
      ) : (
        <div id={`${resource}-panel`} role="tabpanel" aria-labelledby={`${resource}-tab-${recordScope}`}>
          <label className="mt-4 block text-xs font-medium text-[var(--bomi-text-muted)]">
            Search
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(0);
              }}
              className="bomi-input bomi-focus-ring mt-1 w-full max-w-md"
              placeholder={
                recordScope === "archive" ? "Search archive…" : "Search active records…"
              }
            />
          </label>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--bomi-border)] text-xs uppercase tracking-wide text-[var(--bomi-text-muted)]">
                  {normalized.map((col) => (
                    <th key={col.key} className="px-2 py-2 font-medium">
                      {col.label}
                    </th>
                  ))}
                  {editable ? <th className="px-2 py-2 font-medium">Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {slice.length === 0 ? (
                  <tr>
                    <td
                      colSpan={normalized.length + (editable ? 1 : 0)}
                      className="px-2 py-6 text-center text-[var(--bomi-text-muted)]"
                    >
                      {recordScope === "archive" ? emptyArchive : empty}
                    </td>
                  </tr>
                ) : (
                  slice.map((row) => {
                    const id = String(row.id);
                    const isEditing = editingId === id;
                    const fieldKeys = new Set(editFields.map((f) => f.key));
                    return (
                      <tr key={id} className="border-b border-[var(--bomi-border)]/80 align-top">
                        {normalized.map((col) => (
                          <td key={col.key} className="px-2 py-2">
                            {isEditing && fieldKeys.has(col.key) ? (
                              renderEditControl(
                                editFields.find((f) => f.key === col.key) ?? {
                                  key: col.key,
                                  type: "text",
                                },
                              )
                            ) : (
                              cell(col.key, row[col.key])
                            )}
                          </td>
                        ))}
                        {editable ? (
                          <td className="px-2 py-2">
                            {isEditing ? (
                              <div className="flex flex-col gap-2">
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    className="bomi-btn-primary bomi-focus-ring text-xs disabled:cursor-not-allowed"
                                    disabled={!canSaveEdit}
                                    onClick={() => saveEdit(id)}
                                  >
                                    {busy ? "Saving…" : "Save"}
                                  </button>
                                  <button
                                    type="button"
                                    className="bomi-btn-secondary bomi-focus-ring text-xs"
                                    onClick={cancelEdit}
                                  >
                                    Cancel
                                  </button>
                                </div>
                                {formError ? (
                                  <p className="text-xs text-red-800" role="alert">
                                    {formError}
                                  </p>
                                ) : null}
                              </div>
                            ) : (
                              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                                {canRestore ? (
                                  <button
                                    type="button"
                                    className="bomi-btn-primary bomi-focus-ring text-xs disabled:cursor-not-allowed"
                                    disabled={busy}
                                    onClick={() => restoreRecord(id)}
                                  >
                                    {busyId === id ? "Restoring…" : "Restore to active"}
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  className="bomi-btn-secondary bomi-focus-ring text-xs"
                                  onClick={() => startEdit(row)}
                                >
                                  {recordScope === "archive" ? "Edit in archive" : "Edit"}
                                </button>
                              </div>
                            )}
                          </td>
                        ) : null}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {pageCount > 1 ? (
            <div className="mt-3 flex items-center justify-end gap-2 text-xs">
              <button
                type="button"
                className="bomi-btn-secondary bomi-focus-ring"
                disabled={safePage <= 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                Previous
              </button>
              <span className="text-[var(--bomi-text-muted)]">
                Page {safePage + 1} of {pageCount}
              </span>
              <button
                type="button"
                className="bomi-btn-secondary bomi-focus-ring"
                disabled={safePage >= pageCount - 1}
                onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
              >
                Next
              </button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}