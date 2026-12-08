import type { CSSProperties, ReactNode } from "react";

export function Card({
  title,
  children,
  style,
}: {
  title?: string;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <section
      style={{
        background: "var(--bomi-surface-raised)",
        border: "1px solid var(--bomi-border)",
        borderRadius: "var(--bomi-radius-lg)",
        boxShadow: "var(--bomi-shadow-sm)",
        padding: "var(--bomi-space-5)",
        ...style,
      }}
    >
      {title ? (
        <h2
          className="bomi-display"
          style={{ margin: "0 0 var(--bomi-space-3)", fontSize: "1.125rem" }}
        >
          {title}
        </h2>
      ) : null}
      {children}
    </section>
  );
}