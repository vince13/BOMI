const STYLES: Record<string, string> = {
  new: "border-sky-200 bg-sky-50 text-sky-950",
  under_review: "border-amber-200 bg-amber-50 text-amber-950",
  shortlisted: "border-violet-200 bg-violet-50 text-violet-950",
  interview: "border-indigo-200 bg-indigo-50 text-indigo-950",
  offer: "border-emerald-200 bg-emerald-50 text-emerald-950",
  hired: "border-emerald-300 bg-emerald-100 text-emerald-950",
  rejected: "border-slate-200 bg-slate-100 text-slate-700",
  withdrawn: "border-slate-200 bg-slate-50 text-slate-600",
};

export function RecruitmentStageBadge({ stage }: { stage: string }) {
  const key = stage in STYLES ? stage : "new";
  return (
    <span
      className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold capitalize ${STYLES[key]}`}
    >
      {stage.replaceAll("_", " ")}
    </span>
  );
}