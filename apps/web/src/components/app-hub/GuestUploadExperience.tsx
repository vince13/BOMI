"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatEventTimeRange } from "../../lib/moments-time";

interface UploadContext {
  eventName: string;
  celebrantOrOrganizer: string;
  eventDate: string;
  startTime: string | null;
  endTime: string | null;
  categoryLabel: string;
  expiresAt: string;
  uploadMaxBytes: number;
  allowedImageTypes: string[];
  retentionDays: number;
  consentNoticeVersion: string;
  consentNoticeTitle: string;
  consentNoticeText: string;
  removalRequestUrl: string;
  eventSlug: string;
}

class UploadFailure extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly stage: "intent" | "upload" | "complete",
  ) {
    super(message);
    this.name = "UploadFailure";
  }
}

const TERMINAL_RETRY_CODES = new Set([
  "upload_session_unavailable",
  "upload_session_expired",
  "upload_checksum_mismatch",
  "upload_verification_failed",
  "upload_invalid_type",
  "upload_too_large",
  "upload_pending_limit",
  "upload_quantity_limit",
]);

interface SelectedPhoto {
  id: string;
  file: File;
  previewUrl: string;
  idempotencyKey: string;
  status: "selected" | "uploading" | "sent" | "error";
  progress: number;
  error?: string;
  errorCode?: string;
}

function newIdempotencyKey(): string {
  const cryptoApi = globalThis.crypto as
    | { randomUUID?: () => string; getRandomValues?: (array: Uint8Array) => Uint8Array }
    | undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  const bytes = new Uint8Array(16);
  if (cryptoApi?.getRandomValues) {
    cryptoApi.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function checksumHex(file: File): Promise<string | undefined> {
  try {
    if (!globalThis.crypto?.subtle) return undefined;
    const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  } catch {
    return undefined;
  }
}

function putFile(
  url: string,
  headers: Record<string, string>,
  file: File,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [key, value] of Object.entries(headers)) {
      try {
        xhr.setRequestHeader(key, value);
      } catch {
        // Ignore headers not permitted by the browser.
      }
    }
    xhr.timeout = 120_000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else
        reject(
          new UploadFailure(
            "upload_failed",
            "The photo upload did not complete. Please try again.",
            "upload",
          ),
        );
    };
    xhr.onerror = () =>
      reject(
        new UploadFailure(
          "upload_failed",
          "The connection was interrupted. Please try again.",
          "upload",
        ),
      );
    xhr.ontimeout = () =>
      reject(
        new UploadFailure(
          "upload_failed",
          "The upload timed out. Please try again.",
          "upload",
        ),
      );
    xhr.send(file);
  });
}

function consentStorageKey(context: UploadContext): string {
  return `bomi.moments.guestConsent.${context.consentNoticeVersion}.${context.eventSlug}`;
}

async function uploadPhoto(
  token: string,
  context: UploadContext,
  photo: SelectedPhoto,
  onProgress: (percent: number) => void,
): Promise<void> {
  let stage: "intent" | "upload" | "complete" = "intent";
  try {
    const checksum = await checksumHex(photo.file);
    const intentResponse = await fetch(`/api/public/moments/upload/${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-bomi-request": "1" },
      body: JSON.stringify({
        idempotencyKey: photo.idempotencyKey,
        contentType: photo.file.type,
        byteSize: photo.file.size,
        filename: photo.file.name || "photo.jpg",
        consentAccepted: true,
        consentNoticeVersion: context.consentNoticeVersion,
      }),
    });
    const intent = (await intentResponse.json().catch(() => null)) as
      | {
          uploadSessionId?: string;
          completed?: boolean;
          upload?: { url: string; headers?: Record<string, string> };
          message?: string;
          code?: string;
        }
      | null;
    if (!intentResponse.ok || !intent) {
      throw new UploadFailure(
        intent?.code ?? "intent_failed",
        intent?.message ?? "The photo could not be prepared for upload.",
        "intent",
      );
    }
    if (intent.completed) return;
    if (!intent.uploadSessionId || !intent.upload?.url) {
      throw new UploadFailure(
        "intent_failed",
        "The upload could not be prepared. Please try again.",
        "intent",
      );
    }
    stage = "upload";
    await putFile(intent.upload.url, intent.upload.headers ?? {}, photo.file, onProgress);
    stage = "complete";
    const completeResponse = await fetch(
      `/api/public/moments/upload/${encodeURIComponent(token)}/sessions/${encodeURIComponent(intent.uploadSessionId)}/complete`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify(checksum ? { checksumSha256: checksum } : {}),
      },
    );
    const completeBody = (await completeResponse.json().catch(() => null)) as
      | { message?: string; code?: string }
      | null;
    if (!completeResponse.ok) {
      throw new UploadFailure(
        completeBody?.code ?? "complete_failed",
        completeBody?.message ?? "The photo could not be confirmed.",
        "complete",
      );
    }
  } catch (error) {
    if (error instanceof UploadFailure) throw error;
    throw new UploadFailure(
      "upload_failed",
      "The upload did not complete. Please try again.",
      stage,
    );
  }
}

export function GuestUploadExperience({ token }: { token: string }) {
  const [phase, setPhase] = useState<"loading" | "unavailable" | "ready" | "uploading" | "success">(
    "loading",
  );
  const [context, setContext] = useState<UploadContext | null>(null);
  const [message, setMessage] = useState("");
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [consentSaved, setConsentSaved] = useState(false);
  const [selectionMessage, setSelectionMessage] = useState("");
  const [batchNotice, setBatchNotice] = useState("");
  const [uploadStatus, setUploadStatus] = useState("");
  const [lastBatchCount, setLastBatchCount] = useState(0);
  const captureInput = useRef<HTMLInputElement>(null);
  const chooseInput = useRef<HTMLInputElement>(null);
  const photosRef = useRef<SelectedPhoto[]>([]);
  const uploadingRef = useRef(false);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(() => {
    return () => {
      for (const photo of photosRef.current) {
        URL.revokeObjectURL(photo.previewUrl);
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch(`/api/public/moments/upload/${encodeURIComponent(token)}`, {
          cache: "no-store",
        });
        const body = (await response.json().catch(() => null)) as
          | (UploadContext & { message?: string })
          | null;
        if (cancelled) return;
        if (!response.ok || !body?.eventName) {
          setMessage(body?.message ?? "This upload link is no longer available.");
          setPhase("unavailable");
          return;
        }
        setContext(body);
        try {
          if (window.localStorage.getItem(consentStorageKey(body)) === "accepted") {
            setConsentAccepted(true);
            setConsentSaved(true);
          }
        } catch {
          // Privacy consent is still requested when storage is unavailable.
        }
        setPhase("ready");
      } catch {
        if (!cancelled) {
          setMessage("The upload page could not be loaded. Please try again.");
          setPhase("unavailable");
        }
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  function replacePhotos(next: SelectedPhoto[]) {
    photosRef.current = next;
    setPhotos(next);
  }

  function addFiles(fileList: FileList | null) {
    if (!fileList || !context || phase === "uploading") return;
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;
    const rejected: string[] = [];
    const accepted: SelectedPhoto[] = [];
    for (const file of incoming) {
      const name = file.name || "photo";
      if (!context.allowedImageTypes.includes(file.type)) {
        rejected.push(`${name}: unsupported format`);
        continue;
      }
      if (file.size < 1 || file.size > context.uploadMaxBytes) {
        rejected.push(
          `${name}: over ${(context.uploadMaxBytes / (1024 * 1024)).toFixed(1)} MB limit`,
        );
        continue;
      }
      const duplicate = photosRef.current.some(
        (item) =>
          item.file.name === file.name &&
          item.file.size === file.size &&
          item.file.lastModified === file.lastModified,
      );
      if (duplicate) {
        rejected.push(`${name}: already selected`);
        continue;
      }
      accepted.push({
        id: newIdempotencyKey(),
        file,
        previewUrl: URL.createObjectURL(file),
        idempotencyKey: newIdempotencyKey(),
        status: "selected",
        progress: 0,
      });
    }
    if (accepted.length > 0) {
      replacePhotos([...photosRef.current, ...accepted]);
      setBatchNotice("");
    }
    setSelectionMessage(
      rejected.length > 0
        ? `Some files were skipped — ${rejected.slice(0, 3).join("; ")}${rejected.length > 3 ? `; +${rejected.length - 3} more` : ""}.`
        : "",
    );
  }

  function onFileChosen(event: React.ChangeEvent<HTMLInputElement>) {
    addFiles(event.target.files);
    event.target.value = "";
  }

  function removePhoto(id: string) {
    if (phase === "uploading") return;
    const target = photosRef.current.find((photo) => photo.id === id);
    if (target) URL.revokeObjectURL(target.previewUrl);
    replacePhotos(photosRef.current.filter((photo) => photo.id !== id));
    setSelectionMessage("");
  }

  function clearPhotos() {
    if (phase === "uploading") return;
    for (const photo of photosRef.current) URL.revokeObjectURL(photo.previewUrl);
    replacePhotos([]);
    setSelectionMessage("");
    setBatchNotice("");
  }

  async function shareSelected() {
    if (
      !context ||
      uploadingRef.current ||
      phase === "uploading" ||
      photosRef.current.length === 0 ||
      !consentAccepted
    ) {
      return;
    }
    uploadingRef.current = true;
    setSelectionMessage("");
    setBatchNotice("");
    if (!consentSaved) {
      try {
        window.localStorage.setItem(consentStorageKey(context), "accepted");
      } catch {
        // Storage may be unavailable in private browsing.
      }
      setConsentSaved(true);
      setConsentAccepted(true);
    }
    setPhase("uploading");
    const batch = photosRef.current;
    let successCount = 0;
    let failureCount = 0;
    let lastFailure = "";
    const failedPhotos: SelectedPhoto[] = [];

    for (let index = 0; index < batch.length; index += 1) {
      const photo = batch[index]!;
      setUploadStatus(
        `Uploading ${index + 1} of ${batch.length} ${batch.length === 1 ? "photo" : "photos"}…`,
      );
      setPhotos((current) =>
        current.map((item) =>
          item.id === photo.id
            ? { ...item, status: "uploading", progress: 0, error: undefined, errorCode: undefined }
            : item,
        ),
      );
      try {
        await uploadPhoto(token, context, photo, (percent) => {
          setPhotos((current) =>
            current.map((item) =>
              item.id === photo.id ? { ...item, progress: percent } : item,
            ),
          );
        });
        successCount += 1;
        setPhotos((current) =>
          current.map((item) =>
            item.id === photo.id ? { ...item, status: "sent", progress: 100 } : item,
          ),
        );
      } catch (error) {
        failureCount += 1;
        const failure =
          error instanceof UploadFailure
            ? error
            : new UploadFailure(
                "upload_failed",
                "The upload did not complete. Please try again.",
                "upload",
              );
        const nextKey =
          failure.stage === "complete" && TERMINAL_RETRY_CODES.has(failure.code)
            ? newIdempotencyKey()
            : photo.idempotencyKey;
        lastFailure = failure.message;
        const failedPhoto: SelectedPhoto = {
          ...photo,
          status: "error",
          progress: 0,
          error: failure.message,
          errorCode: failure.code,
          idempotencyKey: nextKey,
        };
        failedPhotos.push(failedPhoto);
        setPhotos((current) =>
          current.map((item) => (item.id === photo.id ? failedPhoto : item)),
        );
      }
    }

    const failedIds = new Set(failedPhotos.map((item) => item.id));
    for (const photo of batch) {
      if (!failedIds.has(photo.id)) URL.revokeObjectURL(photo.previewUrl);
    }
    replacePhotos(failedPhotos);
    setUploadStatus("");
    uploadingRef.current = false;
    if (failureCount === 0) {
      setLastBatchCount(successCount);
      setPhase("success");
      return;
    }
    setPhase("ready");
    setBatchNotice(
      successCount > 0
        ? `${successCount} photo${successCount === 1 ? "" : "s"} sent, but ${failureCount} failed. Tap “Try again” to retry the failed ${failureCount === 1 ? "photo" : "photos"}. ${lastFailure}`
        : `${failureCount} photo${failureCount === 1 ? "" : "s"} failed to send. ${lastFailure}`,
    );
  }

  function resetAfterSuccess() {
    replacePhotos([]);
    setBatchNotice("");
    setSelectionMessage("");
    setLastBatchCount(0);
    setPhase("ready");
  }

  const uploading = phase === "uploading";
  const failedCount = photos.filter((photo) => photo.status === "error").length;
  const photoCount = photos.length;
  const shareDisabled = uploading || photoCount === 0 || !consentAccepted;
  const shareLabel = uploading
    ? uploadStatus || "Uploading…"
    : photoCount === 0
      ? "Share photos"
      : failedCount > 0
        ? `Try again — share ${photoCount} ${photoCount === 1 ? "photo" : "photos"}`
        : `Share ${photoCount} ${photoCount === 1 ? "photo" : "photos"}`;

  return (
    <main className="bs-shell min-h-screen bg-[#f7f3ec] px-4 py-8 text-[var(--bomi-ink)]">
      <div className="mx-auto w-full max-w-xl">
        <div className="rounded-[1.75rem] border border-[var(--bs-line)] bg-[#fffdf9] p-5 shadow-sm sm:p-8">
          {phase === "loading" ? (
            <div className="py-12 text-center text-sm text-[var(--bs-muted)]">Opening event…</div>
          ) : null}

          {phase === "unavailable" ? (
            <div className="py-6 text-center">
              <p className="bs-kicker">BOMI Moments</p>
              <h1 className="bs-display mt-2 text-3xl">This upload link is not available</h1>
              <p className="mt-3 text-sm leading-relaxed text-[var(--bs-muted)]">
                {message || "The link may have expired, been revoked, or uploads may be closed."}
              </p>
              <p className="mt-4 text-xs text-[var(--bs-muted)]">
                Ask the event organiser for a new QR code if you still want to share a photo.
              </p>
            </div>
          ) : null}

          {context && phase !== "unavailable" && phase !== "loading" ? (
            <>
              <p className="bs-kicker">
                {context.categoryLabel} · {context.eventDate}
                {formatEventTimeRange(context.startTime, context.endTime)
                  ? ` · ${formatEventTimeRange(context.startTime, context.endTime)}`
                  : ""}
              </p>
              <h1 className="bs-display mt-1 text-3xl sm:text-4xl">{context.eventName}</h1>
              <p className="mt-1 text-sm text-[var(--bs-muted)]">
                Hosted for {context.celebrantOrOrganizer}
              </p>

              {phase === "success" ? (
                <div className="mt-6 rounded-2xl border border-[#b9d8c6] bg-[#edf7f1] p-5 text-center">
                  <p className="text-3xl" aria-hidden>
                    ✓
                  </p>
                  <h2 className="bs-display mt-2 text-2xl text-[#1f6b4a]">
                    {lastBatchCount === 1
                      ? "Photo sent for review"
                      : `${lastBatchCount} photos sent for review`}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#28523d]">
                    Thank you for sharing. The organiser will review your{" "}
                    {lastBatchCount === 1 ? "photo" : "photos"} before they can appear in the event
                    gallery.
                  </p>
                  <button
                    type="button"
                    className="bs-btn bs-btn-light mt-5 min-h-12"
                    onClick={resetAfterSuccess}
                  >
                    Share more photos
                  </button>
                </div>
              ) : (
                <div className="mt-5 grid gap-4">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => captureInput.current?.click()}
                      disabled={uploading}
                      className="bs-btn bs-btn-primary min-h-14 w-full text-base disabled:opacity-50"
                    >
                      Take a photo
                    </button>
                    <button
                      type="button"
                      onClick={() => chooseInput.current?.click()}
                      disabled={uploading}
                      className="bs-btn bs-btn-light min-h-14 w-full text-base disabled:opacity-50"
                    >
                      Choose photos
                    </button>
                  </div>
                  <input
                    ref={captureInput}
                    type="file"
                    accept={context.allowedImageTypes.join(",")}
                    capture="environment"
                    className="sr-only"
                    onChange={onFileChosen}
                    disabled={uploading}
                  />
                  <input
                    ref={chooseInput}
                    type="file"
                    accept={context.allowedImageTypes.join(",")}
                    multiple
                    className="sr-only"
                    onChange={onFileChosen}
                    disabled={uploading}
                  />
                  <p className="text-center text-xs leading-relaxed text-[var(--bs-muted)]">
                    Pick one or several photos. You can add more before sharing. Up to{" "}
                    {(context.uploadMaxBytes / (1024 * 1024)).toFixed(1)} MB per photo.
                  </p>

                  {selectionMessage ? (
                    <p
                      role="alert"
                      className="rounded-xl border border-[#e7c99a] bg-[#fff7ea] p-3 text-xs text-[#7a4a12]"
                    >
                      {selectionMessage}
                    </p>
                  ) : null}

                  {photoCount > 0 ? (
                    <section className="grid gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-sm font-semibold">
                          {photoCount} {photoCount === 1 ? "photo" : "photos"} ready
                        </h2>
                        <button
                          type="button"
                          className="text-xs font-semibold text-ember underline underline-offset-2 disabled:opacity-50"
                          onClick={clearPhotos}
                          disabled={uploading}
                        >
                          Clear all
                        </button>
                      </div>
                      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                        {photos.map((photo) => (
                          <li
                            key={photo.id}
                            className="relative overflow-hidden rounded-xl border border-[var(--bs-line)] bg-white"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={photo.previewUrl}
                              alt={photo.file.name || "Selected photo preview"}
                              className="aspect-square w-full object-cover"
                            />
                            {photo.status === "uploading" ? (
                              <div className="absolute inset-0 grid place-items-center bg-black/45 p-2 text-center text-[0.65rem] font-semibold text-white">
                                {photo.progress < 100 ? `${photo.progress}%` : "Checking…"}
                              </div>
                            ) : null}
                            {photo.status === "error" ? (
                              <div
                                className="absolute inset-x-0 bottom-0 bg-[#7a2e1f]/90 px-1.5 py-1 text-center text-[0.6rem] font-semibold text-white"
                                title={photo.error}
                              >
                                Failed — try again
                              </div>
                            ) : null}
                            {!uploading ? (
                              <button
                                type="button"
                                aria-label={`Remove ${photo.file.name || "photo"}`}
                                onClick={() => removePhoto(photo.id)}
                                className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/60 text-sm leading-none text-white"
                              >
                                ×
                              </button>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </section>
                  ) : null}

                  {batchNotice ? (
                    <p
                      role="alert"
                      className="rounded-2xl border border-[#e7c99a] bg-[#fff7ea] p-4 text-sm text-[#7a4a12]"
                    >
                      {batchNotice}
                    </p>
                  ) : null}

                  {photoCount > 0 && !consentSaved ? (
                    <div className="rounded-2xl border border-[var(--bs-line)] bg-white/80 p-4 text-xs leading-relaxed text-[var(--bs-muted)]">
                      <p className="font-semibold text-[var(--bs-ink)]">{context.consentNoticeTitle}</p>
                      <p className="mt-2">{context.consentNoticeText}</p>
                      <p className="mt-2">
                        Notice version:{" "}
                        <span className="font-mono">{context.consentNoticeVersion}</span> · Retention:{" "}
                        {context.retentionDays} days after upload.{" "}
                        <Link
                          href={`${context.removalRequestUrl}?event=${encodeURIComponent(context.eventSlug)}`}
                          className="font-semibold text-ember underline underline-offset-2"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Privacy &amp; removal requests
                        </Link>
                      </p>
                      <label className="mt-3 flex items-start gap-2 text-xs font-medium text-[var(--bs-ink)]">
                        <input
                          type="checkbox"
                          className="mt-0.5 h-4 w-4"
                          checked={consentAccepted}
                          onChange={(event) => setConsentAccepted(event.target.checked)}
                          disabled={uploading}
                        />
                        <span>
                          I have read this notice and agree to share{" "}
                          {photoCount === 1 ? "this photo" : "these photos"} with the event organiser
                          for review and possible gallery publication.
                        </span>
                      </label>
                    </div>
                  ) : null}

                  {photoCount > 0 && consentSaved ? (
                    <p className="rounded-xl border border-[var(--bs-line)] bg-white/70 px-3 py-2 text-xs text-[var(--bs-muted)]">
                      ✓ Privacy notice accepted on this device — no need to tick it again for this
                      event.
                    </p>
                  ) : null}

                  {photoCount > 0 ? (
                    <div className="grid gap-2">
                      <button
                        type="button"
                        className="bs-btn bs-btn-primary min-h-14 w-full text-base disabled:opacity-50"
                        disabled={shareDisabled}
                        onClick={() => void shareSelected()}
                      >
                        {shareLabel}
                      </button>
                      {!consentAccepted ? (
                        <p className="text-center text-xs text-[var(--bs-muted)]">
                          Tick the privacy consent above once to enable sharing.
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )}
            </>
          ) : null}
        </div>
        <p className="mt-4 text-center text-[0.7rem] text-[var(--bs-muted)]">
          Photos are stored privately and reviewed by the organiser before appearing in any gallery.
          Powered by BOMI Moments ·{" "}
          {context ? (
            <Link
              href={`${context.removalRequestUrl}?event=${encodeURIComponent(context.eventSlug)}`}
              className="underline underline-offset-2"
            >
              Privacy &amp; removal requests
            </Link>
          ) : (
            <Link href="/moments/remove" className="underline underline-offset-2">
              Privacy &amp; removal requests
            </Link>
          )}
        </p>
      </div>
    </main>
  );
}
