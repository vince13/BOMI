export function FbPageIntro({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <header className="mb-2">
      <p className="text-sm font-semibold uppercase tracking-wider text-[var(--bomi-copper)]">
        Food &amp; beverage operations
      </p>
      <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[var(--bomi-ink)] md:text-4xl">
        {title}
      </h1>
      <p className="mt-3 max-w-3xl text-base leading-relaxed text-[var(--bomi-muted)]">
        {description}
      </p>
    </header>
  );
}