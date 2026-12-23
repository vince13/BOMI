import Link from "next/link";
import { notFound } from "next/navigation";
import { OnboardingActivationDraftForm } from "../../../../../components/onboarding/OnboardingActivationDraftForm";
import { PageHeader } from "../../../../../components/PageHeader";
import { Callout } from "../../../../../components/Callout";
import { apiGet } from "../../../../../lib/api.server";
import { mergeActiveUserAccountOptions } from "../../../../../lib/entity-options";
import { draftOwnerContact } from "../../../../../lib/onboarding-session-display";
import { hasManageGrantsAtTenant } from "../../../../../lib/onboarding-permissions";
import { listPermissions } from "../../../../../lib/organisation.server";
import type { JsonRecord } from "../../../../../lib/records";

export const dynamic = "force-dynamic";

const EDITABLE = new Set(["draft", "in_progress", "saved", "clarification_required"]);

export default async function OnboardingPeoplePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [session, members, permissions] = await Promise.all([
    apiGet<JsonRecord>(`/api/v1/onboarding/${id}`),
    apiGet<JsonRecord[]>("/api/v1/workforce/members"),
    listPermissions(),
  ]);
  if (!session.ok) notFound();
  const row = session.data;
  const draft = (row.draft_content as Record<string, unknown>) ?? {};
  const activation = (draft.activation as Record<string, string>) ?? {};
  const status = String(row.status ?? "");
  const editable = EDITABLE.has(status);
  const perms = permissions.ok ? permissions.data : [];
  const directoryResult = hasManageGrantsAtTenant(perms)
    ? await apiGet<JsonRecord[]>("/api/v1/organisation/directory/user-accounts")
    : null;
  const userOptions = mergeActiveUserAccountOptions(
    members.ok ? members.data : [],
    directoryResult?.ok ? directoryResult.data : [],
  );
  const contact = draftOwnerContact(row);

  return (
    <main>
      <PageHeader
        title="People & client admin (draft)"
        description="Separate who runs this onboarding draft (session login owner on Workspace) from who will own and operate the business in BOMI after activation."
      />
      <Callout tone="info" title="What happens after activation">
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          <li>
            Activation creates the legal entity, business, brand, branch, and location from the{" "}
            <Link href={`/onboarding/${id}/business`} className="font-medium text-[var(--bomi-copper)]">
              Business
            </Link>{" "}
            and{" "}
            <Link href={`/onboarding/${id}/locations`} className="font-medium text-[var(--bomi-copper)]">
              Locations
            </Link>{" "}
            tabs.
          </li>
          <li>
            The <strong>client administrator</strong> below receives bootstrap grants (operations admin).
          </li>
          <li>
            Additional staff (chairman, CEO, kitchen, finance, and so on) are invited and granted on{" "}
            <Link href="/management" className="font-medium text-[var(--bomi-copper)]">
              Management → People & Access
            </Link>{" "}
            – not inside this onboarding session today.
          </li>
        </ul>
      </Callout>
      <OnboardingActivationDraftForm
        sessionId={id}
        expectedRevision={Number(row.revision ?? 1)}
        baseDraft={draft}
        initialBootstrapAdminUserAccountId={activation.bootstrapAdminUserAccountId ?? ""}
        initialRoleNotes={activation.roleNotes ?? ""}
        userOptions={userOptions}
        editable={editable}
      />
      <Callout tone="info" title="Business owner contact (name / email / phone)">
        <p className="text-sm">
          Record the human owner or primary contact on the{" "}
          <Link href={`/onboarding/${id}/business`} className="font-medium text-[var(--bomi-copper)]">
            Business
          </Link>{" "}
          tab. That is informational for reviewers until you link them to a BOMI login above or invite them
          after activation.
          {contact.name || contact.email
            ? ` Current draft: ${[contact.name, contact.email, contact.phone].filter(Boolean).join(" · ")}`
            : " None recorded yet."}
        </p>
      </Callout>
    </main>
  );
}