"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

const STATUS_FILTERS = [
  ["all", "All"],
  ["pending", "Pending"],
  ["approved", "Approved"],
  ["rejected", "Rejected"],
  ["hidden", "Hidden"],
  ["removed", "Removed"],
] as const;

export function ModerationQueue({
  media,
  canModerate,
  canDownload,
}: {
  media: Array<{
    id: string;
    publicReference: string;
    originalFilename: string | null;
    contentType: string;
    byteSize: number;
    width: number | null;
    height: number | null;
    moderationStatus: string;
    processingStatus: string;
    moderationReason: string | null;
    uploadGrantLabel: string | null;
    retentionHold: boolean;
    retentionHoldReason: string | null;
    uploadedAt: string;
    hasThumbnail: boolean;
  }>;
  canModerate: boolean;
  canDownload: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [filter, setFilter] = useState<string>("all");
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const visible = useMemo(
    () => (filter === "all" ? media : media.filter((item) => item.moderationStatus === filter)),
    [filter, media],
  );

  async function moderate(mediaId: string, decision: string) {
    if (busyId) return;
    if (decision === "remove") {
      const confirmed = window.confirm("Remove this photo? Removed media is terminal and hidden everywhere.");
      if (!confirmed) return;
    }
    setBusyId(mediaId);
    setError("");
    try {
      const response = await fetch(`/api/bomi/moments/media/${mediaId}/moderate`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({ decision }),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "The moderation action could not be completed.");
        return;
      }
      toast.success(`Photo ${decision === "approve" ? "approved" : decision + "ed"}.`);
      router.refresh();
    } catch {
      setError("The moderation action could not be completed. No changes were saved.");
    } finally {
      setBusyId("");
    }
  }

  async function toggleHold(mediaId: string, currentlyHeld: boolean) {
    if (busyId) return;
    let reason: string | null = null;
    if (!currentlyHeld) {
      reason = window.prompt("Reason for the retention hold (required):")?.trim() ?? "";
      if (!reason) return;
    } else if (!window.confirm("Clear the retention hold for this photo?")) {
      return;
    }
    setBusyId(mediaId);
    setError("");
    try {
      const response = await fetch(`/api/bomi/moments/media/${mediaId}/retention-hold`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          hold: !currentlyHeld,
          ...(!currentlyHeld ? { reason } : {}),
        }),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "The retention hold could not be updated.");
        return;
      }
      toast.success(currentlyHeld ? "Retention hold cleared." : "Retention hold set.");
      router.refresh();
    } catch {
      setError("The retention hold could not be updated. No changes were saved.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
              filter === value
                ? "border-[var(--bs-accent)] bg-[#f8e9df] text-[var(--bs-ink)]"
                : "border-[var(--bs-line)] bg-white/70 text-[var(--bs-muted)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-[var(--bomi-danger)]">
          {error}
        </p>
      ) : null}
      {visible.length === 0 ? (
        <p className="text-sm text-[var(--bs-muted)]">No photos match this moderation view yet.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((item) => (
            <article key={item.id} className="overflow-hidden rounded-2xl border border-[var(--bs-line)] bg-white/80">
              <div className="grid h-44 place-items-center bg-[#f2e4da]">
                {item.hasThumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/moments/media/${item.id}?derivative=thumbnail`}
                    alt={`Uploaded photo ${item.publicReference}`}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <span className="text-xs text-[var(--bs-muted)]">No thumbnail available</span>
                )}
              </div>
              <div className="p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono font-semibold">{item.publicReference}</p>
                  <span className="rounded-full border border-[var(--bs-line)] px-2 py-0.5 font-semibold">
                    {item.moderationStatus}
                  </span>
                </div>
                <p className="mt-1 break-all text-[var(--bs-muted)]">
                  {item.originalFilename ?? "Photo"} · {item.contentType.replace("image/", "").toUpperCase()} ·{" "}
                  {(item.byteSize / 1024).toFixed(0)} KB
                  {item.width && item.height ? ` · ${item.width}×${item.height}` : ""}
                </p>
                <p className="mt-1 text-[var(--bs-muted)]">
                  {new Date(item.uploadedAt).toLocaleString()}
                  {item.uploadGrantLabel ? ` · ${item.uploadGrantLabel}` : ""}
                </p>
                {item.moderationReason ? (
                  <p className="mt-1 text-[var(--bs-muted)]">Note: {item.moderationReason}</p>
                ) : null}
                {item.retentionHold ? (
                  <p className="mt-1 text-[#7a4a12]">
                    Retention hold: {item.retentionHoldReason ?? "reason not recorded"}
                  </p>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {canModerate && item.moderationStatus !== "removed" ? (
                    <>
                      {item.moderationStatus !== "approved" ? (
                        <button
                          type="button"
                          className="bs-btn bs-btn-primary px-2.5 py-1 text-[0.7rem]"
                          disabled={busyId === item.id}
                          onClick={() => void moderate(item.id, "approve")}
                        >
                          Approve
                        </button>
                      ) : null}
                      {item.moderationStatus !== "rejected" ? (
                        <button
                          type="button"
                          className="bs-btn bs-btn-light px-2.5 py-1 text-[0.7rem]"
                          disabled={busyId === item.id}
                          onClick={() => void moderate(item.id, "reject")}
                        >
                          Reject
                        </button>
                      ) : null}
                      {item.moderationStatus !== "hidden" ? (
                        <button
                          type="button"
                          className="bs-btn bs-btn-light px-2.5 py-1 text-[0.7rem]"
                          disabled={busyId === item.id}
                          onClick={() => void moderate(item.id, "hide")}
                        >
                          Hide
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="bs-btn bs-btn-light px-2.5 py-1 text-[0.7rem]"
                        disabled={busyId === item.id}
                        onClick={() => void moderate(item.id, "remove")}
                      >
                        Remove
                      </button>
                    </>
                  ) : null}
                  <a
                    href={`/api/moments/media/${item.id}?derivative=original`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bs-btn bs-btn-light px-2.5 py-1 text-[0.7rem]"
                  >
                    Open original
                  </a>
                  {canDownload && item.moderationStatus === "approved" && item.processingStatus === "ready" ? (
                    <a
                      href={`/api/moments/media/${item.id}/download`}
                      className="bs-btn bs-btn-light px-2.5 py-1 text-[0.7rem]"
                    >
                      Download
                    </a>
                  ) : null}
                  {canModerate ? (
                    <button
                      type="button"
                      className="bs-btn bs-btn-light px-2.5 py-1 text-[0.7rem]"
                      disabled={busyId === item.id}
                      onClick={() => void toggleHold(item.id, item.retentionHold)}
                    >
                      {item.retentionHold ? "Release hold" : "Hold"}
                    </button>
                  ) : null}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
