import { SCOPE_LEVEL_GUIDE, type FormScopeType } from "../lib/api-form-scope";

export function ScopeLevelGuideDetails({
  activeScopeType,
  className = "",
}: {
  activeScopeType: FormScopeType;
  className?: string;
}) {
  return (
    <details
      className={`rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-3 py-2 text-xs ${className}`}
    >
      <summary className="cursor-pointer font-medium text-[var(--bomi-ink)]">
        What do the levels mean?
      </summary>
      <dl className="mt-2 space-y-2">
        {(Object.keys(SCOPE_LEVEL_GUIDE) as FormScopeType[]).map((type) => {
          const active = type === activeScopeType;
          return (
            <div
              key={type}
              className={
                active
                  ? "rounded-[var(--bomi-radius-md)] border border-[var(--bomi-copper)]/50 bg-[color-mix(in_srgb,var(--bomi-copper)_12%,var(--bomi-surface))] px-2 py-1.5"
                  : ""
              }
            >
              <dt className="flex flex-wrap items-center gap-2">
                <span
                  className={
                    active
                      ? "inline-flex rounded-full bg-[var(--bomi-copper)] px-2.5 py-0.5 text-[0.7rem] font-semibold text-[var(--bomi-paper)]"
                      : "font-medium text-[var(--bomi-ink)]"
                  }
                >
                  {SCOPE_LEVEL_GUIDE[type].label}
                </span>
                {active ? (
                  <span className="text-[0.65rem] font-semibold uppercase tracking-[0.08em] text-[var(--bomi-copper)]">
                    Selected level
                  </span>
                ) : null}
              </dt>
              <dd className={active ? "mt-1 text-[var(--bomi-ink)]" : "text-[var(--bomi-muted)]"}>
                {SCOPE_LEVEL_GUIDE[type].summary}
              </dd>
            </div>
          );
        })}
      </dl>
    </details>
  );
}