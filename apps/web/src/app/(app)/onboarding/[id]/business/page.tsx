import Link from "next/link";
import { notFound } from "next/navigation";
import { OnboardingDraftSectionForm } from "../../../../../components/OnboardingDraftSectionForm";
import { PageHeader } from "../../../../../components/PageHeader";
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
  const status = String(row.status ?? "");
  const editable = EDITABLE.has(status);

  return (
    <main>
      <PageHeader
        title="Business identity (draft)"
        description="Proposed values stay in the onboarding draft until separately routed through canonical services. Unknown and not-applicable are allowed."
      />
      <p className="text-sm">
        <Link href={`/onboarding/${id}`} className="underline">
          Back to workspace
        </Link>
      </p>
      <OnboardingDraftSectionForm
        title="Business profile"
        description="No legal entity or business record is created or updated here."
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
          { name: "legalName", label: "Legal name" },
          { name: "operatingName", label: "Operating name" },
          { name: "profile", label: "Business profile", type: "textarea" },
          {
            name: "sourceNote",
            label: "Source / provenance note",
            type: "textarea",
            help: "Distinct from verified evidence bytes.",
          },
        ]}
      />
    </main>
  );
}
