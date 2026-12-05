export function PageHeader({ title, description }: { title: string; description: string }) {
  return (
    <header className="mb-6">
      <p className="text-sm font-semibold uppercase tracking-wider text-[var(--bomi-copper)]">
        BOMI operational workspace
      </p>
      <h1 className="mt-2 text-3xl font-semibold">{title}</h1>
      <p className="mt-2 max-w-3xl text-[var(--bomi-muted)]">{description}</p>
    </header>
  );
}
