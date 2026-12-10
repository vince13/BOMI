import type { ReactNode } from "react";

export const RECORD_PANEL_ID = "record-panel";

export function RecordPanel({
  title = "Record activity",
  description,
  children,
  className = "",
}: {
  title?: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={RECORD_PANEL_ID}
      className={`scroll-mt-28 rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[color-mix(in_srgb,var(--bomi-paper)_40%,var(--bomi-surface-raised))] p-5 sm:p-6 lg:scroll-mt-8 ${className}`}
      aria-labelledby="record-panel-title"
    >
      <header className="mb-5 border-b border-[var(--bomi-border)] pb-4">
        <h2 id="record-panel-title" className="text-lg font-semibold text-[var(--bomi-ink)]">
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