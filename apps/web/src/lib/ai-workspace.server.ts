import { apiGet } from "./api.server";
import { canAny, listNodes, listPermissions } from "./organisation.server";
import type { JsonRecord } from "./records";

export async function loadAiWorkspace() {
  const [nodes, permissionsResult, models, prompts, analyses, proposals] = await Promise.all([
    listNodes(),
    listPermissions(),
    apiGet<JsonRecord[]>("/api/v1/operational/ai/model-versions"),
    apiGet<JsonRecord[]>("/api/v1/operational/ai/prompt-versions"),
    apiGet<JsonRecord[]>("/api/v1/operational/ai/analyses"),
    apiGet<JsonRecord[]>("/api/v1/operational/ai/configuration-proposals"),
  ]);

  const p = permissionsResult.ok ? permissionsResult.data : [];
  const registerModel = canAny(p, "ai.register_model", nodes);
  const recordAnalysis = canAny(p, "ai.record_analysis", nodes);
  const canRead = canAny(p, "ai.read", nodes);

  return {
    nodes,
    permissionsResult,
    models,
    prompts,
    analyses,
    proposals,
    registerModel,
    recordAnalysis,
    canRead,
  };
}