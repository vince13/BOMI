import Link from "next/link";
import { ApiForm } from "../../../../components/ApiForm";
import { Callout } from "../../../../components/Callout";
import { AddBusinessOnboardingFlow } from "../../../../components/onboarding/AddBusinessOnboardingFlow";
import { PageBreadcrumbs } from "../../../../components/PageBreadcrumbs";
import { PageHeader } from "../../../../components/PageHeader";
import { RecordPanel } from "../../../../components/RecordPanel";
import { apiGet } from "../../../../lib/api.server";
import { hasInitiateBusinessActivationAtTenant } from "../../../../lib/onboarding-permissions";
import { listNodes, listPermissions } from "../../../../lib/organisation.server";
import type { JsonRecord } from "../../../../lib/records";

export const dynamic = "force-dynamic";

export default async function OnboardingNewPage({
  searchParams,
}: {
  searchParams: Promise<{ arrangement?: string }>;
}) {
  const sp = await searchParams;
  const arrangement =
    sp.arrangement === "group" || sp.arrangement === "independent" ? sp.arrangement : null;

  const [nodes, legalEntities, tenantProfile, permissions, activations] = await Promise.all([
    listNodes(),
    apiGet<JsonRecord[]>("/api/v1/organisation/legal-entities"),
    apiGet<{ id: string; legal_name: string }>("/api/v1/organisation/tenant"),
    listPermissions(),
    arrangement
      ? apiGet<
          Array<{
            id: string;
            arrangement: "model_a" | "model_b";
            status: string;
            provisioned_tenant_id: string | null;
            onboarding_session_id: string | null;
            owner_confirmed_at: string | null;
          }>
        >("/api/v1/business-activations")
      : Promise.resolve({ ok: true as const, data: [] }),
  ]);

  const currentTenantName = tenantProfile.ok ? tenantProfile.data.legal_name : "Current organisation";
  const legalEntityRows = legalEntities.ok
    ? legalEntities.data
        .filter((row) => String(row.status ?? "active") === "active")
        .map((row) => ({ id: String(row.id), name: String(row.name ?? row.id) }))
    : [];
  const perms = permissions.ok ? permissions.data : [];
  const canInitiate = hasInitiateBusinessActivationAtTenant(perms);

  if (arrangement) {
    return (
      <main>
        <PageBreadcrumbs
          items={[
            { href: "/businesses/add", label: "Add a business" },
            {
              href: `/onboarding/new?arrangement=${arrangement}`,
              label: arrangement === "group" ? "Group (Model A)" : "Independent (Model B)",
            },
          ]}
        />
        <PageHeader
          title={
            arrangement === "group"
              ? "Add a group business (Model A)"
              : "Add an independent business (Model B)"
          }
          description={
            arrangement === "group"
              ? "Creates an owner-confirmed group activation request and linked onboarding draft under your current organisation tenant."
              : "Provisions a separate independent organisation tenant and starts your first onboarding draft inside it."
          }
        />
        <AddBusinessOnboardingFlow
          arrangement={arrangement}
          currentTenantName={currentTenantName}
          legalEntities={legalEntityRows}
          existingActivations={activations.ok ? activations.data : []}
          canInitiate={canInitiate}
        />
      </main>
    );
  }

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
        description={`Starts a draft onboarding session inside ${currentTenantName}. Next, enter business identity, choose business activities, add location details, designate a client administrator, and submit for review.`}
      />
      {canInitiate ? (
        <Callout tone="info" title="Adding another business to your group or as an independent company?">
          <p className="text-sm">
            Use{" "}
            <Link href="/businesses/add" className="font-medium text-[var(--bomi-copper)]">
              Add a business
            </Link>{" "}
            to explicitly choose <strong>Existing group (Model A)</strong> or{" "}
            <strong>Independent company (Model B)</strong> before creating the draft.
          </p>
        </Callout>
      ) : null}
      <RecordPanel
        title="Create session"
        description="Choose the organisational scope for this onboarding draft. Tenant-wide scope is standard when onboarding a new legal entity and operating business."
        className="mt-4"
      >
        <ApiForm
          title="Onboarding session"
          description="You become the session owner. workflow.submit at the chosen scope is required to save and submit later."
          endpoint="/api/bomi/onboarding"
          nodes={nodes}
          scope
          allowTenantScope
          fields={[]}
          submitLabel="Create draft"
          testId="onboarding-create"
        />
      </RecordPanel>
    </main>
  );
}
