"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

interface IssuedShare {
  shareUrl: string;
  qrSvg: string;
  label: string;
  purpose: string;
  expiresAt: string;
}

export function ShareGrantsPanel({
  eventId,
  galleryStatus,
  galleryVisibility,
  grants,
  canManageGallery,
}: {
  eventId: string;
  galleryStatus: string;
  galleryVisibility: string;
  grants: Array<{
    id: string;
    label: string | null;
    purpose: string;
    status: string;
    expiresAt: string;
    revokedAt: string | null;
    createdAt: string;
  }>;
  canManageGallery: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [label, setLabel] = useState("");
  const [purpose, setPurpose] = useState<"gallery_view" | "gallery_download">("gallery_download");
  const [expiresInHours, setExpiresInHours] = useState(72);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [issued, setIssued] = useState<IssuedShare | null>(null);
  const eligible = galleryStatus === "published" && galleryVisibility === "restricted";
  const expiryValid = Number.isInteger(expiresInHours) && expiresInHours >= 1 && expiresInHours <= 720;
  const canGenerate = !busy && eligible && expiryValid;

  async function createGrant(formEvent: React.FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!canGenerate || busy) return;
    setError("");
    setBusy(true);
    try {
      const response = await fetch(`/api/bomi/moments/events/${eventId}/share-grants`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          ...(label.trim() ? { label: label.trim() } : {}),
          purpose,
          expiresInHours: Number(expiresInHours),
        }),
      });
      const body = (await response.json().catch(() => null)) as
        | {
            shareUrl?: string;
            qrSvg?: string;
            grant?: { label?: string | null; purpose?: string; expiresAt?: string };
            message?: string;
          }
        | null;
      if (!response.ok || !body?.shareUrl || !body?.qrSvg) {
        setError(body?.message ?? "The gallery share link could not be created.");
        return;
      }
      setIssued({
        shareUrl: body.shareUrl,
        qrSvg: body.qrSvg,
        label: body.grant?.label ?? label.trim(),
        purpose: body.grant?.purpose ?? purpose,
        expiresAt: body.grant?.expiresAt ?? "",
      });
      setLabel("");
      toast.success("Share link generated. Save it now — the link is only shown once.");
      router.refresh();
    } catch {
      setError("The gallery share link could not be created. No changes were saved.");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(grantId: string) {
    setError("");
    try {
      const response = await fetch(`/api/bomi/moments/share-grants/${grantId}/revoke`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({}),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "The share link could not be revoked.");
        return;
      }
      toast.success("Share link revoked.");
      router.refresh();
    } catch {
      setError("The share link could not be revoked. No changes were saved.");
    }
  }

  const qrDataUrl = issued
    ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(issued.qrSvg)}`
    : "";

  return (
    <div className="grid gap-3">
      {canManageGallery ? (
        eligible ? (
          <form onSubmit={createGrant} className="grid gap-2">
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                aria-label="Share link label"
                className="bs-input"
                placeholder="Label (e.g. For the celebrant)"
                maxLength={120}
                value={label}
                disabled={busy}
                onChange={(e) => setLabel(e.target.value)}
              />
              <select
                aria-label="Share purpose"
                className="bs-select"
                value={purpose}
                disabled={busy}
                onChange={(e) => setPurpose(e.target.value as "gallery_view" | "gallery_download")}
              >
                <option value="gallery_download">View & download</option>
                <option value="gallery_view">View only</option>
              </select>
            </div>
            <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
              <input
                aria-label="Expires in hours"
                type="number"
                min={1}
                max={720}
                className="bs-input"
                value={expiresInHours}
                disabled={busy}
                onChange={(e) => setExpiresInHours(Number(e.target.value))}
              />
              <button
                type="submit"
                className="bs-btn bs-btn-primary disabled:opacity-50"
                disabled={!canGenerate}
              >
                {busy ? "Generating…" : "Generate restricted gallery share link"}
              </button>
            </div>
            {!expiryValid ? (
              <p className="text-xs text-[var(--bs-muted)]">
                Expiry must be a whole number of hours between 1 and 720.
              </p>
            ) : null}
          </form>
        ) : (
          <p className="text-xs leading-relaxed text-[var(--bs-muted)]">
            Set the gallery to <strong>Published</strong> with <strong>Restricted</strong> visibility
            before creating a share link. Restricted links never expose the gallery through the
            public gallery or storefront routes.
          </p>
        )
      ) : (
        <p className="text-sm text-[var(--bs-muted)]">
          You need moments.gallery.manage to create or revoke gallery share links.
        </p>
      )}
      {error ? (
        <p role="alert" className="text-sm text-[var(--bomi-danger)]">
          {error}
        </p>
      ) : null}
      {issued ? (
        <div className="rounded-2xl border border-[var(--bs-line)] bg-white/80 p-4">
          <p className="bs-kicker">New restricted share link</p>
          <p className="mt-1 text-xs text-[var(--bs-muted)]">
            {issued.label || "Gallery share link"} ·{" "}
            {issued.purpose === "gallery_download" ? "view & download" : "view only"} · expires{" "}
            {issued.expiresAt ? new Date(issued.expiresAt).toLocaleString() : ""}
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-[180px_1fr]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt="Restricted gallery share QR code"
              className="h-44 w-44 rounded-xl border border-[var(--bs-line)] bg-white p-2"
            />
            <div className="grid min-w-0 gap-2 text-xs">
              <p className="break-all rounded-lg border border-[var(--bs-line)] bg-white p-2 font-mono">
                {issued.shareUrl}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="bs-btn bs-btn-light px-3 py-1.5 text-xs"
                  onClick={() => {
                    void navigator.clipboard?.writeText(issued.shareUrl);
                    toast.success("Share link copied.");
                  }}
                >
                  Copy link
                </button>
                <a
                  href={qrDataUrl}
                  download="bomi-moments-share-qr.svg"
                  className="bs-btn bs-btn-light px-3 py-1.5 text-xs"
                >
                  Download QR
                </a>
              </div>
              <p className="text-[var(--bs-muted)]">
                Shares only this event&apos;s approved photos. The link cannot administer the event or
                upload photos. Revoke it at any time; the underlying event and media are not deleted.
              </p>
            </div>
          </div>
        </div>
      ) : null}
      <div className="grid gap-2">
        {grants.length === 0 ? (
          <p className="text-sm text-[var(--bs-muted)]">No restricted share links generated yet.</p>
        ) : (
          grants.map((grant) => (
            <div
              key={grant.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--bs-line)] bg-white/70 p-3 text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold">
                  {grant.label || "Gallery share link"} ·{" "}
                  {grant.purpose === "gallery_download" ? "view & download" : "view only"}
                </p>
                <p className="text-[var(--bs-muted)]">
                  {grant.status} · expires {new Date(grant.expiresAt).toLocaleString()}
                  {grant.revokedAt ? ` · revoked ${new Date(grant.revokedAt).toLocaleString()}` : ""}
                </p>
              </div>
              {canManageGallery && grant.status === "active" ? (
                <button
                  type="button"
                  className="bs-btn bs-btn-light px-3 py-1.5 text-xs"
                  onClick={() => void revoke(grant.id)}
                >
                  Revoke
                </button>
              ) : null}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
