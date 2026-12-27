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
    <div className="mt-6" data-testid="intelligence-tab-nav">
      <div
        className="grid grid-cols-2 gap-1 rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-1 min-[820px]:grid-cols-3 min-[1100px]:grid-cols-5 sm:gap-1.5"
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
              className={`bomi-focus-ring min-w-0 rounded-[var(--bomi-radius-md)] px-2 py-2 text-left transition-colors sm:px-3 ${
                selected
                  ? "bg-[var(--bomi-surface-raised)] text-[var(--bomi-ink)] shadow-[var(--bomi-shadow-sm)]"
                  : "text-[var(--bomi-text-muted)] hover:bg-[var(--bomi-surface-raised)]/60 hover:text-[var(--bomi-ink)]"
              }`}
            >
              <span className="block text-xs font-semibold leading-tight sm:text-sm">{meta.label}</span>
              <span className="mt-0.5 line-clamp-2 text-[10px] font-normal leading-snug text-[var(--bomi-text-muted)] min-[820px]:text-xs">
                {meta.description}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}