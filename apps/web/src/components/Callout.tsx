import type { ReactNode } from "react";

type Tone = "info" | "warn" | "success";

const tones: Record<Tone, string> = {
  info: "border-[var(--bomi-info)]/30 bg-[color-mix(in_srgb,var(--bomi-info)_8%,var(--bomi-surface-raised))]",
  warn: "border-[var(--bomi-warn)]/35 bg-[color-mix(in_srgb,var(--bomi-warn)_10%,var(--bomi-surface-raised))]",
  success:
    "border-[var(--bomi-good)]/35 bg-[color-mix(in_srgb,var(--bomi-good)_10%,var(--bomi-surface-raised))]",
};

export function Callout({
  children,
  tone = "info",
  title,
}: {
  children: ReactNode;
  tone?: Tone;
  title?: string;
}) {
  return (
    <div
      role="status"
      className={`rounded-[var(--bomi-radius-lg)] border px-4 py-3 text-sm leading-relaxed text-[var(--bomi-text)] ${tones[tone]}`}
    >
      {title ? <p className="mb-1 font-semibold text-[var(--bomi-ink)]">{title}</p> : null}
      {children}
    </div>
  );
}