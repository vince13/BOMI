"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

interface RequestItem {
  id: string;
  publicReference: string;
  mediaReference: string | null;
  reason: string;
  details: string;
  requesterName: string | null;
  requesterContact: string | null;
  status: string;
  resolutionAction: string | null;
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

function RequestRow({
  request,
  canModerate,
}: {
  request: RequestItem;
  canModerate: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [decision, setDecision] = useState(
    request.mediaReference ? "remove_media" : "resolve_no_action",
  );
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const closed = request.status === "resolved" || request.status === "declined";

  async function resolve() {
    if (busy || closed) return;
    if (decision === "remove_media") {
      const confirmed = window.confirm(
        "Remove the linked photo? Removal is terminal and hides it from every gallery and download immediately.",
      );
      if (!confirmed) return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/bomi/moments/removal-requests/${request.id}/resolve`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({ decision, ...(note.trim() ? { note: note.trim() } : {}) }),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "The removal request could not be resolved.");
        return;
      }
      toast.success("Removal request resolved.");
      router.refresh();
    } catch {
      setError("The removal request could not be resolved. No changes were saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="rounded-2xl border border-[var(--bs-line)] bg-white/75 p-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono font-semibold">{request.publicReference}</p>
        <span className="rounded-full border border-[var(--bs-line)] px-2 py-0.5 font-semibold">
          {request.status}
        </span>
      </div>
      <p className="mt-2 text-[var(--bs-muted)]">
        {request.reason}
        {request.mediaReference ? ` · ${request.mediaReference}` : " · event-level request"} ·{" "}
        {new Date(request.createdAt).toLocaleString()}
      </p>
      <p className="mt-2 whitespace-pre-wrap text-[var(--bs-ink)]">{request.details}</p>
      {request.requesterName || request.requesterContact ? (
        <p className="mt-1 text-[var(--bs-muted)]">
          From: {request.requesterName ?? "Anonymous"}
          {request.requesterContact ? ` · ${request.requesterContact}` : ""}
        </p>
      ) : null}
      {closed ? (
        <p className="mt-2 text-[var(--bs-muted)]">
          Resolved: {request.resolutionAction}
          {request.resolutionNote ? ` — ${request.resolutionNote}` : ""}
        </p>
      ) : canModerate ? (
        <div className="mt-3 grid gap-2">
          <select
            aria-label={`Decision for ${request.publicReference}`}
            className="bs-select"
            value={decision}
            disabled={busy}
            onChange={(event) => setDecision(event.target.value)}
          >
            {request.mediaReference ? (
              <>
                <option value="remove_media">Remove photo (terminal)</option>
                <option value="hide_media">Hide photo</option>
                <option value="reject_media">Reject photo</option>
              </>
            ) : null}
            <option value="resolve_no_action">Resolve without photo action</option>
            <option value="decline">Decline request</option>
          </select>
          <input
            aria-label={`Resolution note for ${request.publicReference}`}
            className="bs-input"
            placeholder="Internal resolution note (optional)"
            maxLength={1000}
            value={note}
            disabled={busy}
            onChange={(event) => setNote(event.target.value)}
          />
          {error ? (
            <p role="alert" className="text-sm text-[var(--bomi-danger)]">
              {error}
            </p>
          ) : null}
          <div>
            <button
              type="button"
              className="bs-btn bs-btn-primary px-3 py-1.5 text-xs"
              disabled={busy}
              onClick={() => void resolve()}
            >
              {busy ? "Saving…" : "Record decision"}
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-2 text-[var(--bs-muted)]">
          You need moments.media.moderate to resolve removal requests.
        </p>
      )}
    </article>
  );
}

export function RemovalRequestsPanel({
  requests,
  canModerate,
}: {
  requests: RequestItem[];
  canModerate: boolean;
}) {
  return (
    <div className="grid gap-3">
      {requests.length === 0 ? (
        <p className="text-sm text-[var(--bs-muted)]">No privacy or removal requests yet.</p>
      ) : (
        requests.map((request) => (
          <RequestRow key={request.id} request={request} canModerate={canModerate} />
        ))
      )}
    </div>
  );
}
