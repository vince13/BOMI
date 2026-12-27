"use client";

import type { IntelligenceTabId } from "../../lib/intelligence-tabs";
import { INTELLIGENCE_TAB_LABELS } from "../../lib/intelligence-tabs";

export function IntelligenceTabNav({
  active,
  onSelect,
}: {
  active: IntelligenceTabId;
  onSelect: (tab: IntelligenceTabId) => void;
}) {
  const tabs = Object.entries(INTELLIGENCE_TAB_LABELS) as [
    IntelligenceTabId,
    (typeof INTELLIGENCE_TAB_LABELS)[IntelligenceTabId],
  ][];

  return (
    <div
      className="mt-6 -mx-1 overflow-x-auto px-1 pb-1"
      data-testid="intelligence-tab-nav"
    >
      <div
        className="flex min-w-max gap-1 rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-1 sm:gap-1.5"
        role="tablist"
        aria-label="Intelligence sections"
      >
        {tabs.map(([id, meta]) => {
          const selected = active === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              id={`intelligence-tab-${id}`}
              data-testid={`intelligence-tab-${id}`}
              aria-selected={selected}
              aria-controls={`intelligence-panel-${id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onSelect(id)}
              className={`bomi-focus-ring rounded-[var(--bomi-radius-md)] px-3 py-2 text-left transition-colors sm:px-4 ${
                selected
                  ? "bg-[var(--bomi-surface-raised)] text-[var(--bomi-ink)] shadow-[var(--bomi-shadow-sm)]"
                  : "text-[var(--bomi-text-muted)] hover:bg-[var(--bomi-surface-raised)]/60 hover:text-[var(--bomi-ink)]"
              }`}
            >
              <span className="block text-sm font-semibold leading-tight">{meta.label}</span>
              <span className="mt-0.5 hidden text-xs font-normal leading-snug text-[var(--bomi-text-muted)] sm:block">
                {meta.description}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}