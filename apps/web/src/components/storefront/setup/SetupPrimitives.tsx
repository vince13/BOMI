import Link from "next/link";
import type { ReactNode } from "react";
import type { SetupStep } from "../../../lib/storefront-workspace.server";

export function StatusPill({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "good" | "warn" | "accent";
  children: ReactNode;
}) {
  const styles: Record<string, string> = {
    neutral: "border-[#d8cfc2] bg-white/70 text-[#5d574f]",
    good: "border-[#b9d8c6] bg-[#edf7f1] text-[#1f6b4a]",
    warn: "border-[#e7c99a] bg-[#fff7ea] text-[#8a5a12]",
    accent: "border-[#e4bda8] bg-[#f8e9df] text-[#9c4a28]",
  };
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 overflow-hidden rounded-full border px-2.5 py-1 text-[0.68rem] font-semibold ${styles[tone]}`}
    >
      <span className="min-w-0 truncate">{children}</span>
    </span>
  );
}

export function Checklist({
  steps,
  compact = false,
}: {
  steps: readonly SetupStep[];
  compact?: boolean;
}) {
  return (
    <ol className="grid gap-1">
      {steps.map((step, index) => (
        <li key={step.id}>
          <Link href={step.href} className={`bs-step items-start ${compact ? "py-2" : ""}`}>
            <span
              className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[0.65rem] font-bold ${
                step.complete
                  ? "bg-[#1f6b4a] text-white"
                  : "border border-[#d8cfc2] bg-white text-[#6c675f]"
              }`}
            >
              {step.complete ? "✓" : index + 1}
            </span>
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[var(--bs-ink)]">{step.title}</span>
                {step.complete ? (
                  <span className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-[#1f6b4a]">
                    Done
                  </span>
                ) : (
                  <span className="text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-[var(--bs-accent)]">
                    Next
                  </span>
                )}
              </span>
              {!compact ? (
                <span className="mt-0.5 block text-xs leading-relaxed text-[var(--bs-muted)]">
                  {step.description}
                </span>
              ) : null}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

export function CompletionRing({
  steps,
  size = 64,
}: {
  steps: readonly SetupStep[];
  size?: number;
}) {
  const completed = steps.filter((step) => step.complete).length;
  const percent = steps.length === 0 ? 0 : Math.round((completed / steps.length) * 100);
  return (
    <div className="flex items-center gap-3">
      <div
        className="relative grid shrink-0 place-items-center rounded-full"
        style={{
          width: size,
          height: size,
          background: `conic-gradient(var(--bs-accent) ${percent}%, #e9e1d5 0)`,
        }}
        aria-label={`${completed} of ${steps.length} setup steps complete`}
      >
        <span className="grid h-[78%] w-[78%] place-items-center rounded-full bg-[var(--bs-surface)] text-sm font-semibold">
          {percent}%
        </span>
      </div>
      <div>
        <p className="text-sm font-semibold">
          {completed} of {steps.length} ready
        </p>
        <p className="text-xs text-[var(--bs-muted)]">
          {percent === 100 ? "Ready to publish" : "Complete the next step to go live"}
        </p>
      </div>
    </div>
  );
}

export function SetupTabs({
  tabs,
}: {
  tabs: ReadonlyArray<{ href: string; label: string; active: boolean }>;
}) {
  return (
    <nav aria-label="Storefront setup" className="flex gap-1 overflow-x-auto pb-1">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className={`bs-tab ${tab.active ? "bs-tab-active" : ""}`}
          aria-current={tab.active ? "page" : undefined}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
