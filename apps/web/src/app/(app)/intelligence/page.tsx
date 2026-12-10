import { loadAiWorkspace } from "../../../lib/ai-workspace.server";
import { WorkspacePageIntro } from "../../../components/WorkspacePageIntro";
import { ContentSection } from "../../../components/ContentSection";
import { DataTable } from "../../../components/DataTable";
import { ApiForm } from "../../../components/ApiForm";
import { RecordPanel } from "../../../components/RecordPanel";
import { Callout } from "../../../components/Callout";

export const dynamic = "force-dynamic";

export default async function IntelligencePage() {
  const ws = await loadAiWorkspace();
  const showPanel = ws.registerModel || ws.recordAnalysis;

  return (
    <main data-testid="ai-workspace">
      <WorkspacePageIntro
        eyebrow="Intelligence"
        title="Recorded analyses"
        description="Human-entered interpretations with cited sources. No external model calls in this release."
      />
      {!ws.canRead ? (
        <Callout tone="warn" title="Read access required">
          <code className="text-xs">ai.read</code> at your scopes is needed to list analyses.
        </Callout>
      ) : (
        <ContentSection title="Catalogue">
          <DataTable
            title="Model labels"
            className="mt-0"
            result={ws.models}
            columns={[
              { key: "provider_label", label: "Provider label" },
              { key: "version_label", label: "Version" },
            ]}
          />
          <DataTable
            title="Analyses"
            className="mt-0"
            result={ws.analyses}
            columns={[
              { key: "analysis_kind", label: "Kind" },
              { key: "created_at", label: "Recorded" },
            ]}
            testId="ai-analyses-table"
          />
        </ContentSection>
      )}
      {showPanel ? (
        <RecordPanel title="Record intelligence" className="mt-10">
          {ws.registerModel ? (
            <>
              <ApiForm
                title="Register model label"
                endpoint="/api/bomi/ai/model-versions"
                nodes={ws.nodes}
                fields={[
                  { name: "providerLabel", label: "Provider label", required: true },
                  { name: "versionLabel", label: "Version label", required: true },
                ]}
                submitLabel="Register model"
              />
              <ApiForm
                title="Register prompt version"
                endpoint="/api/bomi/ai/prompt-versions"
                nodes={ws.nodes}
                fields={[
                  { name: "modelVersionId", label: "Model version UUID", required: true },
                  { name: "promptText", label: "Prompt text", required: true, type: "textarea" },
                ]}
                submitLabel="Save prompt"
              />
            </>
          ) : null}
          {ws.recordAnalysis ? (
            <ApiForm
              title="Record analysis (human-entered)"
              endpoint="/api/bomi/ai/analyses"
              nodes={ws.nodes}
              fields={[
                {
                  name: "analysisKind",
                  label: "Kind",
                  type: "select",
                  required: true,
                  options: ["explanation", "anomaly", "risk", "forecast", "recommendation"],
                },
                { name: "modelVersionId", label: "Model version UUID", required: true },
                { name: "promptVersionId", label: "Prompt version UUID", required: true },
                { name: "assumptions", label: "Assumptions", required: true, type: "textarea" },
                { name: "uncertainty", label: "Uncertainty", required: true, type: "textarea" },
                { name: "interpretation", label: "Interpretation", required: true, type: "textarea" },
                {
                  name: "sourceModule",
                  label: "Source module",
                  type: "select",
                  required: true,
                  options: [
                    "finance",
                    "procurement",
                    "inventory",
                    "food_and_beverage",
                    "hospitality",
                    "construction",
                    "reporting",
                  ],
                },
                { name: "sourceKind", label: "Source kind", required: true },
                { name: "sourceId", label: "Source record UUID", required: true },
              ]}
              submitLabel="Record analysis"
            />
          ) : null}
        </RecordPanel>
      ) : null}
    </main>
  );
}