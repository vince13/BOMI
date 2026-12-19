import type { NodeChoice } from "../../lib/organisation.server";
import { SCOPE_LEVEL_GUIDE, type FormScopeType } from "../../lib/api-form-scope";

const SCOPE_ORDER: FormScopeType[] = [
  "legal_entity",
  "business",
  "brand",
  "branch",
  "location",
];

const SCOPE_ACCENT: Record<FormScopeType, string> = {
  tenant: "border-[var(--bomi-copper)] bg-[color-mix(in_srgb,var(--bomi-copper)_8%,var(--bomi-surface))]",
  legal_entity: "border-slate-300 bg-slate-50/80",
  business: "border-[var(--bomi-copper)]/40 bg-[color-mix(in_srgb,var(--bomi-copper)_6%,var(--bomi-surface-raised))]",
  brand: "border-violet-200 bg-violet-50/60",
  branch: "border-sky-200 bg-sky-50/60",
  location: "border-emerald-200 bg-emerald-50/60",
};

export function AccessScopesOverview({ nodes }: { nodes: readonly NodeChoice[] }) {
  const grouped = SCOPE_ORDER.map((type) => ({
    type,
    nodes: nodes.filter((node) => node.scopeType === type),
  })).filter((group) => group.nodes.length > 0);

  return (
    <div className="space-y-5">
      <div
        className={`rounded-[var(--bomi-radius-lg)] border-2 p-4 shadow-[var(--bomi-shadow-sm)] ${SCOPE_ACCENT.tenant}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
              Whole organisation
            </p>
            <p className="mt-1 text-base font-semibold text-[var(--bomi-ink)]">
              {SCOPE_LEVEL_GUIDE.tenant.label}
            </p>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-[var(--bomi-text-muted)]">
              {SCOPE_LEVEL_GUIDE.tenant.summary}
            </p>
          </div>
          <span className="rounded-full border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] px-3 py-1 text-xs font-medium text-[var(--bomi-ink)]">
            Tenant-wide grants
          </span>
        </div>
      </div>

      {grouped.length === 0 ? (
        <p className="text-sm text-[var(--bomi-text-muted)]">
          No business, branch or location nodes are visible yet. Onboarding adds the hierarchy here.
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {grouped.map(({ type, nodes: scopeNodes }) => {
            const guide = SCOPE_LEVEL_GUIDE[type];
            return (
              <section
                key={type}
                className={`rounded-[var(--bomi-radius-lg)] border p-4 shadow-[var(--bomi-shadow-sm)] ${SCOPE_ACCENT[type]}`}
              >
                <header className="mb-3 border-b border-[var(--bomi-border)]/60 pb-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                    {guide.label}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
                    {guide.summary}
                  </p>
                </header>
                <ul className="space-y-2">
                  {scopeNodes.map((node) => (
                    <li
                      key={node.id}
                      className="flex items-center gap-2 rounded-[var(--bomi-radius-md)] bg-[var(--bomi-surface-raised)]/80 px-3 py-2 text-sm"
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full bg-[var(--bomi-copper)]"
                        aria-hidden
                      />
                      <span className="font-medium text-[var(--bomi-ink)]">{node.name}</span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}