import Link from "next/link";
import { apiGet } from "../../../../../lib/api.server";
import { Callout } from "../../../../../components/Callout";
import { PageBreadcrumbs } from "../../../../../components/PageBreadcrumbs";
import { PageHeader } from "../../../../../components/PageHeader";
import { RecruitmentCareersControls } from "../../../../../components/recruitment/RecruitmentCareersControls";
import { RecruitmentOpeningStatusBadge } from "../../../../../components/recruitment/RecruitmentOpeningStatusBadge";
import {
  careersSiteBaseUrl,
  recruitmentBusinessIdForSession,
} from "../../../../../lib/recruitment-business.server";
import type { JsonRecord } from "../../../../../lib/records";

export const dynamic = "force-dynamic";

export default async function RecruitmentOpeningsPage() {
  const businessId = await recruitmentBusinessIdForSession();
  const [openings, settings] = await Promise.all([
    apiGet<JsonRecord[]>("/api/v1/recruitment/openings"),
    businessId
      ? apiGet<JsonRecord>(`/api/v1/recruitment/settings?businessId=${encodeURIComponent(businessId)}`)
      : Promise.resolve({ ok: false as const, message: "No business scope." }),
  ]);
  const rows = openings.ok ? openings.data : [];
  const publishedCount = rows.filter((row) => row.status === "published").length;

  return (
    <div className="space-y-8">
      <PageBreadcrumbs
        items={[
          { href: "/management", label: "Management" },
          { href: "/management/recruitment", label: "Recruitment" },
          { href: "/management/recruitment/openings", label: "Vacancies" },
        ]}
      />
      <PageHeader
        eyebrow="Recruitment"
        title="Vacancies"
        description="Create, edit, publish vacancies, and control when the careers website accepts applications."
      />
      {businessId && settings.ok ? (
        <RecruitmentCareersControls
          businessId={businessId}
          careersSiteUrl={`${careersSiteBaseUrl()}/careers`}
          publishedCount={publishedCount}
          initialSettings={{
            publicIntakeEnabled: settings.data.publicIntakeEnabled === true,
            testIntakeEnabled: settings.data.testIntakeEnabled === true,
            privacyNoticeVersion: String(settings.data.privacyNoticeVersion ?? "1.0"),
            envPublicIngressForcedOn: settings.data.envPublicIngressForcedOn === true,
            envPublicIngressForcedOff: settings.data.envPublicIngressForcedOff === true,
          }}
        />
      ) : null}
      <p className="text-sm">
        <Link href="/management/recruitment/openings/new" className="font-semibold text-[var(--bomi-copper)]">
          Create a vacancy
        </Link>
      </p>
      {!openings.ok ? (
        <Callout tone="warn" title="Vacancies could not be loaded">
          {openings.message}
        </Callout>
      ) : null}
      <div className="overflow-x-auto rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)]">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-[var(--bomi-paper)] text-xs uppercase tracking-[0.12em] text-[var(--bomi-text-muted)]">
            <tr>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Public URL</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Applications</th>
              <th className="px-4 py-3">Updated</th>
              <th className="px-4 py-3">Manage</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-[var(--bomi-text-muted)]" colSpan={7}>
                  No vacancies are visible to this actor.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={String(row.id)} className="border-t border-[var(--bomi-border)]">
                  <td className="px-4 py-3">
                    <Link
                      href={`/management/recruitment/openings/${String(row.id)}`}
                      className="font-semibold text-[var(--bomi-copper)]"
                    >
                      {String(row.title ?? "Vacancy")}
                    </Link>
                  </td>
                  <td className="px-4 py-3">/careers/{String(row.slug ?? "")}</td>
                  <td className="px-4 py-3">
                    <RecruitmentOpeningStatusBadge status={String(row.status ?? "draft")} />
                  </td>
                  <td className="px-4 py-3">{String(row.department_label ?? "")}</td>
                  <td className="px-4 py-3">{String(row.application_count ?? 0)}</td>
                  <td className="px-4 py-3">{String(row.updated_at ?? "").replace("T", " ").slice(0, 16)}</td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/management/recruitment/openings/${String(row.id)}`}
                      className="font-semibold text-[var(--bomi-copper)]"
                    >
                      Edit
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
