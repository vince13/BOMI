import Link from "next/link";
import { notFound } from "next/navigation";
import { Callout } from "../../../../../components/Callout";
import { OnboardingIndustryActivitiesForm } from "../../../../../components/onboarding/OnboardingIndustryActivitiesForm";
import { PageHeader } from "../../../../../components/PageHeader";
import { apiGet } from "../../../../../lib/api.server";
import type { JsonRecord } from "../../../../../lib/records";

export const dynamic = "force-dynamic";

const EDITABLE = new Set(["draft", "in_progress", "saved", "clarification_required", "approved"]);

export default async function OnboardingActivitiesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await apiGet<JsonRecord>(`/api/v1/onboarding/${id}`);
  if (!session.ok) notFound();

  const row = session.data;
  const draft = (row.draft_content as Record<string, unknown>) ?? {};
  const activation = (draft.activation as Record<string, unknown> | undefined) ?? {};
  const status = String(row.status ?? "");
  const editable = EDITABLE.has(status);
  const initialModules = Array.isArray(activation.industryModules)
    ? activation.industryModules.map((value) => String(value))
    : [];

  return (
    <main>
      <PageHeader
        title="Business activities (required)"
        description="Choose the operational industry modules this operating business actually performs. BOMI never assumes Food & Beverage or any default activity — activation provisions modules strictly from your selections below."
      />
      <Callout tone="info" title="Activities belong to the operating business">
        <p className="text-sm">
          Each operating business maintains its own registered activities. After activation, you
          can register additional activities, withdraw unused activities, or reactivate them
          under <strong>Management → Access</strong> without affecting sibling businesses.
        </p>
      </Callout>

      <OnboardingIndustryActivitiesForm
        sessionId={id}
        expectedRevision={Number(row.revision ?? 1)}
        baseDraft={draft}
        editable={editable}
        initialModules={initialModules}
      />

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm">
        <Link
          href={`/onboarding/${id}/business`}
          className="font-medium text-[var(--bomi-text-muted)] hover:text-[var(--bomi-ink)]"
        >
          ← Back to Business identity
        </Link>
        <Link
          href={`/onboarding/${id}/locations`}
          className="font-medium text-[var(--bomi-copper)]"
        >
          Next: Locations →
        </Link>
      </div>
    </main>
  );
}
