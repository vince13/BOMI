import type { InputHTMLAttributes } from "react";

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      style={{
        width: "100%",
        boxSizing: "border-box",
        fontFamily: "var(--bomi-font-ui)",
        fontSize: "0.875rem",
        padding: "0.5rem 0.75rem",
        borderRadius: "var(--bomi-radius-md)",
        border: "1px solid var(--bomi-border)",
        background: "#fff",
        color: "var(--bomi-text)",
        ...(props.style ?? {}),
      }}
    />
  );
}