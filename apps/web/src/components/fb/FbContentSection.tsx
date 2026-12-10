import type { ReactNode } from "react";

export function FbContentSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="mt-10 first:mt-0">
      <header className="mb-4">
        <h2 className="text-xl font-semibold tracking-tight text-[var(--bomi-ink)]">{title}</h2>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--bomi-text-muted)]">
            {description}
          </p>
        ) : null}
      </header>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
}