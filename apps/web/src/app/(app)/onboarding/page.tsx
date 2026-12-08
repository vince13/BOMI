import Link from "next/link";
import { apiGet } from "../../../lib/api.server";
import { enrichRowLabels, labelMap } from "../../../lib/display-rows";
import { DataPanel } from "../../../components/DataPanel";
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
      }))
  : [];

  return (
    <main>
      <PageHeader
        title="Business onboarding"
        description="Resumable drafts, canonical references only, explicit submit and owner review. Saved is not approved; approved is not activated."
      />
      <p className="mt-2 text-sm">
        <Link href="/onboarding/new" className="underline">
          Start a new onboarding draft
        </Link>
      </p>
      <DataPanel
        title="Onboarding sessions"
        result={sessions.ok ? { ok: true as const, data: display } : sessions}
        columns={[
          "session_summary",
          "status",
          "scope_type",
          "revision",
          "updated_at",
          "owner_label",
        ]}
        empty="No onboarding sessions are visible to this actor."
        testId="onboarding-sessions"
      />
      {sessions.ok && sessions.data.length > 0 ? (
        <section className="mt-4 text-sm">
          <h2 className="font-semibold">Open a session</h2>
          <ul className="mt-2 list-disc pl-5">
            {sessions.data.map((row) => (
              <li key={String(row.id)}>
                <Link href={`/onboarding/${row.id}`} className="underline">
                  {sessionLinkLabel(row)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}