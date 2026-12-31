import { Callout } from "../../../../../../components/Callout";
import { PageBreadcrumbs } from "../../../../../../components/PageBreadcrumbs";
import { PageHeader } from "../../../../../../components/PageHeader";
import { RecruitmentOpeningEditor } from "../../../../../../components/recruitment/RecruitmentOpeningEditor";
import {
  careersSiteBaseUrl,
  recruitmentBusinessIdForSession,
} from "../../../../../../lib/recruitment-business.server";

export const dynamic = "force-dynamic";

export default async function NewRecruitmentOpeningPage() {
  const businessId = await recruitmentBusinessIdForSession();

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
      {!businessId ? (
        <Callout tone="warn" title="Business scope required">
          A business is required before a vacancy can be created.
        </Callout>
      ) : (
        <RecruitmentOpeningEditor businessId={businessId} publicBaseUrl={careersSiteBaseUrl()} />
      )}
    </div>
  );
}
