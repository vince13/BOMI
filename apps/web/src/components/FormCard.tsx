import type { ReactNode } from "react";

/** Standalone form block matching ApiForm visual language. */
export function FormCard({
  title,
  description,
  children,
  className = "mt-0",
  id,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={`rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 shadow-[var(--bomi-shadow-sm)] sm:p-5 ${id ? "scroll-mt-24" : ""} ${className}`}
    >
      <h2 className="text-base font-semibold text-[var(--bomi-ink)]">{title}</h2>
      {description ? (
        <p className="mt-1 text-sm leading-relaxed text-[var(--bomi-text-muted)]">{description}</p>
      ) : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}