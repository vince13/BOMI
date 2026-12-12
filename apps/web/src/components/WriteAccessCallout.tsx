import type { ReactNode } from "react";

export function WriteAccessCallout({
  title = "No write actions for your role",
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <section
      className="mt-10 rounded-[var(--bomi-radius-md)] border border-dashed border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-4 py-4 text-sm text-[var(--bomi-text-muted)]"
      data-testid="write-access-callout"
    >
      <p className="font-medium text-[var(--bomi-text)]">{title}</p>
      <div className="mt-2">{children}</div>
    </section>
  );
}
