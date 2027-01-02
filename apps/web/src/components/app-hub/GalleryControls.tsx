"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

export function GalleryControls({
  eventId,
  galleryStatus,
  galleryVisibility,
  canManageGallery,
  archived,
}: {
  eventId: string;
  galleryStatus: string;
  galleryVisibility: string;
  canManageGallery: boolean;
  archived: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [status, setStatus] = useState(galleryStatus);
  const [visibility, setVisibility] = useState(galleryVisibility);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty = status !== galleryStatus || visibility !== galleryVisibility;
  const canSave = !busy && !archived && dirty;

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || busy || archived) return;
    setError("");
    setBusy(true);
    try {
      const response = await fetch(`/api/bomi/moments/events/${eventId}/gallery`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({ galleryStatus: status, galleryVisibility: visibility }),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "The gallery settings could not be saved.");
        return;
      }
      toast.success("Gallery settings updated.");
      router.refresh();
    } catch {
      setError("The gallery settings could not be saved. No changes were saved.");
    } finally {
      setBusy(false);
    }
  }

  if (!canManageGallery) {
    return (
      <p className="text-sm text-[var(--bs-muted)]">
        You need moments.gallery.manage at this business to publish or change gallery visibility.
      </p>
    );
  }

  return (
    <form onSubmit={save} className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="gallery-status" className="bs-label">
            Gallery publication
          </label>
          <select
            id="gallery-status"
            className="bs-select"
            value={status}
            disabled={busy || archived}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="suspended">Suspended</option>
            <option value="unpublished">Unpublished</option>
          </select>
        </div>
        <div>
          <label htmlFor="gallery-visibility" className="bs-label">
            Gallery access
          </label>
          <select
            id="gallery-visibility"
            className="bs-select"
            value={visibility}
            disabled={busy || archived}
            onChange={(e) => setVisibility(e.target.value)}
          >
            <option value="private">Private</option>
            <option value="restricted">Restricted (shared link)</option>
            <option value="public">Public</option>
          </select>
        </div>
      </div>
      <div className="rounded-xl border border-[var(--bs-line)] bg-white/70 p-3 text-xs leading-relaxed text-[var(--bs-muted)]">
        <p>
          <strong className="text-[var(--bs-ink)]">Private:</strong> organisers only; no public or
          share-link access.{" "}
          <strong className="text-[var(--bs-ink)]">Restricted:</strong> only people with a private
          share link you create. <strong className="text-[var(--bs-ink)]">Public:</strong> approved
          photos can appear on the public gallery and approved website pages.
        </p>
        <p className="mt-2">
          To show this event on D Sams, set publication to <strong>Published</strong> and access to{" "}
          <strong>Public</strong>. Only approved photos are ever shown; closing uploads does not
          unpublish the gallery.
        </p>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-[var(--bomi-danger)]">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          className="bs-btn bs-btn-primary disabled:opacity-50"
          disabled={busy || archived || !dirty}
        >
          {busy ? "Saving…" : dirty ? "Save gallery settings" : "Saved"}
        </button>
        {dirty ? (
          <p className="text-xs text-[var(--bs-muted)]">
            {visibility === "public"
              ? "Published + Public will make the gallery visible on approved website pages."
              : visibility === "restricted"
                ? "Published + Restricted requires a share link; it stays hidden from public pages."
                : "Private galleries stay hidden from public pages and share links."}
          </p>
        ) : (
          <p className="text-xs text-[var(--bs-muted)]">No unsaved changes.</p>
        )}
      </div>
    </form>
  );
}
