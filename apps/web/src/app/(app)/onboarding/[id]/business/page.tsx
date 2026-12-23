import { notFound } from "next/navigation";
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
  const session = await apiGet<JsonRecord>(`/api/v1/onboarding/${id}`);
  if (!session.ok) notFound();
  const row = session.data;
  const draft = (row.draft_content as Record<string, unknown>) ?? {};
  const business = (draft.business as Record<string, string>) ?? {};
  const ownerContact = draftOwnerContact(row);
  const status = String(row.status ?? "");
  const editable = EDITABLE.has(status);

  return (
    <main>
      <PageHeader
        title="Business identity (draft)"
        description="Describe the business you are onboarding – names and profile for reviewers. These values stay in the session draft until approval and activation create or update live organisation records."
      />
      <OnboardingDraftSectionForm
        title="Business profile"
        description="Edit freely while the session is open. Leave fields blank or note “unknown” where you genuinely do not have information yet."
        sessionId={id}
        expectedRevision={Number(row.revision ?? 1)}
        sectionKey="business"
        editable={editable}
        baseDraft={draft}
        initialValues={{
          legalName: business.legalName ?? "",
          operatingName: business.operatingName ?? "",
          profile: business.profile ?? "",
          sourceNote: business.sourceNote ?? "",
        }}
        fields={[
          {
            name: "legalName",
            label: "Legal name",
            required: true,
            help: "Required before submit for review and activation. Registered or contractual name – may differ from the trading name customers see.",
          },
          {
            name: "operatingName",
            label: "Operating name",
            help: "Trading or public-facing name used day to day.",
          },
          {
            name: "profile",
            label: "Business profile",
            type: "textarea",
            help: "Short summary: what the business does, sector, and anything reviewers should know.",
          },
          {
            name: "sourceNote",
            label: "Source / provenance note",
            type: "textarea",
            help: "Where this information came from (e.g. owner interview, Companies House). Not a substitute for Evidence uploads.",
          },
        ]}
      />
      <OnboardingDraftSectionForm
        title="Primary owner contact (draft)"
        description="People and contact details for the operating owner – separate from the BOMI login that owns the session. Access administrators can also update this when transferring session ownership."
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
            label: "Email",
            help: "May change over time; keep aligned with who reviewers should reach.",
          },
          {
            name: "phone",
            label: "Phone",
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
    </main>
  );
}