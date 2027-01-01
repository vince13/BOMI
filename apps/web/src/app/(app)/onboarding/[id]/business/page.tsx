import Link from "next/link";
import { notFound } from "next/navigation";
import { Callout } from "../../../../../components/Callout";
import { OnboardingDraftSectionForm } from "../../../../../components/OnboardingDraftSectionForm";
import { PageHeader } from "../../../../../components/PageHeader";
import { draftOwnerContact } from "../../../../../lib/onboarding-session-display";
import { apiGet } from "../../../../../lib/api.server";
import type { JsonRecord } from "../../../../../lib/records";

export const dynamic = "force-dynamic";

const EDITABLE = new Set(["draft", "in_progress", "saved", "clarification_required"]);

export default async function OnboardingBusinessPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [session, tenantProfile, legalEntities] = await Promise.all([
    apiGet<JsonRecord>(`/api/v1/onboarding/${id}`),
    apiGet<{ id: string; legal_name: string }>("/api/v1/organisation/tenant"),
    apiGet<JsonRecord[]>("/api/v1/organisation/legal-entities"),
  ]);
  if (!session.ok) notFound();
  const row = session.data;
  const draft = (row.draft_content as Record<string, unknown>) ?? {};
  const business = (draft.business as Record<string, string>) ?? {};
  const ownerContact = draftOwnerContact(row);
  const status = String(row.status ?? "");
  const editable = EDITABLE.has(status);
  const linkedActivation = row.business_activation as
    | { arrangement?: string; status?: string }
    | null
    | undefined;
  const arrangement = linkedActivation?.arrangement ?? String(draft.arrangement ?? "");
  const existingLeId = String(business.existingLegalEntityId ?? "").trim();
  const existingLe =
    existingLeId && legalEntities.ok
      ? legalEntities.data.find((le) => String(le.id) === existingLeId)
      : undefined;
  const tenantName = tenantProfile.ok ? tenantProfile.data.legal_name : "Current organisation";

  return (
    <main>
      <PageHeader
        title="Business identity (draft)"
        description="Separate the registered legal entity from the day-to-day operating business. Values stay in the session draft until approval and activation create live records."
      />
      <Callout
        tone="info"
        title={
          arrangement === "model_a"
            ? `Group arrangement (Model A) · Organisation: ${tenantName}`
            : arrangement === "model_b"
              ? `Independent organisation (Model B) · Organisation: ${tenantName}`
              : `Organisation (Tenant): ${tenantName}`
        }
      >
        <p className="text-sm leading-relaxed">
          <strong>Organisation (Tenant)</strong> is your security and membership boundary (
          <strong>{tenantName}</strong>).{" "}
          {existingLe ? (
            <>
              This operating business is linked to existing <strong>Legal Entity</strong>{" "}
              <strong>{String(existingLe.name ?? existingLeId)}</strong>.
            </>
          ) : (
            <>
              Activation will register the <strong>Legal Entity</strong> using the legal name below
              and create the <strong>Operating Business</strong> using the operating name.
            </>
          )}
        </p>
      </Callout>

      <OnboardingDraftSectionForm
        title="Legal entity & operating business identity"
        description="Edit freely while the session is open. After activation, authorised administrators can update profile details under Management → Organisation."
        sessionId={id}
        expectedRevision={Number(row.revision ?? 1)}
        sectionKey="business"
        editable={editable}
        baseDraft={draft}
        initialValues={{
          legalName: business.legalName ?? "",
          operatingName: business.operatingName ?? "",
          registrationNumber: business.registrationNumber ?? "",
          jurisdiction: business.jurisdiction ?? "",
          profile: business.profile ?? "",
          sourceNote: business.sourceNote ?? "",
        }}
        fields={[
          {
            name: "legalName",
            label: "Legal entity registered name",
            required: !existingLe,
            help: existingLe
              ? `Existing legal entity (${String(existingLe.name ?? "")}) will be reused at activation.`
              : "Required before submit and activation. Official registered or contractual company name.",
          },
          {
            name: "operatingName",
            label: "Operating business name (trading name)",
            help: "Day-to-day trading name for this operating unit. Distinct from the legal entity name and public storefront branding.",
          },
          {
            name: "registrationNumber",
            label: "Legal registration number (optional)",
            help: "Owned by the legal entity (e.g. RC / Companies House number).",
          },
          {
            name: "jurisdiction",
            label: "Registration jurisdiction (optional)",
            help: "Owned by the legal entity (e.g. Nigeria, England & Wales).",
          },
          {
            name: "profile",
            label: "Internal business profile summary",
            type: "textarea",
            help: "Short internal summary of what this operating business does. Carried onto the live business profile at activation.",
          },
          {
            name: "sourceNote",
            label: "Source / provenance note",
            type: "textarea",
            help: "Where this information came from (e.g. owner interview, CAC record). Not a substitute for Evidence uploads.",
          },
        ]}
      />
      <OnboardingDraftSectionForm
        title="Primary operational contact (draft)"
        description="Operational contact details for this business – separate from the BOMI login that owns this draft. Email and phone are carried onto the internal business profile at activation."
        sessionId={id}
        expectedRevision={Number(row.revision ?? 1)}
        sectionKey="ownerContact"
        editable={editable}
        baseDraft={draft}
        initialValues={{
          name: ownerContact.name ?? "",
          email: ownerContact.email ?? "",
          phone: ownerContact.phone ?? "",
          note: ownerContact.note ?? "",
        }}
        fields={[
          {
            name: "name",
            label: "Contact name",
            help: "Named owner or primary contact for this business.",
          },
          {
            name: "email",
            label: "Operational email",
            help: "Internal operational email for this business (distinct from customer-facing storefront email).",
          },
          {
            name: "phone",
            label: "Operational phone",
            help: "Optional direct line or mobile.",
          },
          {
            name: "note",
            label: "Note",
            type: "textarea",
            help: "e.g. best time to call, role title, or pending handover.",
          },
        ]}
      />

      <div className="mt-6 flex justify-end text-sm">
        <Link
          href={`/onboarding/${id}/activities`}
          className="font-medium text-[var(--bomi-copper)]"
          data-testid="onboarding-next-activities"
        >
          Next: Choose business activities →
        </Link>
      </div>
    </main>
  );
}
