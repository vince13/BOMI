import { apiGet, type ApiResult } from "./api.server";
import { can, canAny, listNodes, listPermissions } from "./organisation.server";
import type { JsonRecord } from "./records";

const permissionSkippedResult: ApiResult<JsonRecord[]> = {
  ok: false,
  status: 403,
  code: "permission_denied",
  message: "Permission is not granted.",
};

export async function loadAiWorkspace() {
  const [nodes, permissionsResult, models, prompts, analyses, sources, proposals] =
    await Promise.all([
      listNodes(),
      listPermissions(),
      apiGet<JsonRecord[]>("/api/v1/operational/ai/model-versions"),
      apiGet<JsonRecord[]>("/api/v1/operational/ai/prompt-versions"),
      apiGet<JsonRecord[]>("/api/v1/operational/ai/analyses"),
      apiGet<JsonRecord[]>("/api/v1/operational/ai/analysis-sources"),
      apiGet<JsonRecord[]>("/api/v1/operational/ai/configuration-proposals"),
    ]);

  const p = permissionsResult.ok ? permissionsResult.data : [];
  const modelNodes = nodes.filter((node) => can(p, "ai.register_model", node));
  const analysisNodes = nodes.filter((node) => can(p, "ai.record_analysis", node));
  const providerNodes = nodes.filter((node) => can(p, "ai.manage_providers", node));
  const taskNodes = nodes.filter((node) => can(p, "ai.run_task", node));
  const reviewNodes = nodes.filter((node) => can(p, "ai.review_output", node));
  const testProviderNodes = nodes.filter((node) => can(p, "ai.test_providers", node));
  const budgetNodes = nodes.filter((node) => can(p, "ai.manage_budgets", node));
  const scheduleNodes = nodes.filter((node) => can(p, "ai.manage_schedules", node));
  const submitWorkflowNodes = nodes.filter((node) => can(p, "ai.submit_workflow", node));
  const registerModel = modelNodes.length > 0;
  const recordAnalysis = analysisNodes.length > 0;
  const canRead = canAny(p, "ai.read", nodes);
  const canUse = (code: string) => permissionsResult.ok && canAny(p, code, nodes);

  const canViewProviderInfrastructure =
    permissionsResult.ok &&
    (providerNodes.length > 0 ||
      testProviderNodes.length > 0 ||
      taskNodes.length > 0 ||
      reviewNodes.length > 0 ||
      scheduleNodes.length > 0 ||
      canRead);
  const canViewTaskRuns =
    permissionsResult.ok && (taskNodes.length > 0 || reviewNodes.length > 0 || canRead);
  const canViewUsage = canUse("ai.view_usage") || canUse("ai.manage_budgets") || canViewTaskRuns;
  const canViewBudgets =
    permissionsResult.ok && (canUse("ai.view_usage") || canUse("ai.manage_budgets") || canRead);
  const canViewSchedules =
    permissionsResult.ok &&
    (scheduleNodes.length > 0 || taskNodes.length > 0 || reviewNodes.length > 0 || canRead);
  const canViewProviderTests =
    permissionsResult.ok &&
    (testProviderNodes.length > 0 ||
      providerNodes.length > 0 ||
      taskNodes.length > 0 ||
      reviewNodes.length > 0 ||
      canRead);
  const canViewDefaults =
    permissionsResult.ok &&
    (providerNodes.length > 0 || taskNodes.length > 0 || reviewNodes.length > 0 || canRead);

  const [
    providerConnections,
    executableModels,
    taskCatalogue,
    taskRuns,
    usage,
    providerTests,
    defaultModels,
    usageBudgets,
    schedules,
  ] = await Promise.all([
    canViewProviderInfrastructure
      ? apiGet<JsonRecord[]>("/api/v1/ai/provider-connections")
      : permissionSkippedResult,
    canViewProviderInfrastructure
      ? apiGet<JsonRecord[]>("/api/v1/ai/executable-models")
      : permissionSkippedResult,
    canViewProviderInfrastructure
      ? apiGet<JsonRecord[]>("/api/v1/ai/task-catalogue")
      : permissionSkippedResult,
    canViewTaskRuns ? apiGet<JsonRecord[]>("/api/v1/ai/task-runs") : permissionSkippedResult,
    canViewUsage ? apiGet<JsonRecord[]>("/api/v1/ai/usage") : permissionSkippedResult,
    canViewProviderTests
      ? apiGet<JsonRecord[]>("/api/v1/ai/provider-connection-tests")
      : permissionSkippedResult,
    canViewDefaults ? apiGet<JsonRecord[]>("/api/v1/ai/default-models") : permissionSkippedResult,
    canViewBudgets ? apiGet<JsonRecord[]>("/api/v1/ai/usage-budgets") : permissionSkippedResult,
    canViewSchedules
      ? apiGet<JsonRecord[]>("/api/v1/ai/analysis-schedules")
      : permissionSkippedResult,
  ]);

  return {
    nodes,
    permissions: p,
    permissionsResult,
    permissionsAvailable: permissionsResult.ok,
    models,
    prompts,
    analyses,
    sources,
    proposals,
    providerConnections,
    executableModels,
    taskCatalogue,
    taskRuns,
    usage,
    providerTests,
    defaultModels,
    usageBudgets,
    schedules,
    modelNodes,
    analysisNodes,
    providerNodes,
    taskNodes,
    reviewNodes,
    testProviderNodes,
    budgetNodes,
    scheduleNodes,
    submitWorkflowNodes,
    registerModel,
    recordAnalysis,
    canRead,
  };
}
