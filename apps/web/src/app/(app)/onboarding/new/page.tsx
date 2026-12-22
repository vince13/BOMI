import { ApiForm } from "../../../../components/ApiForm";
import { PageBreadcrumbs } from "../../../../components/PageBreadcrumbs";
import { PageHeader } from "../../../../components/PageHeader";
import { RecordPanel } from "../../../../components/RecordPanel";
import { apiGet } from "../../../../lib/api.server";
import { legalEntitiesToOptions } from "../../../../lib/entity-options";
import { listNodes } from "../../../../lib/organisation.server";
import type { JsonRecord } from "../../../../lib/records";

export const dynamic = "force-dynamic";

export default async function OnboardingNewPage() {
  const [nodes, legalEntities] = await Promise.all([
    listNodes(),
    apiGet<JsonRecord[]>("/api/v1/organisation/legal-entities"),
  ]);
  const legalEntityOpts = legalEntities.ok ? legalEntitiesToOptions(legalEntities.data) : [];
  return (
    <main>
      <PageBreadcrumbs
        items={[
          { href: "/onboarding", label: "Onboarding" },
          { href: "/onboarding/new", label: "New draft" },
        ]}
      />
      <PageHeader
        title="New onboarding draft"
        description="Starts an empty session only. You will enter proposed business and location details on the next screens, then submit for review when ready — nothing goes live from this step alone."
      />
      <RecordPanel
        title="Create session"
        description="Pick where this onboarding applies. That scope controls permissions and which organisation node activation will target later."
        className="mt-0"
      >
        <ApiForm
          title="Onboarding session"
          description="You become the session owner. workflow.submit at the chosen scope is required to save and submit later."
          endpoint="/api/bomi/onboarding"
          nodes={nodes}
          scope
          allowTenantScope
          fields={[
            {
              name: "organisationId",
              label: "Legal entity reference (optional)",
              type: "entity",
              entityOptions: legalEntityOpts,
              help:
                legalEntityOpts.length > 0
                  ? "Tie the draft to an existing legal entity record when scope is below tenant. Leave empty if you are starting fresh at tenant level."
                  : "No legal entities are visible at your scopes; leave empty or use tenant-wide scope.",
            },
          ]}
          submitLabel="Create draft"
          testId="onboarding-create"
        />
      </RecordPanel>
    </main>
  );
}