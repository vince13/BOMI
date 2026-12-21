import { listNodes } from "../../../../../../lib/organisation.server";
import { Callout } from "../../../../../../components/Callout";
import { PageBreadcrumbs } from "../../../../../../components/PageBreadcrumbs";
import { PageHeader } from "../../../../../../components/PageHeader";
import { RecruitmentOpeningForm } from "../../../../../../components/recruitment/RecruitmentActions";

export const dynamic = "force-dynamic";

export default async function NewRecruitmentOpeningPage() {
  const nodes = await listNodes();
  const business = nodes.find((node) => node.scopeType === "business");

  return (
    <div className="space-y-8">
      <PageBreadcrumbs
        items={[
          { href: "/management", label: "Management" },
          { href: "/management/recruitment", label: "Recruitment" },
          { href: "/management/recruitment/openings", label: "Openings" },
          { href: "/management/recruitment/openings/new", label: "New opening" },
        ]}
      />
      <PageHeader
        eyebrow="Recruitment"
        title="Create draft opening"
        description="Save the role for review. Publishing is a separate owner-approved step."
      />
      {!business ? (
        <Callout tone="warn" title="Business scope required">
          A business node is required before a recruitment opening can be created.
        </Callout>
      ) : (
        <RecruitmentOpeningForm businessId={business.id} />
      )}
    </div>
  );
}
