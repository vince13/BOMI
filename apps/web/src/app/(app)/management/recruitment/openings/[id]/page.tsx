import { apiGet } from "../../../../../../lib/api.server";
import { Callout } from "../../../../../../components/Callout";
import { PageBreadcrumbs } from "../../../../../../components/PageBreadcrumbs";
import { PageHeader } from "../../../../../../components/PageHeader";
import { RecruitmentOpeningForm } from "../../../../../../components/recruitment/RecruitmentActions";
import type { JsonRecord } from "../../../../../../lib/records";

export const dynamic = "force-dynamic";

function lines(value: unknown): string {
  return Array.isArray(value) ? value.map((item) => String(item)).join("\n") : "";
}

export default async function RecruitmentOpeningDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const openings = await apiGet<JsonRecord[]>("/api/v1/recruitment/openings");
  const opening = openings.ok ? openings.data.find((row) => String(row.id) === id) : undefined;

  return (
    <div className="space-y-8">
      <PageBreadcrumbs
        items={[
          { href: "/management", label: "Management" },
          { href: "/management/recruitment", label: "Recruitment" },
          { href: "/management/recruitment/openings", label: "Openings" },
          { href: `/management/recruitment/openings/${id}`, label: "Opening" },
        ]}
      />
      <PageHeader
        eyebrow="Recruitment"
        title={String(opening?.title ?? "Opening")}
        description="Edit the internal draft or change publication status after owner approval. Closed openings cannot receive applications."
      />
      {!openings.ok ? (
        <Callout tone="warn" title="Opening could not be loaded">
          {openings.message}
        </Callout>
      ) : null}
      {openings.ok && !opening ? (
        <Callout tone="warn" title="Opening was not found">
          This actor cannot see the requested opening.
        </Callout>
      ) : null}
      {opening ? (
        <RecruitmentOpeningForm
          businessId={String(opening.business_id ?? "")}
          openingId={id}
          initial={{
            slug: String(opening.slug ?? ""),
            title: String(opening.title ?? ""),
            departmentLabel: String(opening.department_label ?? ""),
            employmentType: String(opening.employment_type ?? ""),
            workPattern: String(opening.work_pattern ?? ""),
            locationLabel: String(opening.location_label ?? ""),
            summary: String(opening.summary ?? ""),
            aboutRole: String(opening.about_role ?? opening.description ?? ""),
            reportsTo: String(opening.reports_to ?? ""),
            openingsCount: Number(opening.openings_count ?? 1),
            status: String(opening.status ?? "draft"),
            responsibilities: lines(opening.responsibilities),
            requirements: lines(opening.requirements),
            niceToHave: lines(opening.nice_to_have),
          }}
        />
      ) : null}
    </div>
  );
}
