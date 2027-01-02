"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../ToastProvider";

interface IssuedGrant {
  uploadUrl: string;
  qrSvg: string;
  label: string;
  expiresAt: string;
}

export function UploadGrantsPanel({
  eventId,
  grants,
  canManage,
}: {
  eventId: string;
  grants: Array<{
    id: string;
    label: string | null;
    status: string;
    expiresAt: string;
    revokedAt: string | null;
    createdAt: string;
  }>;
  canManage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [label, setLabel] = useState("");
  const [expiresInHours, setExpiresInHours] = useState(72);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [issued, setIssued] = useState<IssuedGrant | null>(null);
  const expiryValid = Number.isInteger(expiresInHours) && expiresInHours >= 1 && expiresInHours <= 720;
  const canGenerate = !busy && canManage && expiryValid;

  async function createGrant(formEvent: React.FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!canGenerate || busy) return;
    setError("");
    setBusy(true);
    try {
      const response = await fetch(`/api/bomi/moments/events/${eventId}/upload-grants`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({
          ...(label.trim() ? { label: label.trim() } : {}),
          expiresInHours: Number(expiresInHours),
        }),
      });
      const body = (await response.json().catch(() => null)) as
        | {
            token?: string;
            uploadUrl?: string;
            qrSvg?: string;
            grant?: { label?: string | null; expiresAt?: string };
            message?: string;
          }
        | null;
      if (!response.ok || !body?.uploadUrl || !body?.qrSvg) {
        setError(body?.message ?? "The guest upload QR could not be generated.");
        return;
      }
      setIssued({
        uploadUrl: body.uploadUrl,
        qrSvg: body.qrSvg,
        label: body.grant?.label ?? label.trim(),
        expiresAt: body.grant?.expiresAt ?? "",
      });
      setLabel("");
      toast.success("Guest upload QR generated. Save or print it now — the link is only shown once.");
      router.refresh();
    } catch {
      setError("The guest upload QR could not be generated. No changes were saved.");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(grantId: string) {
    setError("");
    try {
      const response = await fetch(`/api/bomi/moments/upload-grants/${grantId}/revoke`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({}),
      });
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(body?.message ?? "The upload link could not be revoked.");
        return;
      }
      toast.success("Guest upload link revoked.");
      router.refresh();
    } catch {
      setError("The upload link could not be revoked. No changes were saved.");
    }
  }

  const qrDataUrl = issued
    ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(issued.qrSvg)}`
    : "";

  return (
    <div className="grid gap-3">
      {canManage ? (
        <form onSubmit={createGrant} className="grid gap-2">
          <div className="grid gap-2 sm:grid-cols-[1fr_140px]">
            <input
              aria-label="Upload link label"
              className="bs-input"
              placeholder="Label (e.g. Table 4)"
              maxLength={120}
              value={label}
              disabled={busy}
              onChange={(e) => setLabel(e.target.value)}
            />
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
          </div>
          <button
            type="submit"
            className="bs-btn bs-btn-primary disabled:opacity-50"
            disabled={!canGenerate}
          >
            {busy ? "Generating…" : "Generate QR code & guest upload link"}
          </button>
          {!expiryValid ? (
            <p className="text-xs text-[var(--bs-muted)]">
              Expiry must be a whole number of hours between 1 and 720.
            </p>
          ) : null}
        </form>
      ) : (
        <p className="text-sm text-[var(--bs-muted)]">
          You need moments.events.manage to create or revoke guest upload links.
        </p>
      )}
      {error ? (
        <p role="alert" className="text-sm text-[var(--bomi-danger)]">
          {error}
        </p>
      ) : null}
      {issued ? (
        <div className="rounded-2xl border border-[var(--bs-line)] bg-white/80 p-4">
          <p className="bs-kicker">New guest upload QR</p>
          <p className="mt-1 text-xs text-[var(--bs-muted)]">
            {issued.label || "Guest upload link"} · expires{" "}
            {issued.expiresAt ? new Date(issued.expiresAt).toLocaleString() : ""}
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-[180px_1fr]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrDataUrl}
              alt="Event guest upload QR code"
              className="h-44 w-44 rounded-xl border border-[var(--bs-line)] bg-white p-2"
            />
            <div className="grid min-w-0 gap-2 text-xs">
              <p className="break-all rounded-lg border border-[var(--bs-line)] bg-white p-2 font-mono">
                {issued.uploadUrl}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="bs-btn bs-btn-light px-3 py-1.5 text-xs"
                  onClick={() => {
                    void navigator.clipboard?.writeText(issued.uploadUrl);
                    toast.success("Upload link copied.");
                  }}
                >
                  Copy link
                </button>
                <a
                  href={qrDataUrl}
                  download="bomi-moments-upload-qr.svg"
                  className="bs-btn bs-btn-light px-3 py-1.5 text-xs"
                >
                  Download QR
                </a>
              </div>
              <p className="text-[var(--bs-muted)]">
                This QR opens the guest upload page. The link is not stored in recoverable form; if
                lost, revoke it and generate a new one.
              </p>
            </div>
          </div>
        </div>
      ) : null}
      <div className="grid gap-2">
        {grants.length === 0 ? (
          <p className="text-sm text-[var(--bs-muted)]">No guest upload links generated yet.</p>
        ) : (
          grants.map((grant) => (
            <div
              key={grant.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--bs-line)] bg-white/70 p-3 text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold">{grant.label || "Guest upload link"}</p>
                <p className="text-[var(--bs-muted)]">
                  {grant.status} · expires {new Date(grant.expiresAt).toLocaleString()}
                  {grant.revokedAt ? ` · revoked ${new Date(grant.revokedAt).toLocaleString()}` : ""}
                </p>
              </div>
              {canManage && grant.status === "active" ? (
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
