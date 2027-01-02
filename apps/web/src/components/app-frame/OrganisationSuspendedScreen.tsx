"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function OrganisationSuspendedScreen({
  tenantLabel,
  canRecover,
}: {
  tenantLabel: string;
  canRecover: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function reactivate() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/bomi/organisation/tenant/status", {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        credentials: "same-origin",
        body: JSON.stringify({
          status: "active",
          reason: "Organisation reactivated from the recovery screen.",
        }),
      });
      const body = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) {
        throw new Error(body.message ?? "The organisation could not be reactivated.");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The organisation could not be reactivated.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main
      className="mx-auto grid min-h-[70vh] max-w-xl content-center gap-4 px-6 py-16"
      data-testid="organisation-suspended"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
        Organisation suspended
      </p>
      <h1 className="text-2xl font-semibold text-[var(--bomi-ink)]">{tenantLabel}</h1>
      <p className="text-sm leading-relaxed text-[var(--bomi-text-muted)]">
        This organisation is suspended. Ordinary workspace, public storefront, and recruitment
        operations are unavailable. Records, grants, and publication settings are preserved.
      </p>
      {canRecover ? (
        <button
          type="button"
          className="bomi-btn-primary w-fit"
          disabled={busy}
          onClick={() => void reactivate()}
          data-testid="reactivate-organisation"
        >
          {busy ? "Reactivating…" : "Reactivate organisation"}
        </button>
      ) : (
        <p className="text-sm" data-testid="organisation-suspended-member">
          Contact a tenant-root administrator to reactivate this organisation.
        </p>
      )}
      {error ? (
        <p className="text-sm text-[var(--bomi-danger)]" role="alert">
          {error}
        </p>
      ) : null}
    </main>
  );
}
