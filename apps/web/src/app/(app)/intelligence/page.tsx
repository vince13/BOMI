import { Suspense } from "react";
import { loadAiWorkspace } from "../../../lib/ai-workspace.server";
import { resolveIntelligenceTab } from "../../../lib/intelligence-tabs";
import { IntelligenceWorkspace } from "../../../components/intelligence/IntelligenceWorkspace";

export const dynamic = "force-dynamic";

export default async function IntelligencePage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ws = await loadAiWorkspace();
  const query = searchParams ? await searchParams : {};
  const firstString = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] : value;
  const requestedTask = firstString(query.task);
  const requestedScopeType = firstString(query.scopeType);
  const requestedScopeId = firstString(query.scopeId);
  const allowedTasks = new Set([
    "inventory",
    "product_performance",
    "procurement",
    "operations",
    "finance",
  ]);

  const initialTab = resolveIntelligenceTab({
    tabParam: firstString(query.tab),
    initialTaskKey: requestedTask && allowedTasks.has(requestedTask) ? requestedTask : undefined,
  });

  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-6xl px-4 py-10 text-sm text-[var(--bomi-text-muted)]">
          Loading intelligence…
        </main>
      }
    >
    <IntelligenceWorkspace
      initialTab={initialTab}
      nodes={ws.nodes}
      permissions={ws.permissions}
      modelNodes={ws.modelNodes}
      analysisNodes={ws.analysisNodes}
      providerNodes={ws.providerNodes}
      taskNodes={ws.taskNodes}
      reviewNodes={ws.reviewNodes}
      testProviderNodes={ws.testProviderNodes}
      budgetNodes={ws.budgetNodes}
      scheduleNodes={ws.scheduleNodes}
      submitWorkflowNodes={ws.submitWorkflowNodes}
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
      providerTestsResult={ws.providerTests}
      defaultModelsResult={ws.defaultModels}
      usageBudgetsResult={ws.usageBudgets}
      schedulesResult={ws.schedules}
      initialTaskKey={requestedTask && allowedTasks.has(requestedTask) ? requestedTask : undefined}
      initialScopeType={requestedScopeType}
      initialScopeId={requestedScopeId}
    />
    </Suspense>
  );
}
