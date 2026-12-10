import type { ReactNode } from "react";

/** Groups write forms at the bottom of F&B workspace pages. */
export function FbRecordPanel({
  title = "Record activity",
  description,
  children,
}: {
  title?: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section
      className="mt-12 rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[color-mix(in_srgb,var(--bomi-paper)_40%,var(--bomi-surface-raised))] p-5 sm:p-6"
      aria-labelledby="fb-record-panel-title"
    >
      <header className="mb-5 border-b border-[var(--bomi-border)] pb-4">
        <h2 id="fb-record-panel-title" className="text-lg font-semibold text-[var(--bomi-ink)]">
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-sm leading-relaxed text-[var(--bomi-text-muted)]">{description}</p>
        ) : null}
      </header>
      <div className="flex flex-col gap-5 [&_section]:mt-0">{children}</div>
    </section>
  );
}