import Link from "next/link";
import { apiGet } from "../../../../lib/api.server";
import { formatDateTime } from "../../../../lib/format";
import { canAny, listNodes, listPermissions } from "../../../../lib/organisation.server";
import { Callout } from "../../../../components/Callout";
import { ContentSection } from "../../../../components/ContentSection";
import { PageBreadcrumbs } from "../../../../components/PageBreadcrumbs";
import { PageHeader } from "../../../../components/PageHeader";
import { SurfaceCard } from "../../../../components/SurfaceCard";
import { RecruitmentStageBadge } from "../../../../components/recruitment/RecruitmentStageBadge";
import type { JsonRecord } from "../../../../lib/records";

export const dynamic = "force-dynamic";

type Overview = {
  total: number;
  new: number;
  underReview: number;
  shortlisted: number;
  interviews: number;
  offers: number;
  hired: number;
  rejectedOrWithdrawn: number;
  archived: number;
};

export default async function RecruitmentOverviewPage() {
  const [permissions, nodes, overview, applications, openings] = await Promise.all([
    listPermissions(),
    listNodes(),
    apiGet<Overview>("/api/v1/recruitment/overview"),
    apiGet<JsonRecord[]>("/api/v1/recruitment/applications"),
    apiGet<JsonRecord[]>("/api/v1/recruitment/openings"),
  ]);
  const perms = permissions.ok ? permissions.data : [];
  const canRead = canAny(perms, "recruitment.read", nodes) || canAny(perms, "recruitment.manage", nodes);
  const counts = overview.ok
    ? overview.data
    : {
        total: 0,
        new: 0,
        underReview: 0,
        shortlisted: 0,
        interviews: 0,
        offers: 0,
        hired: 0,
        rejectedOrWithdrawn: 0,
        archived: 0,
      };
  const recentApplications = applications.ok ? applications.data.slice(0, 6) : [];

  return (
    <div className="space-y-8">
      <PageBreadcrumbs
        items={[
          { href: "/management", label: "Management" },
          { href: "/management/recruitment", label: "Recruitment" },
        ]}
      />
      <PageHeader
        eyebrow="People & admin"
        title="Recruitment"
        description="Review candidate applications for this business. A hired applicant is not a workforce member until onboarding is confirmed."
      />
      {!canRead ? (
        <Callout tone="warn" title="Recruitment access required">
          Ask an administrator to grant recruitment.read at the business. Workforce permissions do not
          open candidate records.
        </Callout>
      ) : null}
      {!overview.ok ? (
        <Callout tone="warn" title="Recruitment is not available yet">
          {overview.message} Hosted schema, grants and public intake stay off until the owner approves
          them.
        </Callout>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Total applications", counts.total],
          ["New", counts.new],
          ["Under review", counts.underReview],
          ["Shortlisted", counts.shortlisted],
          ["Interviews", counts.interviews],
          ["Offers", counts.offers],
          ["Hired", counts.hired],
          ["Rejected or withdrawn", counts.rejectedOrWithdrawn],
        ].map(([label, value]) => (
          <SurfaceCard key={String(label)}>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--bomi-text-muted)]">
              {label}
            </p>
            <p className="mt-2 text-3xl font-semibold">{value}</p>
          </SurfaceCard>
        ))}
        <SurfaceCard>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--bomi-text-muted)]">
            Archived
          </p>
          <p className="mt-2 text-3xl font-semibold">{counts.archived}</p>
          <p className="mt-2 text-sm">
            <Link
              href="/management/recruitment/applications?view=archive"
              className="font-semibold text-[var(--bomi-copper)]"
            >
              Open archive register
            </Link>
          </p>
        </SurfaceCard>
      </div>
      <ContentSection
        title="Applications"
        description="Internal notes, CVs and assessment history stay private to authorised recruitment reviewers."
      >
        <p className="mb-4 text-sm">
          <Link href="/management/recruitment/applications" className="font-semibold text-[var(--bomi-copper)]">
            Open the applications register
          </Link>
        </p>
        <p className="mb-4 text-sm text-[var(--bomi-text-muted)]">
          {applications.ok
            ? `${applications.data.length} active applications in the register.`
            : applications.message}
        </p>
        {recentApplications.length > 0 ? (
          <div className="overflow-x-auto rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)]">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-[var(--bomi-paper)] text-xs uppercase tracking-[0.12em] text-[var(--bomi-text-muted)]">
                <tr>
                  <th className="px-4 py-3">Applicant</th>
                  <th className="px-4 py-3">Position</th>
                  <th className="px-4 py-3">Submitted</th>
                  <th className="px-4 py-3">Stage</th>
                </tr>
              </thead>
              <tbody>
                {recentApplications.map((row) => (
                  <tr key={String(row.id)} className="border-t border-[var(--bomi-border)]">
                    <td className="px-4 py-3">
                      <Link
                        href={`/management/recruitment/applications/${String(row.id)}`}
                        className="font-semibold text-[var(--bomi-copper)]"
                      >
                        {String(row.full_name ?? "Applicant")}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{String(row.opening_title ?? "")}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(row.submitted_at)}</td>
                    <td className="px-4 py-3">
                      <RecruitmentStageBadge stage={String(row.stage ?? "new")} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </ContentSection>
      <ContentSection
        title="Openings"
        description="Publish vacancies to the careers website and control when applications are accepted."
      >
        <p className="mb-4 text-sm">
          <Link href="/management/recruitment/openings" className="font-semibold text-[var(--bomi-copper)]">
            Manage vacancies and careers website intake
          </Link>
        </p>
        <p className="text-sm text-[var(--bomi-text-muted)]">
          {openings.ok
            ? openings.data.length === 0
              ? "No BOMI openings yet. Public careers pages list only published openings after owner approval."
              : `${openings.data.length} openings recorded. Draft and closed openings stay off the public careers page.`
            : openings.message}
        </p>
      </ContentSection>
    </div>
  );
}
