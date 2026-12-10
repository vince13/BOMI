"use client";

import { RECORD_PANEL_ID } from "./RecordPanel";

/** Mobile-only jump link to the record panel (kitchen / service). */
export function StickyRecordJump({ label = "Record activity" }: { label?: string }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 border-t border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)]/95 p-3 backdrop-blur-sm pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden"
      data-testid="sticky-record-jump"
    >
      <a
        href={`#${RECORD_PANEL_ID}`}
        className="bomi-btn-primary bomi-focus-ring pointer-events-auto flex min-h-12 items-center justify-center no-underline"
      >
        {label}
      </a>
    </div>
  );
}