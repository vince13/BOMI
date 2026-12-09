"use client";

import { useState } from "react";
import {
  EvidenceDownloadError,
  downloadEvidenceOriginal,
  mapDownloadErrorMessage,
} from "../lib/evidence-download.client";

type Phase = "idle" | "preparing" | "downloading" | "success" | "error";

export function EvidenceDownloadButton({
  evidenceId,
  fileName,
  disabled,
  disabledReason,
  compact,
}: {
  evidenceId: string;
  fileName: string;
  disabled?: boolean;
  disabledReason?: string;
  compact?: boolean;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [errorMessage, setErrorMessage] = useState("");

  async function runDownload() {
    setPhase("preparing");
    setErrorMessage("");
    try {
      setPhase("downloading");
      await downloadEvidenceOriginal(evidenceId, fileName);
      setPhase("success");
      window.setTimeout(() => setPhase("idle"), 4000);
    } catch (error) {
      setPhase("error");
      if (error instanceof EvidenceDownloadError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage(mapDownloadErrorMessage("service_unavailable"));
      }
    }
  }

  const blocked = disabled || phase === "preparing" || phase === "downloading";
  const label =
    phase === "preparing"
      ? "Preparing…"
      : phase === "downloading"
        ? "Downloading…"
        : phase === "success"
          ? "Download started"
          : "Download original";

  return (
    <div className={compact ? "" : "mt-4"}>
      <button
        type="button"
        disabled={blocked}
        onClick={() => void runDownload()}
        data-testid={`evidence-download-${evidenceId}`}
        className="rounded-md border border-[var(--bomi-ink)] bg-[var(--bomi-ink)] px-3 py-2 text-sm text-white disabled:opacity-50"
      >
        {label}
      </button>
      {disabled && disabledReason ? (
        <p className="mt-2 text-sm text-[var(--bomi-text-muted)]" role="status">
          {disabledReason}
        </p>
      ) : null}
      {phase === "error" ? (
        <div
          className="mt-2 rounded border border-red-200 bg-red-50 p-2 text-sm text-red-900"
          role="alert"
          data-testid="evidence-download-error"
        >
          <p>{errorMessage}</p>
          <button
            type="button"
            className="mt-2 underline"
            onClick={() => {
              setPhase("idle");
              void runDownload();
            }}
          >
            Try again
          </button>
        </div>
      ) : null}
      {phase === "success" ? (
        <p className="mt-2 text-sm text-[var(--bomi-good)]" role="status" data-testid="evidence-download-success">
          Secure download started. Presigned links are short-lived and are not shown in the page.
        </p>
      ) : null}
    </div>
  );
}