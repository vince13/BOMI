import Link from "next/link";
import { apiGet } from "../../../../lib/api.server";
import { canAny, listNodes, listPermissions } from "../../../../lib/organisation.server";
import { Callout } from "../../../../components/Callout";
import { ContentSection } from "../../../../components/ContentSection";
import { PageBreadcrumbs } from "../../../../components/PageBreadcrumbs";
import { PageHeader } from "../../../../components/PageHeader";
import { SurfaceCard } from "../../../../components/SurfaceCard";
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
      };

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
        <p className="text-sm text-[var(--bomi-text-muted)]">
          {applications.ok ? `${applications.data.length} visible applications.` : applications.message}
        </p>
      </ContentSection>
      <ContentSection
        title="Openings"
        description="BOMI openings are recruitment vacancies. They are not workforce positions until a hired candidate is onboarded."
      >
        <p className="mb-4 text-sm">
          <Link href="/management/recruitment/openings" className="font-semibold text-[var(--bomi-copper)]">
            Review draft, published and closed openings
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
