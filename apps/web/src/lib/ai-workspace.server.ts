import { apiGet } from "./api.server";
import { can, canAny, listNodes, listPermissions } from "./organisation.server";
import type { JsonRecord } from "./records";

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
  const registerModel = modelNodes.length > 0;
  const recordAnalysis = analysisNodes.length > 0;
  const canRead = canAny(p, "ai.read", nodes);

  return {
    nodes,
    permissionsResult,
    permissionsAvailable: permissionsResult.ok,
    models,
    prompts,
    analyses,
    sources,
    proposals,
    modelNodes,
    analysisNodes,
    registerModel,
    recordAnalysis,
    canRead,
  };
}