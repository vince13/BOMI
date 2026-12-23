import { notFound } from "next/navigation";
import { Callout } from "../../../../../components/Callout";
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
        description="Proposed site details for this onboarding session. Activation uses the proposed location name to create the first live location record."
      />
      <ContentSection title="Canonical reference">
        <Callout tone="info" title="What this table shows">
          <p className="text-sm">
            These are <strong>physical sites already in BOMI</strong> at your tenant – not company
            names. The <strong>Location name</strong> column is the site label (address, town, or venue
            name, e.g. “Okposi, Ohaozara LGA, Ebonyi State”). The <strong>Business</strong> column is
            which operating business that site belongs to. Use this list to avoid duplicating an existing
            site or to link references on Workspace. For a <strong>new</strong> client, leave this empty
            and fill in <strong>Proposed primary location</strong> below instead.
          </p>
        </Callout>
        <DataPanel
          title="Existing canonical locations (read-only)"
          description="Status is active or archived for that physical site."
          className="mt-4"
          result={canonical}
          columns={[
            { key: "business_name", label: "Business" },
            { key: "name", label: "Location name" },
            { key: "status", label: "Status" },
          ]}
          empty="No live locations are visible yet at this tenant. That is normal for a brand-new onboarding – describe the site in the proposed form below."
        />
      </ContentSection>
      <OnboardingDraftSectionForm
        title="Proposed primary location"
        description="Draft only until activation. The location name here becomes the first canonical location when the session is activated (required)."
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
          {
            name: "name",
            label: "Proposed location name",
            required: true,
            help: "Required for activation. Use the site customers or staff recognise – town, address line, or venue name. This is not the company legal name (that is on the Business tab).",
          },
          {
            name: "locationType",
            label: "Location type",
            help: "Optional label for reviewers, e.g. flagship restaurant, production kitchen, warehouse, admin office.",
          },
          {
            name: "parentRelationship",
            label: "Organisational relationship / parent",
            help: "How this site relates to the business, e.g. main branch under the operating brand, secondary outlet, future second site.",
          },
          {
            name: "unknownDetail",
            label: "Unknown / deferred detail",
            type: "textarea",
            help: "Use when address or tenancy details are genuinely unknown – explain what is pending (survey, lease, GPS, and so on).",
          },
        ]}
      />
    </main>
  );
}