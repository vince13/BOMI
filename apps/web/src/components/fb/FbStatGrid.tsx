export function FbStatGrid({
  items,
}: {
  items: readonly { label: string; value: string | number; hint?: string }[];
}) {
  return (
    <div
      className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      data-testid="fb-stat-grid"
      role="list"
    >
      {items.map((item) => (
        <article
          key={item.label}
          role="listitem"
          className="rounded-xl border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-5 shadow-sm"
        >
          <p className="text-sm font-medium text-[var(--bomi-text-muted)]">{item.label}</p>
          <p className="mt-2 font-display text-3xl font-semibold tabular-nums text-[var(--bomi-ink)]">
            {item.value}
          </p>
          {item.hint ? (
            <p className="mt-2 text-xs text-[var(--bomi-text-muted)]">{item.hint}</p>
          ) : null}
        </article>
      ))}
    </div>
  );
}