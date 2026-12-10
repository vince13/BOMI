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
        description="Choose scope and optional legal entity reference. This creates a draft only — no live organisation is activated."
      />
      <RecordPanel title="Create session" className="mt-0">
        <ApiForm
          title="Onboarding session"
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
                  ? "Link an existing legal entity when scope is not tenant-wide."
                  : "No legal entities visible; leave empty for tenant-wide draft.",
            },
          ]}
          submitLabel="Create draft"
          testId="onboarding-create"
        />
      </RecordPanel>
    </main>
  );
}