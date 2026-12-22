import Link from "next/link";

export function RecruitmentApplicationsViewTabs({
  activeCount,
  archivedCount,
  view,
}: {
  activeCount: number;
  archivedCount: number;
  view: "active" | "archive";
}) {
  const tabClass = (key: "active" | "archive") =>
    `rounded-full px-4 py-2 text-sm font-semibold ${
      view === key
        ? "bg-[var(--bomi-ink)] text-white"
        : "border border-[var(--bomi-border)] text-[var(--bomi-text-muted)] hover:border-[var(--bomi-copper)]"
    }`;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link href="/management/recruitment/applications" className={tabClass("active")}>
        Active ({activeCount})
      </Link>
      <Link href="/management/recruitment/applications?view=archive" className={tabClass("archive")}>
        Archive ({archivedCount})
      </Link>
    </div>
  );
}