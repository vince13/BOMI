import { apiGet } from "./api.server";
import { canAny, listNodes, listPermissions } from "./organisation.server";
import { enrichRowLabels, labelMap } from "./display-rows";
import type { JsonRecord } from "./records";

export async function loadConsWorkspace() {
  const [
    nodes,
    permissionsResult,
    projects,
    sites,
    wbsNodes,
    workPackages,
    activities,
    progressReports,
    progressVerifications,
    delays,
    boqVersions,
    boqLines,
    projectBudgets,
    projectBudgetLines,
  ] = await Promise.all([
    listNodes(),
    listPermissions(),
    apiGet<JsonRecord[]>("/api/v1/operational/cons/projects"),
    apiGet<JsonRecord[]>("/api/v1/operational/cons/sites"),
    apiGet<JsonRecord[]>("/api/v1/operational/cons/wbs-nodes"),
    apiGet<JsonRecord[]>("/api/v1/operational/cons/work-packages"),
    apiGet<JsonRecord[]>("/api/v1/operational/cons/activities"),
    apiGet<JsonRecord[]>("/api/v1/operational/cons/progress-reports"),
    apiGet<JsonRecord[]>("/api/v1/operational/cons/progress-verifications"),
    apiGet<JsonRecord[]>("/api/v1/operational/cons/delays"),
    apiGet<JsonRecord[]>("/api/v1/operational/cons/boq-versions"),
    apiGet<JsonRecord[]>("/api/v1/operational/cons/boq-lines"),
    apiGet<JsonRecord[]>("/api/v1/operational/cons/project-budgets"),
    apiGet<JsonRecord[]>("/api/v1/operational/cons/project-budget-lines"),
  ]);

  const p = permissionsResult.ok ? permissionsResult.data : [];
  const projectMap = projects.ok ? labelMap(projects.data, "id", ["project_code", "name"]) : new Map();
  const activityMap = activities.ok ? labelMap(activities.data, "id", ["code", "name"]) : new Map();
  const reportMap = progressReports.ok
    ? labelMap(progressReports.data, "id", ["reported_on"])
    : new Map();

  const manageProjects = canAny(p, "construction.manage_projects", nodes);
  const manageSites = canAny(p, "construction.manage_sites", nodes);
  const manageScope = canAny(p, "construction.manage_scope", nodes);
  const recordProgress = canAny(p, "construction.record_progress", nodes);
  const verifyProgress = canAny(p, "construction.verify_progress", nodes);
  const recordDelay = canAny(p, "construction.record_delay", nodes);
  const manageBoq = canAny(p, "construction.manage_boq", nodes);
  const manageBudget = canAny(p, "construction.manage_budget", nodes);

  const boqVersionMap = boqVersions.ok
    ? labelMap(boqVersions.data, "id", ["title", "version_number"])
    : new Map();
  const budgetMap = projectBudgets.ok
    ? labelMap(projectBudgets.data, "id", ["version_number", "currency_code"])
    : new Map();

  const verifiedReportIds = new Set(
    progressVerifications.ok
      ? progressVerifications.data.map((r) => String(r.report_id))
      : [],
  );

  return {
    nodes,
    permissionsResult,
    projects,
    sites,
    wbsNodes,
    workPackages,
    activities,
    progressReports,
    progressVerifications,
    delays,
    manageProjects,
    manageSites,
    manageScope,
    recordProgress,
    verifyProgress,
    recordDelay,
    manageBoq,
    manageBudget,
    boqVersions,
    boqLines,
    projectBudgets,
    projectBudgetLines,
    activityOpts: activities.ok
      ? activities.data.map((a) => ({
          id: String(a.id),
          label: `${String(a.code ?? "")} — ${String(a.name ?? a.id)}`.trim(),
          detail: String(a.progress_method ?? ""),
        }))
      : [],
    reportOpts: progressReports.ok
      ? progressReports.data
          .filter((r) => !verifiedReportIds.has(String(r.id)))
          .map((r) => ({
            id: String(r.id),
            label: `Report ${reportMap.get(String(r.id)) ?? String(r.id).slice(0, 8)}`,
            detail: `Activity ${String(r.activity_id).slice(0, 8)}…`,
          }))
      : [],
    display: {
      sites: sites.ok
        ? {
            ok: true as const,
            data: enrichRowLabels(sites.data, [
              { sourceKey: "project_id", targetKey: "project_label", lookup: projectMap },
            ]),
          }
        : sites,
      activities: activities.ok
        ? {
            ok: true as const,
            data: enrichRowLabels(activities.data, [
              { sourceKey: "work_package_id", targetKey: "work_package_label", lookup: new Map() },
            ]),
          }
        : activities,
      progressReports: progressReports.ok
        ? {
            ok: true as const,
            data: enrichRowLabels(progressReports.data, [
              { sourceKey: "activity_id", targetKey: "activity_label", lookup: activityMap },
            ]),
          }
        : progressReports,
      delays: delays.ok
        ? {
            ok: true as const,
            data: enrichRowLabels(delays.data, [
              { sourceKey: "activity_id", targetKey: "activity_label", lookup: activityMap },
            ]),
          }
        : delays,
      boqLines: boqLines.ok
        ? {
            ok: true as const,
            data: enrichRowLabels(boqLines.data, [
              { sourceKey: "boq_version_id", targetKey: "boq_version_label", lookup: boqVersionMap },
            ]),
          }
        : boqLines,
      projectBudgetLines: projectBudgetLines.ok
        ? {
            ok: true as const,
            data: enrichRowLabels(projectBudgetLines.data, [
              {
                sourceKey: "project_budget_id",
                targetKey: "budget_label",
                lookup: budgetMap,
              },
            ]),
          }
        : projectBudgetLines,
    },
    stats: {
      projectCount: projects.ok ? projects.data.length : 0,
      siteCount: sites.ok ? sites.data.length : 0,
      activityCount: activities.ok ? activities.data.length : 0,
      openReportCount: progressReports.ok
        ? progressReports.data.filter((r) => !verifiedReportIds.has(String(r.id))).length
        : 0,
      boqVersionCount: boqVersions.ok ? boqVersions.data.length : 0,
      projectBudgetCount: projectBudgets.ok ? projectBudgets.data.length : 0,
    },
  };
}