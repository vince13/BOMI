import Link from "next/link";
import { ApiForm } from "../../../../components/ApiForm";
import { PageHeader } from "../../../../components/PageHeader";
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
      <PageHeader
        title="New onboarding draft"
        description="Choose organisational scope. This creates a draft session only — no canonical organisation or location is created."
      />
      <p className="mb-4 text-sm">
        <Link href="/onboarding" className="underline">
          Back to onboarding list
        </Link>
      </p>
      <ApiForm
        title="Create onboarding session"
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
    </main>
  );
}
