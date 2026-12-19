import Link from "next/link";
import { SurfaceCard } from "./SurfaceCard";

export function QuickActionLink({
  href,
  label,
  description,
}: {
  href: string;
  label: string;
  description?: string;
}) {
  return (
    <Link href={href} className="group block no-underline">
      <SurfaceCard
        hover
        className="relative h-full overflow-hidden border-[color-mix(in_srgb,var(--bomi-copper)_45%,var(--bomi-border))] bg-[var(--bomi-surface-raised)] pl-5 group-hover:border-[var(--bomi-copper)]"
      >
        <span
          className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-[var(--bomi-copper)]"
          aria-hidden
        />
        <span className="flex items-start justify-between gap-3">
          <span>
            <span className="text-sm font-semibold text-[var(--bomi-ink)] group-hover:text-[var(--bomi-ink)]">
              {label}
            </span>
            {description ? (
              <p className="mt-1 text-sm leading-snug text-[var(--bomi-text-muted)]">{description}</p>
            ) : null}
          </span>
          <span
            aria-hidden
            className="shrink-0 text-lg font-semibold text-[var(--bomi-copper)] transition-transform group-hover:translate-x-0.5"
          >
            →
          </span>
        </span>
      </SurfaceCard>
    </Link>
  );
}