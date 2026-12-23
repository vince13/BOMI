import { apiGet } from "../../../lib/api.server";
import { buildOnboardingSessionDisplayRows } from "../../../lib/onboarding-session-display-rows.server";
import { loadOnboardingUserLabels } from "../../../lib/onboarding-user-labels.server";
import { listNodes, listPermissions } from "../../../lib/organisation.server";
import { ContentSection } from "../../../components/ContentSection";
import { QuickActionLink } from "../../../components/QuickActionLink";
import { OnboardingSessionOpenCards } from "../../../components/onboarding/OnboardingSessionOpenCards";
import { OnboardingSessionsTable } from "../../../components/onboarding/OnboardingSessionsTable";
import { PageHeader } from "../../../components/PageHeader";
import type { JsonRecord } from "../../../lib/records";

export const dynamic = "force-dynamic";

export default async function OnboardingListPage() {
  const [sessions, ps, nodes] = await Promise.all([
    apiGet<JsonRecord[]>("/api/v1/onboarding"),
    listPermissions(),
    listNodes(),
  ]);
  const permissions = ps.ok ? ps.data : [];
  const userLabels = await loadOnboardingUserLabels(permissions);
  const displayRows =
    sessions.ok ? buildOnboardingSessionDisplayRows(sessions.data, nodes, userLabels) : [];

  return (
    <main>
      <PageHeader
        title="Business onboarding"
        description="Prepare a new business setup in a draft: fill in proposed details, submit for review, then activate. Saving keeps work in progress – it is not approval, and approval does not switch on live organisation records."
      />
      <div className="mb-8 grid gap-3 sm:grid-cols-2">
        <QuickActionLink
          href="/onboarding/new"
          label="Start new draft"
          description="Open a scoped session. You will add business and location details before submit."
        />
      </div>
      <ContentSection title="Your sessions">
        <OnboardingSessionsTable
          title="Onboarding sessions"
          description="Business name comes from the draft (operating or legal name) or the scope node. Use More info for scope, profile, and owner contact."
          rows={displayRows}
          empty="No onboarding sessions visible. Start a new draft when you hold workflow.submit at the chosen scope."
        />
      </ContentSection>
      {displayRows.length > 0 ? (
        <ContentSection title="Open a session" className="mt-8">
          <p className="mb-3 text-sm text-[var(--bomi-text-muted)]">
            Short cuts to each draft. Cards show the business name and status – click anywhere on a card to
            continue.
          </p>
          <OnboardingSessionOpenCards rows={displayRows} />
        </ContentSection>
      ) : null}
      {!sessions.ok ? (
        <p className="mt-4 text-sm text-[var(--bomi-text-muted)]">
          Sessions could not be loaded ({sessions.message}).
        </p>
      ) : null}
    </main>
  );
}