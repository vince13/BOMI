import type { ReactNode } from "react";

export function FieldLabel({
  htmlFor,
  children,
  required = true,
}: {
  htmlFor: string;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <label htmlFor={htmlFor} className="block text-sm font-medium text-[var(--bomi-ink)]">
      {children}
      {required ? (
        <>
          <span aria-hidden="true" className="ml-1 text-red-700">
            *
          </span>
          <span className="sr-only"> (required)</span>
        </>
      ) : (
        <span className="ml-1 text-xs font-normal text-[var(--bomi-text-muted)]">(optional)</span>
      )}
    </label>
  );
}

export function FieldHelp({
  id,
  children,
  className = "",
}: {
  id: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      id={id}
      className={`mt-1 text-xs leading-relaxed text-[var(--bomi-text-muted)] ${className}`}
    >
      {children}
    </p>
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-1.5 text-sm font-medium text-red-800">
      {message}
    </p>
  );
}

export function describedBy(...ids: Array<string | false | null | undefined>): string | undefined {
  const value = ids.filter(Boolean).join(" ");
  return value || undefined;
}

export function FormAlert({ message, testId }: { message: string; testId?: string }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      data-testid={testId ?? "intelligence-form-error"}
      className="rounded-[var(--bomi-radius-md)] border border-red-300 bg-red-50 px-3.5 py-3 text-sm leading-relaxed text-red-950"
    >
      {message}
    </div>
  );
}

export function FormInfo({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-3.5 py-3 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
      {children}
    </div>
  );
}

export function FormActions({
  onCancel,
  submitLabel,
  pendingLabel,
  loading,
  submitDisabled = false,
  testId,
  cancelLabel = "Cancel",
}: {
  onCancel: () => void;
  submitLabel: string;
  pendingLabel: string;
  loading: boolean;
  submitDisabled?: boolean;
  testId?: string;
  cancelLabel?: string;
}) {
  const disabled = loading || submitDisabled;
  return (
    <div className="flex flex-col-reverse gap-2 border-t border-[var(--bomi-border)] pt-4 sm:flex-row sm:justify-end">
      <button
        type="button"
        onClick={onCancel}
        disabled={loading}
        className="bomi-btn-secondary bomi-focus-ring disabled:cursor-not-allowed disabled:opacity-60"
      >
        {cancelLabel}
      </button>
      <button
        type="submit"
        disabled={disabled}
        aria-disabled={disabled}
        className="bomi-btn-primary bomi-focus-ring disabled:cursor-not-allowed disabled:opacity-60"
        data-testid={testId ? `${testId}-submit` : undefined}
      >
        {loading ? pendingLabel : submitLabel}
      </button>
    </div>
  );
}

export function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="space-y-4 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4">
      <legend className="px-1 text-sm font-semibold text-[var(--bomi-ink)]">{title}</legend>
      {description ? (
        <p className="text-xs leading-relaxed text-[var(--bomi-text-muted)]">{description}</p>
      ) : null}
      {children}
    </fieldset>
  );
}
