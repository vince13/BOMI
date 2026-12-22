import Link from "next/link";
import { apiGet } from "../../../../../lib/api.server";
import { formatDateTimeCompact } from "../../../../../lib/format";
import { Callout } from "../../../../../components/Callout";
import { PageBreadcrumbs } from "../../../../../components/PageBreadcrumbs";
import { PageHeader } from "../../../../../components/PageHeader";
import { RecruitmentApplicationArchiveButton } from "../../../../../components/recruitment/RecruitmentApplicationArchiveButton";
import { RecruitmentApplicationsViewTabs } from "../../../../../components/recruitment/RecruitmentApplicationsViewTabs";
import { RecruitmentStageBadge } from "../../../../../components/recruitment/RecruitmentStageBadge";
import type { JsonRecord } from "../../../../../lib/records";

export const dynamic = "force-dynamic";

type Overview = {
  total: number;
  archived: number;
};

function reviewerSummary(row: JsonRecord): string {
  const names = String(row.reviewer_display_names ?? "").trim();
  const observers = Number(row.observer_count ?? 0);
  if (!names && observers === 0) return "Unassigned";
  if (!names) return `${observers} following`;
  if (observers === 0) return names;
  return `${names} · ${observers} following`;
}

export default async function RecruitmentApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const { view } = await searchParams;
  const archiveView = view === "archive";
  const [applications, overview] = await Promise.all([
    apiGet<JsonRecord[]>(
      archiveView
        ? "/api/v1/recruitment/applications?archived=true"
        : "/api/v1/recruitment/applications",
    ),
    apiGet<Overview>("/api/v1/recruitment/overview"),
  ]);
  const rows = applications.ok ? applications.data : [];
  const activeCount = overview.ok ? overview.data.total : 0;
  const archivedCount = overview.ok ? Number(overview.data.archived ?? 0) : 0;

  return (
    <div className="space-y-8">
      <PageBreadcrumbs
        items={[
          { href: "/management", label: "Management" },
          { href: "/management/recruitment", label: "Recruitment" },
          { href: "/management/recruitment/applications", label: "Applications" },
        ]}
      />
      <PageHeader
        eyebrow="Recruitment"
        title="Applications register"
        description={
          archiveView
            ? "Archived applications stay available for audit but are hidden from the active hiring queue."
            : "Each row is a candidate application, not a staff or employment record."
        }
      />
      <RecruitmentApplicationsViewTabs
        view={archiveView ? "archive" : "active"}
        activeCount={activeCount}
        archivedCount={archivedCount}
      />
      {!applications.ok ? (
        <Callout tone="warn" title="Applications could not be loaded">
          {applications.message}
        </Callout>
      ) : null}
      <div className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)]">
        <table className="w-full table-fixed text-left text-sm">
          <colgroup>
            <col className="w-[26%]" />
            <col className="w-[22%]" />
            <col className="w-[14%]" />
            <col className="w-[14%]" />
            <col className="w-[16%]" />
            <col className="w-[8%]" />
          </colgroup>
          <thead className="bg-[var(--bomi-paper)] text-xs uppercase tracking-[0.1em] text-[var(--bomi-text-muted)]">
            <tr>
              <th className="px-3 py-2.5 font-semibold">Applicant</th>
              <th className="px-3 py-2.5 font-semibold">Position</th>
              <th className="px-3 py-2.5 font-semibold">{archiveView ? "Archived" : "Submitted"}</th>
              <th className="px-3 py-2.5 font-semibold">Stage</th>
              <th className="px-3 py-2.5 font-semibold">Review</th>
              <th className="px-3 py-2.5 font-semibold text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="px-3 py-6 text-[var(--bomi-text-muted)]" colSpan={6}>
                  {archiveView
                    ? "No archived applications."
                    : "No active applications are visible to this actor."}
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const isTest = row.is_test === true || row.is_test === "t";
                const when = formatDateTimeCompact(
                  archiveView ? row.archived_at ?? row.submitted_at : row.submitted_at,
                );
                const team = reviewerSummary(row);
                return (
                  <tr key={String(row.id)} className="border-t border-[var(--bomi-border)] align-top">
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          href={`/management/recruitment/applications/${String(row.id)}`}
                          className="truncate font-semibold text-[var(--bomi-copper)]"
                          title={String(row.full_name ?? "Applicant")}
                        >
                          {String(row.full_name ?? "Applicant")}
                        </Link>
                        {isTest ? (
                          <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-950">
                            Test
                          </span>
                        ) : null}
                      </div>
                      <p
                        className="mt-0.5 truncate text-xs text-[var(--bomi-text-muted)]"
                        title={String(row.email ?? "")}
                      >
                        {String(row.email ?? "")}
                      </p>
                    </td>
                    <td className="px-3 py-2.5">
                      <p
                        className="line-clamp-2 leading-snug"
                        title={String(row.opening_title ?? row.opening_slug ?? "")}
                      >
                        {String(row.opening_title ?? row.opening_slug ?? "")}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-xs leading-snug whitespace-normal">{when}</td>
                    <td className="px-3 py-2.5">
                      <RecruitmentStageBadge stage={String(row.stage ?? "new")} />
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="line-clamp-2 text-xs leading-snug" title={team}>
                        {team}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <RecruitmentApplicationArchiveButton
                        applicationId={String(row.id)}
                        archived={archiveView}
                        compact
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}