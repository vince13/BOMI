"use client";

import { useEffect, useId } from "react";

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  danger = false,
  loading = false,
  errorMessage = "",
  onConfirm,
  onCancel,
  testId = "confirm-dialog",
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  errorMessage?: string;
  onConfirm: () => void;
  onCancel: () => void;
  testId?: string;
}) {
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !loading) onCancel();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" data-testid={testId}>
      <button
        type="button"
        className="absolute inset-0 bg-[var(--bomi-ink)]/40"
        aria-label="Dismiss dialog"
        disabled={loading}
        onClick={onCancel}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="relative w-full max-w-md rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-5 shadow-[var(--bomi-shadow-lg)]"
      >
        <h2 id={titleId} className="text-base font-semibold text-[var(--bomi-ink)]">
          {title}
        </h2>
        <p id={descriptionId} className="mt-2 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
          {description}
        </p>
        {errorMessage ? (
          <p
            className="mt-3 rounded-[var(--bomi-radius-md)] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
            role="alert"
            data-testid={`${testId}-error`}
          >
            {errorMessage}
          </p>
        ) : null}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            className="bomi-btn-secondary bomi-focus-ring disabled:opacity-60"
            disabled={loading}
            onClick={onCancel}
            data-testid={`${testId}-cancel`}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={
              danger
                ? "bomi-btn-secondary bomi-focus-ring border-red-300 bg-red-800 font-semibold text-white disabled:opacity-60"
                : "bomi-btn-primary bomi-focus-ring disabled:opacity-60"
            }
            disabled={loading}
            onClick={onConfirm}
            data-testid={`${testId}-confirm`}
          >
            {loading ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}