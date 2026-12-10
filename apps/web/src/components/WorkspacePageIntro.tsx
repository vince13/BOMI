export function WorkspacePageIntro({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <header className="mb-8 border-b border-[var(--bomi-border)] pb-6">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--bomi-copper)]">
        {eyebrow}
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--bomi-ink)] sm:text-[2rem]">
        {title}
      </h1>
      <p className="mt-2 max-w-2xl text-base leading-relaxed text-[var(--bomi-text-muted)]">
        {description}
      </p>
    </header>
  );
}