"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";

const STATUS_FILTERS = [
  { key: "", label: "All" },
  { key: "draft", label: "Draft" },
  { key: "submitted", label: "Submitted" },
  { key: "under_review", label: "Under review" },
  { key: "clarification_required", label: "Clarification" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "void", label: "Void" },
] as const;

export type FormRegisterFilterValues = {
  status: string;
  templateCode: string;
  scopeId: string;
  purchaseFrom: string;
  purchaseTo: string;
  createdFrom: string;
  createdTo: string;
  mine: boolean;
  q: string;
};

function patchSearchParams(
  current: URLSearchParams,
  patch: Record<string, string | null | undefined>,
): URLSearchParams {
  const next = new URLSearchParams(current.toString());
  for (const [key, value] of Object.entries(patch)) {
    if (value == null || value === "") next.delete(key);
    else next.set(key, value);
  }
  return next;
}

function hrefFromParams(params: URLSearchParams): string {
  const q = params.toString();
  return q ? `/forms?${q}` : "/forms";
}

function activeFilterCount(values: FormRegisterFilterValues): number {
  let n = 0;
  if (values.status) n += 1;
  if (values.templateCode) n += 1;
  if (values.scopeId) n += 1;
  if (values.purchaseFrom || values.purchaseTo) n += 1;
  if (values.createdFrom || values.createdTo) n += 1;
  if (values.mine) n += 1;
  if (values.q.trim()) n += 1;
  return n;
}

const fieldClass =
  "bomi-input bomi-focus-ring w-full min-w-0 text-sm";
const labelClass = "text-xs font-medium text-[var(--bomi-text-muted)]";

export function FormRegisterFilters({
  values,
  templates,
  nodes,
  resultCount,
}: {
  values: FormRegisterFilterValues;
  templates: { code: string; title: string }[];
  nodes: { id: string; name: string; scopeType: string }[];
  resultCount: number;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [draft, setDraft] = useState(values);

  useEffect(() => {
    setDraft(values);
  }, [
    values.status,
    values.templateCode,
    values.scopeId,
    values.purchaseFrom,
    values.purchaseTo,
    values.createdFrom,
    values.createdTo,
    values.mine,
    values.q,
  ]);

  const templateOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: { code: string; title: string }[] = [];
    for (const row of templates) {
      if (seen.has(row.code)) continue;
      seen.add(row.code);
      options.push(row);
    }
    return options.sort((a, b) => a.title.localeCompare(b.title));
  }, [templates]);

  const filterCount = activeFilterCount(values);
  const baseParams = () => new URLSearchParams(searchParams.toString());

  function apply(valuesToApply: FormRegisterFilterValues) {
    const scopeNode = nodes.find((node) => node.id === valuesToApply.scopeId);
    const next = patchSearchParams(baseParams(), {
      status: valuesToApply.status || null,
      templateCode: valuesToApply.templateCode || null,
      scopeId: valuesToApply.scopeId || null,
      scopeType:
        valuesToApply.scopeId && scopeNode ? scopeNode.scopeType : null,
      purchaseFrom: valuesToApply.purchaseFrom || null,
      purchaseTo: valuesToApply.purchaseTo || null,
      createdFrom: valuesToApply.createdFrom || null,
      createdTo: valuesToApply.createdTo || null,
      mine: valuesToApply.mine ? "1" : null,
      q: valuesToApply.q.trim() || null,
    });
    router.push(hrefFromParams(next));
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    apply(draft);
  }

  function statusHref(statusKey: string) {
    const next = patchSearchParams(baseParams(), { status: statusKey || null });
    return hrefFromParams(next);
  }

  return (
    <div className="space-y-4 rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[var(--bomi-ink)]">Find in register</p>
          <p className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">
            {resultCount} record{resultCount === 1 ? "" : "s"}
            {filterCount > 0 ? ` · ${filterCount} filter${filterCount === 1 ? "" : "s"} active` : ""}
          </p>
        </div>
        {filterCount > 0 ? (
          <Link
            href="/forms"
            className="bomi-btn-secondary bomi-focus-ring text-sm"
          >
            Clear filters
          </Link>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2" role="navigation" aria-label="Form status">
        {STATUS_FILTERS.map((filter) => {
          const active = values.status === filter.key;
          return (
            <Link
              key={filter.key || "all"}
              href={statusHref(filter.key)}
              aria-current={active ? "page" : undefined}
              className={`rounded-full border px-3 py-1 text-sm transition-colors ${
                active
                  ? "border-[var(--bomi-ink)] bg-[var(--bomi-ink)] text-white"
                  : "border-[var(--bomi-border)] bg-[var(--bomi-surface)] text-[var(--bomi-text)] hover:border-[var(--bomi-ink)]/35"
              }`}
            >
              {filter.label}
            </Link>
          );
        })}
      </div>

      <form onSubmit={onSubmit} className="space-y-4 border-t border-[var(--bomi-border)] pt-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block space-y-1">
            <span className={labelClass}>Form type</span>
            <select
              className={fieldClass}
              value={draft.templateCode}
              onChange={(event) =>
                setDraft((current) => ({ ...current, templateCode: event.target.value }))
              }
            >
              <option value="">All types</option>
              {templateOptions.map((template) => (
                <option key={template.code} value={template.code}>
                  {template.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className={labelClass}>Scope</span>
            <select
              className={fieldClass}
              value={draft.scopeId}
              onChange={(event) =>
                setDraft((current) => ({ ...current, scopeId: event.target.value }))
              }
            >
              <option value="">All scopes</option>
              {nodes.map((node) => (
                <option key={node.id} value={node.id}>
                  {node.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1 sm:col-span-2 lg:col-span-2">
            <span className={labelClass}>Serial (daily expense)</span>
            <input
              type="search"
              className={fieldClass}
              placeholder="e.g. DE-20261221"
              value={draft.q}
              onChange={(event) =>
                setDraft((current) => ({ ...current, q: event.target.value }))
              }
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block space-y-1">
            <span className={labelClass}>Purchase from</span>
            <input
              type="date"
              className={fieldClass}
              value={draft.purchaseFrom}
              onChange={(event) =>
                setDraft((current) => ({ ...current, purchaseFrom: event.target.value }))
              }
            />
          </label>
          <label className="block space-y-1">
            <span className={labelClass}>Purchase to</span>
            <input
              type="date"
              className={fieldClass}
              value={draft.purchaseTo}
              onChange={(event) =>
                setDraft((current) => ({ ...current, purchaseTo: event.target.value }))
              }
            />
          </label>
          <label className="block space-y-1">
            <span className={labelClass}>Created from</span>
            <input
              type="date"
              className={fieldClass}
              value={draft.createdFrom}
              onChange={(event) =>
                setDraft((current) => ({ ...current, createdFrom: event.target.value }))
              }
            />
          </label>
          <label className="block space-y-1">
            <span className={labelClass}>Created to</span>
            <input
              type="date"
              className={fieldClass}
              value={draft.createdTo}
              onChange={(event) =>
                setDraft((current) => ({ ...current, createdTo: event.target.value }))
              }
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-[var(--bomi-border)]"
              checked={draft.mine}
              onChange={(event) =>
                setDraft((current) => ({ ...current, mine: event.target.checked }))
              }
            />
            Only forms I created
          </label>
          <button
            type="submit"
            className="rounded-md bg-[var(--bomi-ink)] px-4 py-2 text-sm text-white"
          >
            Apply filters
          </button>
        </div>
      </form>
    </div>
  );
}