import type { ReactNode } from "react";

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div style={{ marginBottom: "var(--bomi-space-4)" }}>
      <label
        htmlFor={htmlFor}
        style={{
          display: "block",
          fontWeight: 600,
          fontSize: "0.875rem",
          marginBottom: "var(--bomi-space-1)",
        }}
      >
        {label}
      </label>
      {children}
      {hint && !error ? (
        <p style={{ margin: "var(--bomi-space-1) 0 0", fontSize: "0.8125rem", color: "var(--bomi-text-muted)" }}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p role="alert" style={{ margin: "var(--bomi-space-1) 0 0", fontSize: "0.8125rem", color: "var(--bomi-danger)" }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}