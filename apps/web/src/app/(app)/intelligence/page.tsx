import { loadAiWorkspace } from "../../../lib/ai-workspace.server";
import { IntelligenceWorkspace } from "../../../components/intelligence/IntelligenceWorkspace";

export const dynamic = "force-dynamic";

export default async function IntelligencePage() {
  const ws = await loadAiWorkspace();

  return (
    <IntelligenceWorkspace
      nodes={ws.nodes}
      permissions={ws.permissions}
      modelNodes={ws.modelNodes}
      analysisNodes={ws.analysisNodes}
      providerNodes={ws.providerNodes}
      taskNodes={ws.taskNodes}
      reviewNodes={ws.reviewNodes}
      canRead={ws.canRead}
      registerModel={ws.registerModel}
      recordAnalysis={ws.recordAnalysis}
      permissionsAvailable={ws.permissionsAvailable}
      modelsResult={ws.models}
      promptsResult={ws.prompts}
      analysesResult={ws.analyses}
      sourcesResult={ws.sources}
      proposalsResult={ws.proposals}
      providerConnectionsResult={ws.providerConnections}
      executableModelsResult={ws.executableModels}
      taskCatalogueResult={ws.taskCatalogue}
      taskRunsResult={ws.taskRuns}
      usageResult={ws.usage}
    />
  );
}
