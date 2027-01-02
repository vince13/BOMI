"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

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
      else reject(new UploadFailure("upload_failed", "The photo upload did not complete. Please try again.", "upload"));
    };
    xhr.onerror = () =>
      reject(new UploadFailure("upload_failed", "The connection was interrupted. Please try again.", "upload"));
    xhr.ontimeout = () =>
      reject(new UploadFailure("upload_failed", "The upload timed out. Please try again.", "upload"));
    xhr.send(file);
  });
}

export function GuestUploadExperience({ token }: { token: string }) {
  const [phase, setPhase] = useState<"loading" | "unavailable" | "ready" | "preview" | "uploading" | "success" | "error">(
    "loading",
  );
  const [context, setContext] = useState<UploadContext | null>(null);
  const [message, setMessage] = useState("");
  const [errorCode, setErrorCode] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [progress, setProgress] = useState(0);
  const captureInput = useRef<HTMLInputElement>(null);
  const chooseInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch(`/api/public/moments/upload/${encodeURIComponent(token)}`, {
          cache: "no-store",
        });
        const body = (await response.json().catch(() => null)) as (UploadContext & { message?: string }) | null;
        if (cancelled) return;
        if (!response.ok || !body?.eventName) {
          setMessage(body?.message ?? "This upload link is no longer available.");
          setPhase("unavailable");
          return;
        }
        setContext(body);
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

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const resetSelection = useCallback(() => {
    setSelectedFile(null);
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return "";
    });
    setProgress(0);
    setErrorCode("");
    setMessage("");
    setConsentAccepted(false);
    setPhase("ready");
  }, []);

  function onFileChosen(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !context) return;
    if (!context.allowedImageTypes.includes(file.type)) {
      setMessage("Please choose a JPEG, PNG or WebP photo accepted for this event.");
      setPhase("error");
      setSelectedFile(null);
      setErrorCode("client_type");
      return;
    }
    if (file.size < 1 || file.size > context.uploadMaxBytes) {
      setMessage(
        `This photo is ${(file.size / (1024 * 1024)).toFixed(1)} MB. The limit for this event is ${(
          context.uploadMaxBytes /
          (1024 * 1024)
        ).toFixed(1)} MB.`,
      );
      setPhase("error");
      setSelectedFile(null);
      setErrorCode("client_size");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setIdempotencyKey(newIdempotencyKey());
    setMessage("");
    setErrorCode("");
    setConsentAccepted(false);
    setProgress(0);
    setPhase("preview");
  }

  async function confirmUpload() {
    if (!selectedFile || !context || !consentAccepted) return;
    setPhase("uploading");
    setMessage("");
    setErrorCode("");
    setProgress(0);
    let key = idempotencyKey || newIdempotencyKey();
    if (!idempotencyKey) setIdempotencyKey(key);
    let stage: "intent" | "upload" | "complete" = "intent";
    try {
      const checksum = await checksumHex(selectedFile);
      const intentResponse = await fetch(
        `/api/public/moments/upload/${encodeURIComponent(token)}`,
        {
          method: "POST",
          headers: { "content-type": "application/json", "x-bomi-request": "1" },
          body: JSON.stringify({
            idempotencyKey: key,
            contentType: selectedFile.type,
            byteSize: selectedFile.size,
            filename: selectedFile.name || "photo.jpg",
            consentAccepted: true,
            consentNoticeVersion: context.consentNoticeVersion,
          }),
        },
      );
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
      if (intent.completed) {
        setPhase("success");
        return;
      }
      if (!intent.uploadSessionId || !intent.upload?.url) {
        throw new UploadFailure("intent_failed", "The upload could not be prepared. Please try again.", "intent");
      }
      stage = "upload";
      await putFile(intent.upload.url, intent.upload.headers ?? {}, selectedFile, setProgress);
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
      setProgress(100);
      setPhase("success");
    } catch (error) {
      const failure =
        error instanceof UploadFailure
          ? error
          : new UploadFailure("upload_failed", "The upload did not complete. Please try again.", stage);
      if (failure.stage === "complete" && TERMINAL_RETRY_CODES.has(failure.code)) {
        key = newIdempotencyKey();
        setIdempotencyKey(key);
      }
      setErrorCode(failure.code);
      setMessage(failure.message);
      setPhase("error");
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f3ec] px-4 py-8 text-[var(--bomi-ink)]">
      <div className="mx-auto w-full max-w-xl">
        <div className="rounded-[1.75rem] border border-[var(--bs-line)] bg-[#fffdf9] p-6 shadow-sm sm:p-8">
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
                {context.startTime ? ` · ${context.startTime}` : ""}
              </p>
              <h1 className="bs-display mt-2 text-3xl sm:text-4xl">{context.eventName}</h1>
              <p className="mt-1 text-sm text-[var(--bs-muted)]">
                Hosted for {context.celebrantOrOrganizer}
              </p>

              {phase === "ready" ? (
                <div className="mt-6 grid gap-4">
                  <p className="text-sm leading-relaxed text-[var(--bs-muted)]">
                    Share a moment from the celebration. Choose a photo already on your phone, or tap
                    Capture a Moment. Your phone will ask for camera permission after you tap; this
                    page cannot open the camera automatically.
                  </p>
                  <button
                    type="button"
                    onClick={() => captureInput.current?.click()}
                    className="bs-btn bs-btn-primary min-h-14 w-full text-base"
                  >
                    Capture a Moment
                  </button>
                  <button
                    type="button"
                    onClick={() => chooseInput.current?.click()}
                    className="bs-btn bs-btn-light min-h-12 w-full text-base"
                  >
                    Upload a photo
                  </button>
                  <input
                    ref={captureInput}
                    type="file"
                    accept={context.allowedImageTypes.join(",")}
                    capture="environment"
                    className="sr-only"
                    onChange={onFileChosen}
                  />
                  <input
                    ref={chooseInput}
                    type="file"
                    accept={context.allowedImageTypes.join(",")}
                    className="sr-only"
                    onChange={onFileChosen}
                  />
                  <p className="text-xs leading-relaxed text-[var(--bs-muted)]">
                    Photos are stored privately and reviewed by the organiser before appearing in any
                    gallery. Please only share photos you are comfortable contributing. If you appear
                    in a photo and want it removed, use the{" "}
                    <Link
                      href={`${context.removalRequestUrl}?event=${encodeURIComponent(context.eventSlug)}`}
                      className="font-semibold text-ember underline underline-offset-2"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      privacy and removal request page
                    </Link>
                    .
                  </p>
                  <p className="text-[0.7rem] text-[var(--bs-muted)]">
                    Up to {(context.uploadMaxBytes / (1024 * 1024)).toFixed(1)} MB per photo. Powered
                    by BOMI Moments.
                  </p>
                </div>
              ) : null}

              {phase === "preview" || phase === "uploading" || phase === "error" ? (
                <div className="mt-6 grid gap-4">
                  {previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previewUrl}
                      alt="Selected photo preview"
                      className="max-h-[55vh] w-full rounded-2xl border border-[var(--bs-line)] object-contain bg-white"
                    />
                  ) : null}
                  {selectedFile ? (
                    <p className="text-xs text-[var(--bs-muted)]">
                      {selectedFile.name || "Photo"} · {(selectedFile.size / 1024).toFixed(0)} KB ·{" "}
                      {selectedFile.type.replace("image/", "").toUpperCase()}
                    </p>
                  ) : null}

                  {phase === "uploading" ? (
                    <div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#eadfd3]">
                        <div
                          className="h-full rounded-full bg-[var(--bs-accent)] transition-all"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                      <p className="mt-2 text-center text-xs text-[var(--bs-muted)]">
                        {progress < 100 ? `Uploading… ${progress}%` : "Verifying your photo…"}
                      </p>
                    </div>
                  ) : null}

                  {phase === "error" ? (
                    <div role="alert" className="rounded-2xl border border-[#e7c99a] bg-[#fff7ea] p-4 text-sm text-[#7a4a12]">
                      {message}
                    </div>
                  ) : null}

                  {phase === "preview" && context ? (
                    <div className="rounded-2xl border border-[var(--bs-line)] bg-white/80 p-4 text-xs leading-relaxed text-[var(--bs-muted)]">
                      <p className="font-semibold text-[var(--bs-ink)]">{context.consentNoticeTitle}</p>
                      <p className="mt-2">{context.consentNoticeText}</p>
                      <p className="mt-2">
                        Notice version: <span className="font-mono">{context.consentNoticeVersion}</span>{" "}
                        · Retention: {context.retentionDays} days after upload.{" "}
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
                          disabled={phase !== "preview"}
                        />
                        <span>
                          I have read this notice and consent to sharing this photo with the event
                          organiser for review and possible gallery publication.
                        </span>
                      </label>
                    </div>
                  ) : null}

                  {phase === "preview" ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        className="bs-btn bs-btn-primary min-h-12"
                        disabled={!consentAccepted}
                        onClick={() => void confirmUpload()}
                      >
                        Confirm & upload photo
                      </button>
                      <button type="button" className="bs-btn bs-btn-light min-h-12" onClick={resetSelection} disabled={!selectedFile}>
                        Cancel
                      </button>
                    </div>
                  ) : null}

                  {phase === "error" && selectedFile && !errorCode.startsWith("client_") ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <button type="button" className="bs-btn bs-btn-primary min-h-12" onClick={() => void confirmUpload()}>
                        Try again
                      </button>
                      <button type="button" className="bs-btn bs-btn-light min-h-12" onClick={resetSelection}>
                        Choose another photo
                      </button>
                    </div>
                  ) : null}
                  {phase === "error" && errorCode.startsWith("client_") ? (
                    <button type="button" className="bs-btn bs-btn-light min-h-12" onClick={resetSelection}>
                      Choose another photo
                    </button>
                  ) : null}
                </div>
              ) : null}

              {phase === "success" ? (
                <div className="mt-6 rounded-2xl border border-[#b9d8c6] bg-[#edf7f1] p-5 text-center">
                  <p className="text-2xl" aria-hidden>
                    ✓
                  </p>
                  <h2 className="bs-display mt-2 text-2xl text-[#1f6b4a]">Photo sent for review</h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#28523d]">
                    Thank you for sharing this moment. The organiser will review it before it can
                    appear in the event gallery.
                  </p>
                  <button
                    type="button"
                    className="bs-btn bs-btn-light mt-5"
                    onClick={() => {
                      resetSelection();
                    }}
                  >
                    Upload another photo
                  </button>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
        <p className="mt-4 text-center text-[0.7rem] text-[var(--bs-muted)]">
          Powered by BOMI Moments · Event uploads close automatically if the organiser closes access.{" "}
          <Link href="/moments/remove" className="underline underline-offset-2">
            Privacy &amp; removal requests
          </Link>
        </p>
      </div>
    </main>
  );
}
