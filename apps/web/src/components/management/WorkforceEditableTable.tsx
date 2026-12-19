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

export function WorkforceEditableTable({
  title,
  result,
  columns,
  empty = "No records are visible to this actor.",
  editable = false,
  create,
  resource,
  editFields = [],
  showLoginLinkHint = false,
}: {
  title: string;
  result: ApiResult<JsonRecord[]>;
  columns: readonly string[];
  empty?: string;
  editable?: boolean;
  create?: { label: string; form: ReactNode };
  resource: string;
  editFields?: readonly WorkforceEditField[];
  showLoginLinkHint?: boolean;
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
  const [formError, setFormError] = useState("");

  const normalized = columns.map((key) => ({ key, label: columnLabel(key) }));

  const cell = (key: string, value: unknown) => {
    if (/_at$/i.test(key)) return formatDateTimeWithDisplay(value, timeDisplay);
    return formatValue(value);
  };

  const filtered = useMemo(() => {
    if (!result.ok) return [];
    const q = query.trim().toLowerCase();
    if (!q) return result.data;
    return result.data.filter((row) =>
      normalized.some((col) => cell(col.key, row[col.key]).toLowerCase().includes(q)),
    );
  }, [result, query, normalized, timeDisplay]);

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

  return (
    <section
      className="mt-0 rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 shadow-[var(--bomi-shadow-sm)] sm:p-5"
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
          {create ? (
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

      {createOpen && create ? (
        <div className="mt-4 border-t border-[var(--bomi-border)] pt-4">{create.form}</div>
      ) : null}

      {!result.ok ? (
        <Unavailable result={result} />
      ) : (
        <>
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
              placeholder="Filter visible rows…"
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
                      {empty}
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
                              <button
                                type="button"
                                className="bomi-btn-secondary bomi-focus-ring text-xs"
                                onClick={() => startEdit(row)}
                              >
                                Edit
                              </button>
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
        </>
      )}
    </section>
  );
}