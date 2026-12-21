import { listNodes } from "../../../../../../lib/organisation.server";
import { Callout } from "../../../../../../components/Callout";
import { PageBreadcrumbs } from "../../../../../../components/PageBreadcrumbs";
import { PageHeader } from "../../../../../../components/PageHeader";
import { RecruitmentOpeningEditor } from "../../../../../../components/recruitment/RecruitmentOpeningEditor";

export const dynamic = "force-dynamic";

export default async function NewRecruitmentOpeningPage() {
  const nodes = await listNodes();
  const business =
    nodes.find((node) => node.scopeType === "business" && node.id === "4f7342ef-3379-48dc-94df-ec7c6329c752") ??
    nodes.find((node) => node.scopeType === "business");

  return (
    <div className="space-y-8">
      <PageBreadcrumbs
        items={[
          { href: "/management", label: "Management" },
          { href: "/management/recruitment", label: "Recruitment" },
          { href: "/management/recruitment/openings", label: "Vacancies" },
          { href: "/management/recruitment/openings/new", label: "New vacancy" },
        ]}
      />
      <PageHeader
        eyebrow="Recruitment"
        title="Create vacancy"
        description="Save the role as a draft, then publish it from the vacancy editor when the listing is ready."
      />
      {!business ? (
        <Callout tone="warn" title="Business scope required">
          A business is required before a vacancy can be created.
        </Callout>
      ) : (
        <RecruitmentOpeningEditor businessId={business.id} />
      )}
    </div>
  );
}
