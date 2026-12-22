import Link from "next/link";
import { apiGet } from "../../../../../lib/api.server";
import { Callout } from "../../../../../components/Callout";
import { PageBreadcrumbs } from "../../../../../components/PageBreadcrumbs";
import { PageHeader } from "../../../../../components/PageHeader";
import type { JsonRecord } from "../../../../../lib/records";

export const dynamic = "force-dynamic";

export default async function RecruitmentApplicationsPage() {
  const applications = await apiGet<JsonRecord[]>("/api/v1/recruitment/applications");
  const rows = applications.ok ? applications.data : [];

  return (
    <div className="space-y-8">
      <PageBreadcrumbs
        items={[
          { href: "/management", label: "Management" },
          { href: "/management/recruitment", label: "Recruitment" },
          { href: "/management/recruitment/applications", label: "Applications" },
        ]}
      />
      <PageHeader
        eyebrow="Recruitment"
        title="Applications register"
        description="Each row is a candidate application, not a staff or employment record."
      />
      {!applications.ok ? (
        <Callout tone="warn" title="Applications could not be loaded">
          {applications.message}
        </Callout>
      ) : null}
      <div className="overflow-x-auto rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)]">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-[var(--bomi-paper)] text-xs uppercase tracking-[0.12em] text-[var(--bomi-text-muted)]">
            <tr>
              <th className="px-4 py-3">Applicant</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Position</th>
              <th className="px-4 py-3">Submitted</th>
              <th className="px-4 py-3">Stage</th>
              <th className="px-4 py-3">Path</th>
              <th className="px-4 py-3">Reviewers</th>
              <th className="px-4 py-3">Followers</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-[var(--bomi-text-muted)]" colSpan={8}>
                  No applications are visible to this actor.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={String(row.id)} className="border-t border-[var(--bomi-border)]">
                  <td className="px-4 py-3">
                    <Link
                      href={`/management/recruitment/applications/${String(row.id)}`}
                      className="font-semibold text-[var(--bomi-copper)]"
                    >
                      {String(row.full_name ?? "Applicant")}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <div>{String(row.email ?? "")}</div>
                    <div className="text-[var(--bomi-text-muted)]">{String(row.phone ?? "")}</div>
                  </td>
                  <td className="px-4 py-3">{String(row.opening_title ?? row.opening_slug ?? "")}</td>
                  <td className="px-4 py-3">{String(row.submitted_at ?? "")}</td>
                  <td className="px-4 py-3">{String(row.stage ?? "").replaceAll("_", " ")}</td>
                  <td className="px-4 py-3">
                    {row.is_test === true || row.is_test === "t" ? "Test" : "Applicant"}
                  </td>
                  <td className="px-4 py-3">
                    {String(row.reviewer_display_names ?? "").trim() || "Unassigned"}
                  </td>
                  <td className="px-4 py-3">
                    {Number(row.observer_count ?? 0) > 0
                      ? String(row.observer_count)
                      : "—"}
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
