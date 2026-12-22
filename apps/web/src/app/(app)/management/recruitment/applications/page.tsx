import Link from "next/link";
import { apiGet } from "../../../../../lib/api.server";
import { formatDateTime } from "../../../../../lib/format";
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
      <div className="overflow-x-auto rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)]">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-[var(--bomi-paper)] text-xs uppercase tracking-[0.12em] text-[var(--bomi-text-muted)]">
            <tr>
              <th className="px-4 py-3">Applicant</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Position</th>
              <th className="px-4 py-3">{archiveView ? "Archived" : "Submitted"}</th>
              <th className="px-4 py-3">Stage</th>
              <th className="px-4 py-3">Path</th>
              <th className="px-4 py-3">Reviewers</th>
              <th className="px-4 py-3">Followers</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-[var(--bomi-text-muted)]" colSpan={9}>
                  {archiveView
                    ? "No archived applications."
                    : "No active applications are visible to this actor."}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={String(row.id)} className="border-t border-[var(--bomi-border)]">
                  <td className="px-4 py-3">
                    <Link
                      href={`/management/recruitment/applications/${String(row.id)}`}
                      className="font-semibold text-[var(--bomi-copper)]"
                    >
                      {String(row.full_name ?? "Applicant")}
                    </Link>
                    <div className="mt-0.5 font-mono text-[10px] text-[var(--bomi-text-muted)]">
                      {String(row.public_reference ?? "")}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div>{String(row.email ?? "")}</div>
                    <div className="text-[var(--bomi-text-muted)]">{String(row.phone ?? "")}</div>
                  </td>
                  <td className="px-4 py-3">{String(row.opening_title ?? row.opening_slug ?? "")}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {formatDateTime(
                      archiveView ? row.archived_at ?? row.submitted_at : row.submitted_at,
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <RecruitmentStageBadge stage={String(row.stage ?? "new")} />
                  </td>
                  <td className="px-4 py-3">
                    {row.is_test === true || row.is_test === "t" ? "Test" : "Applicant"}
                  </td>
                  <td className="px-4 py-3">
                    {String(row.reviewer_display_names ?? "").trim() || "Unassigned"}
                  </td>
                  <td className="px-4 py-3">
                    {Number(row.observer_count ?? 0) > 0 ? String(row.observer_count) : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <RecruitmentApplicationArchiveButton
                      applicationId={String(row.id)}
                      archived={archiveView}
                      compact
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}