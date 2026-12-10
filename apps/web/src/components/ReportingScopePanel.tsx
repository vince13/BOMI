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
      className="mb-6 grid gap-3 rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-5 shadow-[var(--bomi-shadow-sm)] sm:grid-cols-2 lg:grid-cols-4"
    >
      <label className="text-sm font-medium">
        Scope type
        <select
          name="scopeType"
          defaultValue={defaultScopeType}
          className="bomi-input bomi-focus-ring"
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
        <select name="scopeId" defaultValue={defaultScopeId} className="bomi-input bomi-focus-ring">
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
          className="bomi-input bomi-focus-ring"
        />
      </label>
      <label className="text-sm font-medium">
        Period end
        <input
          type="date"
          name="periodEnd"
          defaultValue={defaultPeriodEnd}
          required
          className="bomi-input bomi-focus-ring"
        />
      </label>
      <button
        type="submit"
        className="bomi-btn-primary bomi-focus-ring sm:col-span-2 lg:col-span-4 lg:max-w-xs"
      >
        Apply period and scope
      </button>
      <p className="text-xs text-[var(--bomi-text-muted)] sm:col-span-2 lg:col-span-4">
        Scoped nodes listed: {scoped.length} for current type. Server rechecks permissions per metric.
      </p>
    </form>
  );
}