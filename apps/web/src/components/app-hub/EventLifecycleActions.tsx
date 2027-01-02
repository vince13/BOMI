"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

export function EventLifecycleActions({
  eventId,
  status,
  uploadStatus,
  canManage,
}: {
  eventId: string;
  status: string;
  uploadStatus: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function post(path: string, body: Record<string, unknown>, label: string) {
    if (busy) return;
    if (path.endsWith("/archive")) {
      const confirmed = window.confirm(
        "Archive this event? Guests can no longer upload, and the event becomes read-only.",
      );
      if (!confirmed) return;
    }
    setBusy(label);
    setError("");
    try {
      const response = await fetch(`/api/bomi/moments/events/${eventId}/${path}`, {
        method: path === "upload-access" ? "PATCH" : "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify(body),
      });
      const responseBody = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(responseBody?.message ?? "The event action could not be completed.");
        return;
      }
      toast.success("Event updated.");
      router.refresh();
    } catch {
      setError("The event action could not be completed. No changes were saved.");
    } finally {
      setBusy("");
    }
  }

  if (!canManage) {
    return (
      <p className="text-sm text-[var(--bs-muted)]">
        You need moments.events.manage at this business to change event lifecycle or upload access.
      </p>
    );
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {status === "active" ? (
          <button
            type="button"
            className="bs-btn bs-btn-light"
            disabled={Boolean(busy)}
            onClick={() => void post("suspend", { reason: "Suspended by operator" }, "suspend")}
          >
            {busy === "suspend" ? "Suspending…" : "Suspend event"}
          </button>
        ) : null}
        {status === "suspended" ? (
          <button
            type="button"
            className="bs-btn bs-btn-primary"
            disabled={Boolean(busy)}
            onClick={() => void post("reactivate", {}, "reactivate")}
          >
            {busy === "reactivate" ? "Reactivating…" : "Reactivate event"}
          </button>
        ) : null}
        {status !== "archived" ? (
          <>
            <button
              type="button"
              className="bs-btn bs-btn-light"
              disabled={Boolean(busy)}
              onClick={() =>
                void post(
                  "upload-access",
                  { uploadStatus: uploadStatus === "open" ? "closed" : "open" },
                  "upload",
                )
              }
            >
              {busy === "upload"
                ? "Updating…"
                : uploadStatus === "open"
                  ? "Close guest uploads"
                  : "Open guest uploads"}
            </button>
            <button
              type="button"
              className="bs-btn bs-btn-light"
              disabled={Boolean(busy)}
              onClick={() => void post("archive", { reason: "Archived by operator" }, "archive")}
            >
              {busy === "archive" ? "Archiving…" : "Archive event"}
            </button>
          </>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-[var(--bomi-danger)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
