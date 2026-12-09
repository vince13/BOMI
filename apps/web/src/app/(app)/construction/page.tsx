import Link from "next/link";
import { loadConsWorkspace } from "../../../lib/cons-workspace.server";
import { ConsPageIntro } from "../../../components/cons/ConsPageIntro";
import { FbStatGrid } from "../../../components/fb/FbStatGrid";
import { DataTable } from "../../../components/DataTable";

export const dynamic = "force-dynamic";

export default async function ConstructionOverviewPage() {
  const ws = await loadConsWorkspace();
  const quick = [
    ws.manageProjects ? { href: "/construction/projects", label: "Projects & sites" } : null,
    ws.recordProgress || ws.verifyProgress
      ? { href: "/construction/field", label: "Field progress & delays" }
      : null,
    ws.manageBoq || ws.manageBudget
      ? { href: "/construction/commercial", label: "Commercial (BOQ & budgets)" }
      : null,
  ].filter(Boolean) as { href: string; label: string }[];

  return (
    <main>
      <ConsPageIntro
        title="Operational overview"
        description="IMPL-013 Release 1 shell plus P10-C4 commercial tranche: projects, sites, scope, field progress, delays, and BOQ/project budgets. Schedule baselines UI and procurement bridges (C5+) remain deferred."
      />
      <FbStatGrid
        items={[
          { label: "Projects", value: ws.stats.projectCount },
          { label: "Sites", value: ws.stats.siteCount },
          { label: "Activities", value: ws.stats.activityCount },
          { label: "Reports awaiting verification", value: ws.stats.openReportCount },
        ]}
      />
      {quick.length > 0 ? (
        <ul className="mt-10 grid gap-4 sm:grid-cols-2">
          {quick.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="block rounded-xl border border-[var(--bomi-border)] bg-white/80 p-5 shadow-sm transition hover:border-[var(--bomi-copper)]"
              >
                <span className="font-semibold">{item.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-8 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm" role="status">
          No construction write permissions are visible at your scopes. Ask an administrator for
          construction.read and operational grants.
        </p>
      )}
      <DataTable
        title="Recent progress reports"
        result={ws.display.progressReports}
        columns={[
          { key: "activity_label", label: "Activity" },
          { key: "reported_on", label: "Reported on" },
          { key: "reported_percentage", label: "% reported" },
          { key: "progress_method", label: "Method" },
        ]}
        empty="No progress reports are visible yet."
        testId="cons-overview-reports"
      />
    </main>
  );
}