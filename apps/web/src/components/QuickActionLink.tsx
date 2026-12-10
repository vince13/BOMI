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
      <SurfaceCard hover className="h-full">
        <span className="text-sm font-semibold text-[var(--bomi-text)] group-hover:text-[var(--bomi-ink)]">
          {label}
        </span>
        {description ? (
          <p className="mt-1 text-sm leading-snug text-[var(--bomi-text-muted)]">{description}</p>
        ) : null}
      </SurfaceCard>
    </Link>
  );
}