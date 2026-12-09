"use client";

import { useRouter } from "next/navigation";
import type { NodeChoice } from "../lib/organisation.server";

export function ReportingScopePanel({
  nodes,
  defaultScopeType,
  defaultScopeId,
  defaultPeriodStart,
  defaultPeriodEnd,
  basePath,
}: {
  nodes: readonly NodeChoice[];
  defaultScopeType: string;
  defaultScopeId: string;
  defaultPeriodStart: string;
  defaultPeriodEnd: string;
  basePath: string;
}) {
  const router = useRouter();
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const params = new URLSearchParams({
      scopeType: String(data.get("scopeType") ?? ""),
      scopeId: String(data.get("scopeId") ?? ""),
      periodStart: String(data.get("periodStart") ?? ""),
      periodEnd: String(data.get("periodEnd") ?? ""),
    });
    router.push(`${basePath}?${params.toString()}`);
  }
  const scoped = nodes.filter((n) => n.scopeType === defaultScopeType);
  return (
    <form
      onSubmit={onSubmit}
      className="mb-6 grid gap-3 rounded-xl border border-[var(--bomi-line)] bg-white/70 p-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      <label className="text-sm font-medium">
        Scope type
        <select
          name="scopeType"
          defaultValue={defaultScopeType}
          className="mt-1 w-full rounded border px-2 py-2"
        >
          {["business", "legal_entity", "brand", "branch", "location"].map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm font-medium">
        Scope node
        <select name="scopeId" defaultValue={defaultScopeId} className="mt-1 w-full rounded border px-2 py-2">
          {nodes.map((n) => (
            <option key={`${n.scopeType}-${n.id}`} value={n.id}>
              {n.name} ({n.scopeType})
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm font-medium">
        Period start
        <input
          type="date"
          name="periodStart"
          defaultValue={defaultPeriodStart}
          required
          className="mt-1 w-full rounded border px-2 py-2"
        />
      </label>
      <label className="text-sm font-medium">
        Period end
        <input
          type="date"
          name="periodEnd"
          defaultValue={defaultPeriodEnd}
          required
          className="mt-1 w-full rounded border px-2 py-2"
        />
      </label>
      <button
        type="submit"
        className="rounded bg-[var(--bomi-ink)] px-4 py-2 text-sm text-white sm:col-span-2 lg:col-span-4 lg:max-w-xs"
      >
        Apply period and scope
      </button>
      <p className="text-xs text-[var(--bomi-text-muted)] sm:col-span-2 lg:col-span-4">
        Scoped nodes listed: {scoped.length} for current type. Server rechecks permissions per metric.
      </p>
    </form>
  );
}