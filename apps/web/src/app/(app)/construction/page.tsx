import { loadConsWorkspace } from "../../../lib/cons-workspace.server";
import { ConsPageIntro } from "../../../components/cons/ConsPageIntro";
import { FbStatGrid } from "../../../components/fb/FbStatGrid";
import { ContentSection } from "../../../components/ContentSection";
import { QuickActionLink } from "../../../components/QuickActionLink";
import { Callout } from "../../../components/Callout";
import { DataTable } from "../../../components/DataTable";

export const dynamic = "force-dynamic";

export default async function ConstructionOverviewPage() {
  const ws = await loadConsWorkspace();
  const quick = [
    ws.manageProjects
      ? { href: "/construction/projects", label: "Projects & sites", desc: "Project shell and site nodes." }
      : null,
    ws.recordProgress || ws.verifyProgress
      ? { href: "/construction/field", label: "Field progress", desc: "Progress reports, verification, delays." }
      : null,
    ws.manageBoq || ws.manageBudget
      ? { href: "/construction/commercial", label: "Commercial", desc: "BOQ versions and project budgets." }
      : null,
  ].filter(Boolean) as { href: string; label: string; desc: string }[];

  return (
    <main>
      <ConsPageIntro
        title="Operational overview"
        description="Projects, sites, field progress, and commercial BOQ/budgets. Schedule baselines and C5+ remain deferred."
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
        <ContentSection title="Where to go next" className="mt-8">
          <div className="grid gap-3 sm:grid-cols-2">
            {quick.map((item) => (
              <QuickActionLink
                key={item.href}
                href={item.href}
                label={item.label}
                description={item.desc}
              />
            ))}
          </div>
        </ContentSection>
      ) : (
        <div className="mt-8">
          <Callout tone="warn" title="No write access visible">
            Ask an administrator for construction operational grants.
          </Callout>
        </div>
      )}
      <ContentSection title="Recent field activity" className="mt-8">
        <DataTable
          title="Progress reports"
          className="mt-0"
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
      </ContentSection>
    </main>
  );
}