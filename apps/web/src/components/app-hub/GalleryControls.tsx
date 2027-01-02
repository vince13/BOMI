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

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || archived) return;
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
      <p className="text-xs text-[var(--bs-muted)]">
        Public galleries list only approved photos and only when published with public visibility.
        Closing uploads does not unpublish the gallery.
      </p>
      {error ? (
        <p role="alert" className="text-sm text-[var(--bomi-danger)]">
          {error}
        </p>
      ) : null}
      <div>
        <button type="submit" className="bs-btn bs-btn-primary" disabled={busy || archived}>
          {busy ? "Saving…" : "Save gallery settings"}
        </button>
      </div>
    </form>
  );
}
