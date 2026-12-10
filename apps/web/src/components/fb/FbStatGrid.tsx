import { SurfaceCard } from "../SurfaceCard";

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
        <div key={item.label} role="listitem">
        <SurfaceCard as="article" padding="lg">
          <p className="text-sm font-medium text-[var(--bomi-text-muted)]">{item.label}</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-[var(--bomi-ink)]">
            {item.value}
          </p>
          {item.hint ? (
            <p className="mt-2 text-xs leading-relaxed text-[var(--bomi-text-muted)]">{item.hint}</p>
          ) : null}
        </SurfaceCard>
        </div>
      ))}
    </div>
  );
}