const STYLES: Record<string, string> = {
  published:
    "border-emerald-200 bg-emerald-50 text-emerald-900",
  draft: "border-[var(--bomi-border)] bg-[var(--bomi-paper)] text-[var(--bomi-text-muted)]",
  paused: "border-amber-200 bg-amber-50 text-amber-950",
  closed: "border-slate-200 bg-slate-100 text-slate-800",
  archived: "border-slate-200 bg-slate-50 text-slate-600",
};

function label(status: string): string {
  if (status === "published") return "Published on careers site";
  if (status === "paused") return "Paused";
  if (status === "closed") return "Closed";
  if (status === "archived") return "Archived";
  return "Draft";
}

export function RecruitmentOpeningStatusBadge({ status }: { status: string }) {
  const key = status in STYLES ? status : "draft";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] ${STYLES[key]}`}
    >
      {label(status)}
    </span>
  );
}