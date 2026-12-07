import Link from "next/link";
import { ApiForm } from "../../../../components/ApiForm";
import { PageHeader } from "../../../../components/PageHeader";
import { listNodes } from "../../../../lib/organisation.server";

export const dynamic = "force-dynamic";

export default async function OnboardingNewPage() {
  const nodes = await listNodes();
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
            label: "Organisation UUID (optional reference)",
            type: "uuid",
            help: "Leave empty when scope is tenant-wide.",
          },
        ]}
        submitLabel="Create draft"
        testId="onboarding-create"
      />
    </main>
  );
}
