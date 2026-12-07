import Link from "next/link";
import { apiGet } from "../../../lib/api.server";
import { DataPanel } from "../../../components/DataPanel";
import { PageHeader } from "../../../components/PageHeader";
import type { JsonRecord } from "../../../lib/records";

export const dynamic = "force-dynamic";

export default async function OnboardingListPage() {
  const sessions = await apiGet<JsonRecord[]>("/api/v1/onboarding");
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
        result={sessions}
        columns={[
          "id",
          "status",
          "scope_type",
          "scope_id",
          "revision",
          "updated_at",
          "owner_user_account_id",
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
                  {String(row.id)} — {String(row.status)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
