import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const variantStyle: Record<Variant, React.CSSProperties> = {
  primary: {
    background: "var(--bomi-ink)",
    color: "var(--bomi-paper)",
    border: "1px solid var(--bomi-ink)",
  },
  secondary: {
    background: "var(--bomi-surface-raised)",
    color: "var(--bomi-text)",
    border: "1px solid var(--bomi-border)",
  },
  ghost: {
    background: "transparent",
    color: "var(--bomi-text)",
    border: "1px solid transparent",
  },
  danger: {
    background: "var(--bomi-danger)",
    color: "#fff",
    border: "1px solid var(--bomi-danger)",
  },
};

export function Button({
  variant = "primary",
  loading,
  children,
  style,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  loading?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || loading}
      style={{
        fontFamily: "var(--bomi-font-ui)",
        fontSize: "0.875rem",
        fontWeight: 600,
        padding: "0.5rem 1rem",
        borderRadius: "var(--bomi-radius-md)",
        cursor: disabled || loading ? "not-allowed" : "pointer",
        opacity: disabled || loading ? 0.65 : 1,
        ...variantStyle[variant],
        ...style,
      }}
    >
      {loading ? "Please wait…" : children}
    </button>
  );
}