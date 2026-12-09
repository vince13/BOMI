import { loadAiWorkspace } from "../../../lib/ai-workspace.server";
import { DataTable } from "../../../components/DataTable";
import { ApiForm } from "../../../components/ApiForm";

export const dynamic = "force-dynamic";

export default async function IntelligencePage() {
  const ws = await loadAiWorkspace();
  return (
    <main className="mx-auto max-w-6xl px-4 pb-16 pt-6 md:px-6" data-testid="ai-workspace">
      <header className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-wider text-[var(--bomi-copper)]">
          Intelligence (STEP-13 tranche 1)
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[var(--bomi-ink)]">
          Recorded analyses
        </h1>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-[var(--bomi-muted)]">
          IMPL-011 storage with human-entered interpretation. No provider is contacted in this
          tranche. Assumptions, uncertainty, and interpretation stay separate from cited records.
        </p>
      </header>
      {!ws.canRead ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm" role="status">
          No <code className="text-xs">ai.read</code> grant is visible at your scopes.
        </p>
      ) : (
        <>
          <DataTable
            title="Model labels"
            result={ws.models}
            columns={[
              { key: "provider_label", label: "Provider label" },
              { key: "version_label", label: "Version" },
            ]}
          />
          <DataTable
            title="Analyses"
            result={ws.analyses}
            columns={[
              { key: "analysis_kind", label: "Kind" },
              { key: "created_at", label: "Recorded" },
            ]}
            testId="ai-analyses-table"
          />
        </>
      )}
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
    </main>
  );
}