import Link from "next/link";
import { apiGet } from "../../../../../lib/api.server";
import { Callout } from "../../../../../components/Callout";
import { PageBreadcrumbs } from "../../../../../components/PageBreadcrumbs";
import { PageHeader } from "../../../../../components/PageHeader";
import type { JsonRecord } from "../../../../../lib/records";

export const dynamic = "force-dynamic";

export default async function RecruitmentOpeningsPage() {
  const openings = await apiGet<JsonRecord[]>("/api/v1/recruitment/openings");
  const rows = openings.ok ? openings.data : [];

  return (
    <div className="space-y-8">
      <PageBreadcrumbs
        items={[
          { href: "/management", label: "Management" },
          { href: "/management/recruitment", label: "Recruitment" },
          { href: "/management/recruitment/openings", label: "Openings" },
        ]}
      />
      <PageHeader
        eyebrow="Recruitment"
        title="Openings"
        description="Draft openings stay internal. Only published openings appear on the public careers page."
      />
      <p className="text-sm">
        <Link href="/management/recruitment/openings/new" className="font-semibold text-[var(--bomi-copper)]">
          Create a draft opening
        </Link>
      </p>
      {!openings.ok ? (
        <Callout tone="warn" title="Openings could not be loaded">
          {openings.message}
        </Callout>
      ) : null}
      <div className="overflow-x-auto rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)]">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-[var(--bomi-paper)] text-xs uppercase tracking-[0.12em] text-[var(--bomi-text-muted)]">
            <tr>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Slug</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Department</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-[var(--bomi-text-muted)]" colSpan={4}>
                  No openings are visible to this actor.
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
                      {String(row.title ?? "Opening")}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{String(row.slug ?? "")}</td>
                  <td className="px-4 py-3">{String(row.status ?? "")}</td>
                  <td className="px-4 py-3">{String(row.department_label ?? "")}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
