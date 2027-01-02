"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type BusinessTarget = "active" | "suspended" | "archived";
type TenantTarget = "active" | "suspended";

interface PreviewWarning {
  warnings: string[];
  willLeaveZeroActiveBusinesses?: boolean;
  transitionAllowed?: boolean;
  alreadyAtTarget?: boolean;
  counts?: Record<string, number>;
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  return (await response.json().catch(() => ({}))) as Record<string, unknown>;
}

export function BusinessLifecycleControls({
  businessId,
  businessName,
  status,
}: {
  businessId: string;
  businessName: string;
  status: string;
}) {
  const router = useRouter();
  const [target, setTarget] = useState<BusinessTarget | null>(null);
  const [preview, setPreview] = useState<PreviewWarning | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const archived = status === "archived";

  async function loadPreview(next: BusinessTarget) {
    setBusy(true);
    setError("");
    setMessage("");
    setTarget(next);
    setPreview(null);
    try {
      const response = await fetch(
        `/api/bomi/organisation/businesses/${businessId}/lifecycle-preview?targetStatus=${next}`,
        { credentials: "same-origin" },
      );
      const body = await readJson(response);
      if (!response.ok) {
        throw new Error(String(body.message ?? "Could not load the lifecycle preview."));
      }
      setPreview(body as unknown as PreviewWarning);
    } catch (err) {
      setTarget(null);
      setError(err instanceof Error ? err.message : "Could not load the lifecycle preview.");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!target || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/bomi/organisation/businesses/${businessId}/status`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        credentials: "same-origin",
        body: JSON.stringify({
          status: target,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        }),
      });
      const body = await readJson(response);
      if (!response.ok) {
        throw new Error(String(body.message ?? "Could not update the business lifecycle."));
      }
      setMessage(
        body.alreadyApplied === true
          ? `${businessName} is already ${target}.`
          : `${businessName} is now ${target}.`,
      );
      setTarget(null);
      setPreview(null);
      setReason("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the business lifecycle.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="mt-4 grid gap-3 border-t border-[var(--bomi-border)] pt-4"
      data-testid={`business-lifecycle-${businessId}`}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
        Business lifecycle · {status}
      </p>
      {archived ? (
        <p className="text-sm text-[var(--bomi-text-muted)]">
          This operating business is archived. Archival is terminal and cannot be reversed.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {status !== "suspended" ? (
            <button
              type="button"
              className="bomi-btn-secondary"
              disabled={busy}
              onClick={() => void loadPreview("suspended")}
            >
              Suspend business
            </button>
          ) : (
            <button
              type="button"
              className="bomi-btn-secondary"
              disabled={busy}
              onClick={() => void loadPreview("active")}
            >
              Reactivate business
            </button>
          )}
          <button
            type="button"
            className="bomi-btn-secondary"
            disabled={busy}
            onClick={() => void loadPreview("archived")}
          >
            Archive business
          </button>
        </div>
      )}
      {preview && target ? (
        <div
          className="grid gap-2 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] p-3 text-sm"
          data-testid="business-lifecycle-preview"
        >
          {(preview.warnings ?? []).map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
          <label className="grid gap-1">
            <span className="text-xs text-[var(--bomi-text-muted)]">Reason (optional)</span>
            <input
              className="bomi-input bomi-focus-ring"
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              disabled={busy}
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              className="bomi-btn-primary"
              disabled={busy || preview.transitionAllowed === false}
              onClick={() => void confirm()}
            >
              {busy ? "Applying…" : `Confirm ${target}`}
            </button>
            <button
              type="button"
              className="bomi-btn-secondary"
              disabled={busy}
              onClick={() => setPreview(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      {message ? (
        <p className="text-sm text-green-800" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="text-sm text-[var(--bomi-danger)]" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function TenantLifecycleControls({
  legalName,
  status,
}: {
  legalName: string;
  status: string;
}) {
  const router = useRouter();
  const [target, setTarget] = useState<TenantTarget | null>(null);
  const [preview, setPreview] = useState<PreviewWarning | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function loadPreview(next: TenantTarget) {
    setBusy(true);
    setError("");
    setTarget(next);
    setPreview(null);
    try {
      const response = await fetch(
        `/api/bomi/organisation/tenant/lifecycle-preview?targetStatus=${next}`,
        { credentials: "same-origin" },
      );
      const body = await readJson(response);
      if (!response.ok) {
        throw new Error(
          String(body.message ?? "Could not load the organisation lifecycle preview."),
        );
      }
      setPreview(body as unknown as PreviewWarning);
    } catch (err) {
      setTarget(null);
      setError(
        err instanceof Error ? err.message : "Could not load the organisation lifecycle preview.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!target || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/bomi/organisation/tenant/status", {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        credentials: "same-origin",
        body: JSON.stringify({
          status: target,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        }),
      });
      const body = await readJson(response);
      if (!response.ok) {
        throw new Error(String(body.message ?? "Could not update the organisation lifecycle."));
      }
      setPreview(null);
      setReason("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the organisation lifecycle.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="mt-4 grid gap-3 border-t border-[var(--bomi-border)] pt-4"
      data-testid="tenant-lifecycle"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
        Organisation lifecycle · {status}
      </p>
      <p className="text-sm text-[var(--bomi-text-muted)]">
        Suspension pauses the whole organisation without deleting businesses, grants, or publication
        state. Only a tenant-root administrator can reverse it.
      </p>
      <div className="flex flex-wrap gap-2">
        {status === "suspended" ? (
          <button
            type="button"
            className="bomi-btn-primary"
            disabled={busy}
            onClick={() => void loadPreview("active")}
          >
            Reactivate organisation
          </button>
        ) : (
          <button
            type="button"
            className="bomi-btn-secondary"
            disabled={busy}
            onClick={() => void loadPreview("suspended")}
          >
            Suspend organisation
          </button>
        )}
      </div>
      {preview && target ? (
        <div
          className="grid gap-2 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] p-3 text-sm"
          data-testid="tenant-lifecycle-preview"
        >
          <p>{target === "suspended" ? `Suspend ${legalName}?` : `Reactivate ${legalName}?`}</p>
          {(preview.warnings ?? []).map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
          <label className="grid gap-1">
            <span className="text-xs text-[var(--bomi-text-muted)]">Reason (optional)</span>
            <input
              className="bomi-input bomi-focus-ring"
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              disabled={busy}
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              className="bomi-btn-primary"
              disabled={busy}
              onClick={() => void confirm()}
            >
              {busy ? "Applying…" : `Confirm ${target}`}
            </button>
            <button
              type="button"
              className="bomi-btn-secondary"
              disabled={busy}
              onClick={() => setPreview(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      {error ? (
        <p className="text-sm text-[var(--bomi-danger)]" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
