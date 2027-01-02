"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export interface OperatingContextOption {
  tenantId: string;
  tenantLegalName: string;
  businessId: string;
  businessName: string;
  arrangement: "model_a" | "model_b";
}

export function BusinessContextSwitcher({
  contexts,
  activeTenantId,
  activeBusinessId,
  selectedBusinessUnavailable = false,
}: {
  contexts: readonly OperatingContextOption[];
  activeTenantId: string | null;
  activeBusinessId: string | null;
  selectedBusinessUnavailable?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedBusinessUnavailable) return;
    void fetch("/api/session/operating-context", { method: "DELETE" }).then(() => {
      router.refresh();
    });
  }, [selectedBusinessUnavailable, router]);
  const unavailableNotice = selectedBusinessUnavailable ? (
    <p className="mt-1 text-xs text-[var(--bomi-text-muted)]" data-testid="operating-business-unavailable">
      The previously selected operating business is suspended or archived. Choose another active business, or continue in the organisation view.
    </p>
  ) : null;

  if (contexts.length <= 1) {
    const only = contexts[0];
    if (!only) {
      return unavailableNotice ? (
        <div className="text-sm" data-testid="business-context-label">
          {unavailableNotice}
        </div>
      ) : null;
    }
    return (
      <div className="text-sm" data-testid="business-context-label">
        <span className="text-[var(--bomi-text-muted)]">Operating business</span>
        <p className="font-medium">{only.businessName}</p>
        {unavailableNotice}
      </div>
    );
  }

  const value =
    activeTenantId && activeBusinessId
      ? `${activeTenantId}:${activeBusinessId}`
      : contexts[0]
        ? `${contexts[0].tenantId}:${contexts[0].businessId}`
        : "";

  async function onChange(next: string) {
    const [tenantId, businessId] = next.split(":");
    if (!tenantId || !businessId || next === value) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/session/operating-context", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tenantId, businessId }),
      });
      const body = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (!response.ok) {
        setError(body?.message ?? "Could not switch business.");
        return;
      }
      router.refresh();
    } catch {
      setError("Could not switch business.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-w-0 text-sm" data-testid="business-context-switcher">
      <label className="text-[var(--bomi-text-muted)]" htmlFor="business-context-select">
        Operating business
      </label>
      <select
        id="business-context-select"
        data-testid="business-context-select"
        className="bomi-focus-ring mt-0.5 max-w-[min(100%,16rem)] truncate rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] px-2 py-1.5 text-sm font-medium"
        disabled={busy}
        value={value}
        onChange={(event) => void onChange(event.target.value)}
      >
        {contexts.map((ctx) => (
          <option key={`${ctx.tenantId}:${ctx.businessId}`} value={`${ctx.tenantId}:${ctx.businessId}`}>
            {ctx.arrangement === "model_a"
              ? `${ctx.businessName} (${ctx.tenantLegalName})`
              : `${ctx.businessName} — independent`}
          </option>
        ))}
      </select>
      {unavailableNotice}
      {error ? <p className="mt-1 text-xs text-[var(--bomi-danger)]">{error}</p> : null}
    </div>
  );
}