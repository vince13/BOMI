import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  actions,
  eyebrow = "Operational workspace",
}: {
  title: string;
  description: string;
  actions?: ReactNode;
  /** Short section label above the title (e.g. Home, Commerce). */
  eyebrow?: string;
}) {
  return (
    <header className="mb-8 border-b border-[var(--bomi-border)] pb-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--bomi-copper)]">
            {eyebrow}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-[2rem]">{title}</h1>
          <p className="mt-2 max-w-2xl text-base leading-relaxed text-[var(--bomi-text-muted)]">
            {description}
          </p>
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}
