"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

export function RetentionControls({
  eventId,
  retentionHold,
  retentionHoldReason,
  canManageEvents,
}: {
  eventId: string;
  retentionHold: boolean;
  retentionHoldReason: string | null;
  canManageEvents: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [hold, setHold] = useState(retentionHold);
  const [reason, setReason] = useState(retentionHoldReason ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reasonValid = reason.trim().length >= 1 && reason.trim().length <= 500;
  const canSetHold = !busy && !hold && reasonValid;
  const canClearHold = !busy && hold;

  async function save(nextHold: boolean) {
    if (busy) return;
    setError("");
    if (nextHold && !reasonValid) {
      setError("A retention hold requires a reason (1–500 characters).");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`/api/bomi/moments/events/${eventId}/retention-hold`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          hold: nextHold,
          ...(nextHold ? { reason: reason.trim() } : {}),
        }),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "The retention hold could not be saved.");
        return;
      }
      setHold(nextHold);
      if (!nextHold) setReason("");
      toast.success(nextHold ? "Retention hold set." : "Retention hold cleared.");
      router.refresh();
    } catch {
      setError("The retention hold could not be saved. No changes were saved.");
    } finally {
      setBusy(false);
    }
  }

  if (!canManageEvents) {
    return (
      <p className="text-sm text-[var(--bs-muted)]">
        {hold
          ? `Retention hold active: ${retentionHoldReason ?? "No reason recorded"}.`
          : "No retention hold is active for this event."}
      </p>
    );
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${
            hold
              ? "border-[#d9a441] bg-[#fff4dd] text-[#7a4a12]"
              : "border-[var(--bs-line)] bg-white/70 text-[var(--bs-muted)]"
          }`}
        >
          {hold ? "Retention hold active" : "No retention hold"}
        </span>
        {hold ? (
          <span className="text-xs text-[var(--bs-muted)]">{retentionHoldReason}</span>
        ) : null}
      </div>
      <input
        aria-label="Retention hold reason"
        className="bs-input"
        placeholder="Reason (legal or operational hold)"
        maxLength={500}
        value={reason}
        disabled={busy || hold}
        onChange={(event) => setReason(event.target.value)}
      />
      {error ? (
        <p role="alert" className="text-sm text-[var(--bomi-danger)]">
          {error}
        </p>
      ) : null}
      <div>
        {hold ? (
          <button
            type="button"
            className="bs-btn bs-btn-light disabled:opacity-50"
            disabled={!canClearHold}
            onClick={() => void save(false)}
          >
            {busy ? "Saving…" : "Clear retention hold"}
          </button>
        ) : (
          <button
            type="button"
            className="bs-btn bs-btn-light disabled:opacity-50"
            disabled={!canSetHold}
            onClick={() => void save(true)}
          >
            {busy ? "Saving…" : "Set retention hold"}
          </button>
        )}
        {!hold && !reasonValid ? (
          <p className="text-xs text-[var(--bs-muted)]">
            Enter a reason to enable setting a retention hold.
          </p>
        ) : null}
      </div>
      <p className="text-xs leading-relaxed text-[var(--bs-muted)]">
        A hold defers automatic retention purge for every photo in this event, including removed
        photos. It does not change gallery visibility or download permissions. Clearing a hold lets
        eligible expired or removed media be purged on the next authorised retention run.
      </p>
    </div>
  );
}
