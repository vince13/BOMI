import { notFound } from "next/navigation";
import { ContentSection } from "../../../../../components/ContentSection";
import { DataPanel } from "../../../../../components/DataPanel";
import { OnboardingDraftSectionForm } from "../../../../../components/OnboardingDraftSectionForm";
import { PageHeader } from "../../../../../components/PageHeader";
import { apiGet } from "../../../../../lib/api.server";
import type { JsonRecord } from "../../../../../lib/records";

export const dynamic = "force-dynamic";

const EDITABLE = new Set(["draft", "in_progress", "saved", "clarification_required"]);

export default async function OnboardingLocationsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [session, canonical] = await Promise.all([
    apiGet<JsonRecord>(`/api/v1/onboarding/${id}`),
    apiGet<JsonRecord[]>("/api/v1/onboarding/canonical/locations"),
  ]);
  if (!session.ok) notFound();
  const row = session.data;
  const draft = (row.draft_content as Record<string, unknown>) ?? {};
  const proposed = (draft.proposedLocation as Record<string, string>) ?? {};
  const status = String(row.status ?? "");
  const editable = EDITABLE.has(status);

  return (
    <main>
      <PageHeader
        title="Locations (draft)"
        description="Capture proposed location information. Canonical locations are referenced, not silently created."
      />
      <ContentSection title="Canonical reference">
        <DataPanel
          title="Existing canonical locations (read-only)"
          className="mt-0"
          result={canonical}
          columns={["id", "name", "status"]}
          empty="No canonical locations are visible at this scope."
        />
      </ContentSection>
      <OnboardingDraftSectionForm
        title="Proposed primary location"
        description="This remains draft data until a future canonical route is separately approved."
        sessionId={id}
        expectedRevision={Number(row.revision ?? 1)}
        sectionKey="proposedLocation"
        editable={editable}
        baseDraft={draft}
        initialValues={{
          name: proposed.name ?? "",
          locationType: proposed.locationType ?? "",
          parentRelationship: proposed.parentRelationship ?? "",
          unknownDetail: proposed.unknownDetail ?? "",
        }}
        fields={[
          { name: "name", label: "Proposed location name" },
          { name: "locationType", label: "Location type" },
          { name: "parentRelationship", label: "Organisational relationship / parent" },
          {
            name: "unknownDetail",
            label: "Unknown / deferred detail",
            type: "textarea",
            help: "Use when information is genuinely unknown — not the same as empty.",
          },
        ]}
      />
    </main>
  );
}