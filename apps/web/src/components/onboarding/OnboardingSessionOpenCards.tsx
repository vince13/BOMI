import Link from "next/link";
import type { ReactNode } from "react";
import type { OnboardingSessionDisplayRow } from "../../lib/onboarding-session-display-types";

export function OnboardingSessionOpenCards({ rows }: { rows: OnboardingSessionDisplayRow[] }) {
  if (rows.length === 0) return null;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {rows.map((row) => (
        <li key={row.id}>
          <Link
            href={row.href}
            className="bomi-focus-ring group flex min-h-[5.5rem] flex-col justify-between rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] px-4 py-3 shadow-[var(--bomi-shadow-sm)] transition hover:border-[var(--bomi-copper)] hover:bg-[var(--bomi-surface)] hover:shadow-[var(--bomi-shadow-md)]"
          >
            <motionless>
              <span className="text-base font-semibold text-[var(--bomi-ink)] group-hover:text-[var(--bomi-copper)]">
                {row.businessLabel}
              </span>
              <span className="mt-1 block text-xs text-[var(--bomi-text-muted)]">{row.businessSubtitle}</span>
            </motionless>
            <motionless className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="rounded-full border border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-2 py-0.5 font-medium capitalize text-[var(--bomi-text-muted)]">
                {row.status.replaceAll("_", " ")} · {row.details.revision}
              </span>
              <span className="font-semibold text-[var(--bomi-copper)]">Open session →</span>
            </motionless>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function motionless({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return <div className={className}>{children}</div>;
}