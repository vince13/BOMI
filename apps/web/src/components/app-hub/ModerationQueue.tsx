"use client";

import { useEffect, useMemo, useState } from "react";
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

const STATUS_TONE: Record<string, string> = {
  pending: "border-[#e0bd7a] bg-[#fff4dd] text-[#7a4a12]",
  approved: "border-[#9ec9ae] bg-[#edf7f1] text-[#1f6b4a]",
  rejected: "border-[#e3b1a8] bg-[#fbebe7] text-[#8a2c1d]",
  hidden: "border-[var(--bs-line)] bg-[#f4efe8] text-[var(--bs-muted)]",
  removed: "border-[#cfc6bc] bg-[#ece7e0] text-[#5b5148]",
};

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-NG", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusLabel(status: string): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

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
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [previewId, setPreviewId] = useState<string | null>(null);
  const visible = useMemo(
    () => (filter === "all" ? media : media.filter((item) => item.moderationStatus === filter)),
    [filter, media],
  );
  const previewItem = previewId ? media.find((item) => item.id === previewId) ?? null : null;
  const counts = useMemo(() => {
    const result: Record<string, number> = { all: media.length };
    for (const item of media) {
      result[item.moderationStatus] = (result[item.moderationStatus] ?? 0) + 1;
    }
    return result;
  }, [media]);

  useEffect(() => {
    if (!previewId) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setPreviewId(null);
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [previewId]);

  function toggleExpanded(id: string) {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function moderate(mediaId: string, decision: string) {
    if (busyId) return;
    if (decision === "remove") {
      const confirmed = window.confirm(
        "Remove this photo? Removed media is terminal and hidden everywhere.",
      );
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

  function actionButtons(item: (typeof media)[number], compact = false) {
    const buttonSize = compact ? "px-2.5 py-1 text-[0.7rem]" : "px-3 py-1.5 text-xs";
    return (
      <div className="flex flex-wrap gap-1.5">
        {canModerate && item.moderationStatus !== "removed" ? (
          <>
            {item.moderationStatus !== "approved" ? (
              <button
                type="button"
                className={`bs-btn bs-btn-primary disabled:opacity-50 ${buttonSize}`}
                disabled={busyId === item.id}
                onClick={() => void moderate(item.id, "approve")}
              >
                Approve
              </button>
            ) : null}
            {item.moderationStatus !== "rejected" ? (
              <button
                type="button"
                className={`bs-btn bs-btn-light disabled:opacity-50 ${buttonSize}`}
                disabled={busyId === item.id}
                onClick={() => void moderate(item.id, "reject")}
              >
                Reject
              </button>
            ) : null}
            {item.moderationStatus !== "hidden" ? (
              <button
                type="button"
                className={`bs-btn bs-btn-light disabled:opacity-50 ${buttonSize}`}
                disabled={busyId === item.id}
                onClick={() => void moderate(item.id, "hide")}
              >
                Hide
              </button>
            ) : null}
            <button
              type="button"
              className={`bs-btn bs-btn-light disabled:opacity-50 ${buttonSize} border-[#e3b1a8] text-[#8a2c1d]`}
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
          className={`bs-btn bs-btn-light ${buttonSize}`}
        >
          Open original
        </a>
        {canDownload && item.moderationStatus === "approved" && item.processingStatus === "ready" ? (
          <a
            href={`/api/moments/media/${item.id}/download`}
            className={`bs-btn bs-btn-light ${buttonSize}`}
          >
            Download
          </a>
        ) : null}
        {canModerate ? (
          <button
            type="button"
            className={`bs-btn bs-btn-light disabled:opacity-50 ${buttonSize}`}
            disabled={busyId === item.id}
            onClick={() => void toggleHold(item.id, item.retentionHold)}
          >
            {item.retentionHold ? "Release hold" : "Hold"}
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map(([value, label]) => {
          const count = counts[value] ?? 0;
          const active = filter === value;
          return (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              aria-pressed={active}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? "border-[var(--bs-accent)] bg-[#f8e9df] text-[var(--bs-ink)]"
                  : "border-[var(--bs-line)] bg-white/70 text-[var(--bs-muted)] hover:bg-white"
              }`}
            >
              {label}
              <span className="ml-1.5 opacity-70">{count}</span>
            </button>
          );
        })}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-[var(--bomi-danger)]">
          {error}
        </p>
      ) : null}
      {visible.length === 0 ? (
        <p className="text-sm text-[var(--bs-muted)]">No photos match this moderation view yet.</p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((item) => {
            const expanded = expandedIds.has(item.id);
            const dimensions = item.width && item.height ? `${item.width}×${item.height}` : null;
            const tone =
              STATUS_TONE[item.moderationStatus] ??
              "border-[var(--bs-line)] bg-white/70 text-[var(--bs-muted)]";
            return (
              <article
                key={item.id}
                className="flex min-w-0 flex-col overflow-hidden rounded-[1.35rem] border border-[var(--bs-line)] bg-[#fffdf9] shadow-[0_1px_2px_rgba(14,26,36,0.04)]"
              >
                <div className="relative bg-[#eee4d6]">
                  {item.hasThumbnail ? (
                    <button
                      type="button"
                      onClick={() => setPreviewId(item.id)}
                      className="group block aspect-[4/3] w-full cursor-zoom-in overflow-hidden"
                      aria-label={`Open larger preview of ${item.publicReference}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/moments/media/${item.id}?derivative=thumbnail`}
                        alt={`Uploaded photo ${item.publicReference}`}
                        className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.015]"
                        loading="lazy"
                        decoding="async"
                      />
                    </button>
                  ) : (
                    <div className="grid aspect-[4/3] w-full place-items-center text-xs text-[var(--bs-muted)]">
                      No thumbnail available
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold" title={item.originalFilename ?? "Photo"}>
                        {item.originalFilename ?? "Photo"}
                      </p>
                      <p className="mt-0.5 font-mono text-[0.68rem] text-[var(--bs-muted)]">
                        {item.publicReference}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[0.68rem] font-semibold ${tone}`}
                    >
                      {statusLabel(item.moderationStatus)}
                    </span>
                  </div>

                  <p className="text-xs text-[var(--bs-muted)]">
                    {item.contentType.replace("image/", "").toUpperCase()}
                    {dimensions ? ` · ${dimensions}` : ""} · {formatFileSize(item.byteSize)}
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    {item.hasThumbnail ? (
                      <button
                        type="button"
                        className="bs-btn bs-btn-light px-3 py-1.5 text-xs"
                        onClick={() => setPreviewId(item.id)}
                      >
                        Preview photo
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="rounded-full px-2 py-1 text-xs font-semibold text-[var(--bs-muted)] underline-offset-2 hover:bg-white/70 hover:underline"
                      aria-expanded={expanded}
                      onClick={() => toggleExpanded(item.id)}
                    >
                      {expanded ? "Hide details" : "More details"}
                    </button>
                  </div>

                  {expanded ? (
                    <dl className="grid gap-2 rounded-xl border border-[var(--bs-line)] bg-white/70 p-3 text-xs">
                      <div className="flex justify-between gap-3">
                        <dt className="text-[var(--bs-muted)]">Uploaded</dt>
                        <dd className="text-right font-medium">{formatDateTime(item.uploadedAt)}</dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-[var(--bs-muted)]">Source</dt>
                        <dd className="text-right font-medium">
                          {item.uploadGrantLabel || "Guest upload"}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-[var(--bs-muted)]">Processing</dt>
                        <dd className="text-right font-medium">{statusLabel(item.processingStatus)}</dd>
                      </div>
                      {item.moderationReason ? (
                        <div>
                          <dt className="text-[var(--bs-muted)]">Moderation note</dt>
                          <dd className="mt-0.5 leading-relaxed">{item.moderationReason}</dd>
                        </div>
                      ) : null}
                      {item.retentionHold ? (
                        <div>
                          <dt className="text-[#7a4a12]">Retention hold</dt>
                          <dd className="mt-0.5 leading-relaxed text-[#7a4a12]">
                            {item.retentionHoldReason ?? "Reason not recorded"}
                          </dd>
                        </div>
                      ) : null}
                    </dl>
                  ) : null}

                  <div className="mt-auto border-t border-[var(--bs-line)] pt-3">
                    {actionButtons(item, true)}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {previewItem ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[#0e1a24]/75 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Photo preview ${previewItem.publicReference}`}
        >
          <button
            type="button"
            className="absolute inset-0 cursor-default"
            aria-label="Close preview"
            onClick={() => setPreviewId(null)}
          />
          <div className="relative z-10 flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-[1.5rem] border border-white/15 bg-[#fffdf9] shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--bs-line)] px-4 py-3 sm:px-5">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">
                  {previewItem.originalFilename ?? "Photo"}
                </p>
                <p className="font-mono text-[0.68rem] text-[var(--bs-muted)]">
                  {previewItem.publicReference} · {statusLabel(previewItem.moderationStatus)}
                </p>
              </div>
              <button
                type="button"
                className="bs-btn bs-btn-light px-3 py-1.5 text-xs"
                onClick={() => setPreviewId(null)}
                autoFocus
              >
                Close
              </button>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center bg-[#15191c] p-3 sm:p-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/moments/media/${previewItem.id}?derivative=original`}
                alt={`Uploaded photo ${previewItem.publicReference}`}
                className="max-h-[62vh] max-w-full rounded-lg object-contain sm:max-h-[68vh]"
              />
            </div>
            <div className="grid gap-3 border-t border-[var(--bs-line)] px-4 py-3 sm:px-5">
              <p className="text-xs text-[var(--bs-muted)]">
                {previewItem.contentType.replace("image/", "").toUpperCase()}
                {previewItem.width && previewItem.height
                  ? ` · ${previewItem.width}×${previewItem.height}`
                  : ""}{" "}
                · {formatFileSize(previewItem.byteSize)} · {formatDateTime(previewItem.uploadedAt)}
              </p>
              {actionButtons(previewItem)}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
