import Link from "next/link";
import { apiGet } from "../../../lib/api.server";
import { enrichRowLabels, labelMap } from "../../../lib/display-rows";
import { ContentSection } from "../../../components/ContentSection";
import { QuickActionLink } from "../../../components/QuickActionLink";
import { DataTable } from "../../../components/DataTable";
import { PageHeader } from "../../../components/PageHeader";
import type { JsonRecord } from "../../../lib/records";

export const dynamic = "force-dynamic";

function sessionLinkLabel(row: JsonRecord): string {
  const status = String(row.status ?? "draft");
  const rev = row.revision != null ? `rev ${row.revision}` : "";
  const updated = row.updated_at ? String(row.updated_at).slice(0, 10) : "";
  return [status, rev, updated].filter(Boolean).join(" · ");
}

export default async function OnboardingListPage() {
  const [sessions, members] = await Promise.all([
    apiGet<JsonRecord[]>("/api/v1/onboarding"),
    apiGet<JsonRecord[]>("/api/v1/workforce/members"),
  ]);
  const ownerLabels = members.ok ? labelMap(members.data, "id", ["legal_name", "name"]) : new Map();
  const display = sessions.ok
    ? enrichRowLabels(sessions.data, [
        { sourceKey: "owner_user_account_id", targetKey: "owner_label", lookup: ownerLabels },
      ]).map((row) => ({
        ...row,
        session_summary: sessionLinkLabel(row),
        open_href: `/onboarding/${row.id}`,
      }))
    : [];

  return (
    <main>
      <PageHeader
        title="Business onboarding"
        description="Resumable drafts with explicit submit and review. Saved is not approved; approved is not activated."
      />
      <div className="mb-8 grid gap-3 sm:grid-cols-2">
        <QuickActionLink
          href="/onboarding/new"
          label="Start new draft"
          description="Create a session at tenant or business scope."
        />
      </div>
      <ContentSection title="Your sessions">
        <DataTable
          title="Onboarding sessions"
          className="mt-0"
          result={sessions.ok ? { ok: true as const, data: display } : sessions}
          columns={[
            { key: "session_summary", label: "Session" },
            { key: "status", label: "Status" },
            { key: "owner_label", label: "Owner" },
            { key: "updated_at", label: "Updated" },
          ]}
          empty="No onboarding sessions visible. Start a new draft when authorised."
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