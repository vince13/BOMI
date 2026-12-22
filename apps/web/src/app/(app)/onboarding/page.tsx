import Link from "next/link";
import { apiGet } from "../../../lib/api.server";
import { loadOnboardingUserLabels } from "../../../lib/onboarding-user-labels.server";
import { listPermissions } from "../../../lib/organisation.server";
import { workflowActorLabel } from "../../../lib/workflow-directory-labels";
import { ContentSection } from "../../../components/ContentSection";
import { QuickActionLink } from "../../../components/QuickActionLink";
import { DataTable, type DataColumn } from "../../../components/DataTable";
import { PageHeader } from "../../../components/PageHeader";
import type { JsonRecord } from "../../../lib/records";

export const dynamic = "force-dynamic";

function sessionLinkLabel(row: JsonRecord): string {
  const status = String(row.status ?? "draft");
  const rev = row.revision != null ? `rev ${row.revision}` : "";
  const updated = row.updated_at ? String(row.updated_at).slice(0, 10) : "";
  return [status, rev, updated].filter(Boolean).join(" · ");
}

const sessionColumns: DataColumn[] = [
  { key: "session_summary", label: "Session" },
  { key: "status", label: "Status" },
  { key: "owner_label", label: "Owner" },
  { key: "updated_at", label: "Updated", format: "datetime" },
];

export default async function OnboardingListPage() {
  const [sessions, ps] = await Promise.all([
    apiGet<JsonRecord[]>("/api/v1/onboarding"),
    listPermissions(),
  ]);
  const permissions = ps.ok ? ps.data : [];
  const userLabels = await loadOnboardingUserLabels(permissions);
  const display = sessions.ok
    ? sessions.data.map((row) => ({
        ...row,
        session_summary: sessionLinkLabel(row),
        owner_label: workflowActorLabel(row.owner_user_account_id, userLabels),
        open_href: `/onboarding/${row.id}`,
      }))
    : [];

  return (
    <main>
      <PageHeader
        title="Business onboarding"
        description="Prepare a new business setup in a draft: fill in proposed details, submit for review, then activate. Saving keeps work in progress — it is not approval, and approval does not switch on live organisation records."
      />
      <div className="mb-8 grid gap-3 sm:grid-cols-2">
        <QuickActionLink
          href="/onboarding/new"
          label="Start new draft"
          description="Open a scoped session. You will add business and location details before submit."
        />
      </div>
      <ContentSection title="Your sessions">
        <DataTable
          title="Onboarding sessions"
          description="Each row is one draft journey. Open a session to edit sections, append sources, and submit when ready. Status shows where it is in the review pipeline."
          className="mt-0"
          result={sessions.ok ? { ok: true as const, data: display } : sessions}
          columns={sessionColumns}
          empty="No onboarding sessions visible. Start a new draft when you hold workflow.submit at the chosen scope."
          testId="onboarding-sessions"
        />
      </ContentSection>
      {sessions.ok && sessions.data.length > 0 ? (
        <ContentSection title="Open a session" className="mt-8">
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {sessions.data.map((row) => (
              <li key={String(row.id)}>
                <Link
                  href={`/onboarding/${row.id}`}
                  className="bomi-focus-ring block rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] px-4 py-3 font-medium no-underline hover:border-[var(--bomi-copper)]"
                >
                  {sessionLinkLabel(row)}
                </Link>
              </li>
            ))}
          </ul>
        </ContentSection>
      ) : null}
    </main>
  );
}