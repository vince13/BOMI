"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { IntelligenceTabId } from "../../lib/intelligence-tabs";
import type { ApiResult } from "../../lib/api.server";
import type { JsonRecord } from "../../lib/records";
import type { EffectivePermission, NodeChoice } from "../../lib/organisation.server";
import { formatDateTimeWithDisplay } from "../../lib/format";
import {
  analysisKindLabel,
  citedSourceLabel,
  modelLabelMap,
  proposalKindLabel,
  resolveModelLabel,
  scopeLabel,
  truncateText,
} from "../../lib/intelligence";
import { useBusinessTimeDisplay } from "../TimeZoneProvider";
import { useToast } from "../ToastProvider";
import { Callout } from "../Callout";
import { WorkspacePageIntro } from "../WorkspacePageIntro";
import { ModelLabelForm } from "./ModelLabelForm";
import { PromptVersionForm } from "./PromptVersionForm";
import { AnalysisForm } from "./AnalysisForm";
import { ProviderInfrastructureWorkspace } from "./ProviderInfrastructure";
import { IntelligenceTabNav } from "./IntelligenceTabNav";
import { IntelligenceStartPanel } from "./IntelligenceStartPanel";

type OpenForm = "model" | "prompt" | "analysis" | null;

interface IntelligenceWorkspaceProps {
  nodes: readonly NodeChoice[];
  permissions: readonly EffectivePermission[];
  modelNodes: readonly NodeChoice[];
  analysisNodes: readonly NodeChoice[];
  providerNodes: readonly NodeChoice[];
  taskNodes: readonly NodeChoice[];
  reviewNodes: readonly NodeChoice[];
  testProviderNodes: readonly NodeChoice[];
  budgetNodes: readonly NodeChoice[];
  scheduleNodes: readonly NodeChoice[];
  submitWorkflowNodes: readonly NodeChoice[];
  canRead: boolean;
  registerModel: boolean;
  recordAnalysis: boolean;
  permissionsAvailable: boolean;
  modelsResult: ApiResult<JsonRecord[]>;
  promptsResult: ApiResult<JsonRecord[]>;
  analysesResult: ApiResult<JsonRecord[]>;
  sourcesResult: ApiResult<JsonRecord[]>;
  proposalsResult: ApiResult<JsonRecord[]>;
  providerConnectionsResult: ApiResult<JsonRecord[]>;
  executableModelsResult: ApiResult<JsonRecord[]>;
  taskCatalogueResult: ApiResult<JsonRecord[]>;
  taskRunsResult: ApiResult<JsonRecord[]>;
  usageResult: ApiResult<JsonRecord[]>;
  providerTestsResult: ApiResult<JsonRecord[]>;
  defaultModelsResult: ApiResult<JsonRecord[]>;
  usageBudgetsResult: ApiResult<JsonRecord[]>;
  schedulesResult: ApiResult<JsonRecord[]>;
  initialTaskKey?: string;
  initialScopeType?: string;
  initialScopeId?: string;
  initialTab?: IntelligenceTabId;
}

function rowsOf(result: ApiResult<JsonRecord[]>): JsonRecord[] {
  return result.ok ? result.data : [];
}

function ListUnavailable({ result }: { result: Extract<ApiResult<unknown>, { ok: false }> }) {
  if (result.status === 403 || result.code === "permission_denied") {
    return (
      <p
        className="mt-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-3.5 py-3 text-sm leading-relaxed text-[var(--bomi-text-muted)]"
        data-testid="intelligence-list-unavailable"
      >
        You cannot view these records at your current levels. Ask an administrator to check your
        view access.
      </p>
    );
  }
  return (
    <div className="mt-3" role="alert" data-testid="intelligence-list-error">
      <Callout tone="warn" title={`Unavailable: ${result.message}`}>
        Code {result.code}. This is not an empty list — we do not guess permissions or show zero.
      </Callout>
    </div>
  );
}

interface SimpleRow {
  id: string;
  [column: string]: string;
}

function SimpleTable({
  columns,
  rows,
  testId,
  searchLabel,
  searchPlaceholder,
  empty,
}: {
  columns: readonly { key: string; label: string }[];
  rows: readonly SimpleRow[];
  testId: string;
  searchLabel: string;
  searchPlaceholder: string;
  empty: string;
}) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) =>
      columns.some((column) => (row[column.key] ?? "").toLowerCase().includes(needle)),
    );
  }, [rows, columns, query]);

  if (rows.length === 0) {
    return (
      <div
        className="mt-4 rounded-[var(--bomi-radius-md)] border border-dashed border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-4 py-6 text-center"
        data-testid={`${testId}-empty`}
      >
        <p className="text-sm leading-relaxed text-[var(--bomi-text-muted)]">{empty}</p>
      </div>
    );
  }

  return (
    <div className="mt-4" data-testid={testId}>
      {rows.length > 2 ? (
        <label className="block text-sm">
          <span className="sr-only">{searchLabel}</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={searchPlaceholder}
            className="bomi-input bomi-focus-ring max-w-md"
          />
        </label>
      ) : null}
      {filtered.length === 0 ? (
        <p className="mt-3 rounded-[var(--bomi-radius-md)] border border-dashed border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-4 py-5 text-center text-sm text-[var(--bomi-text-muted)]">
          No rows match your search.
        </p>
      ) : (
        <>
          <div className="mt-3 hidden overflow-x-auto lg:block">
            <table className="w-full border-collapse text-left text-sm">
              <caption className="sr-only">{searchLabel}</caption>
              <thead>
                <tr className="bg-[color-mix(in_srgb,var(--bomi-paper)_50%,var(--bomi-surface-raised))]">
                  {columns.map((column) => (
                    <th
                      key={column.key}
                      scope="col"
                      className="border-b border-[var(--bomi-border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]"
                    >
                      {column.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-[var(--bomi-border)] last:border-0 even:bg-[color-mix(in_srgb,var(--bomi-paper)_35%,transparent)]"
                  >
                    {columns.map((column) => (
                      <td
                        key={column.key}
                        className="px-3 py-2.5 align-top text-[var(--bomi-text)]"
                      >
                        {row[column.key] || "–"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="mt-3 space-y-2 lg:hidden">
            {filtered.map((row) => (
              <li
                key={row.id}
                className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3"
              >
                <dl className="space-y-1.5">
                  {columns.map((column) => (
                    <div
                      key={column.key}
                      className="grid grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)] gap-2 text-sm"
                    >
                      <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                        {column.label}
                      </dt>
                      <dd className="min-w-0 break-words text-[var(--bomi-text)]">
                        {row[column.key] || "–"}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function CardShell({
  id,
  title,
  description,
  count,
  action,
  children,
}: {
  id: string;
  title: string;
  description: string;
  count?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      data-testid={`intelligence-card-${id}`}
      className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-5 shadow-[var(--bomi-shadow-sm)] sm:p-6"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <h2
            id={`${id}-title`}
            className="text-lg font-semibold tracking-tight text-[var(--bomi-ink)]"
          >
            {title}
          </h2>
          {count ? (
            <span className="text-xs font-medium text-[var(--bomi-text-muted)]">{count}</span>
          ) : null}
        </div>
        {action ? <div className="flex shrink-0 items-center">{action}</div> : null}
      </div>
      <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--bomi-text-muted)]">
        {description}
      </p>
      {children}
    </section>
  );
}

function ActionButton({
  open,
  label,
  closeLabel = "Close form",
  controls,
  testId,
  onClick,
}: {
  open: boolean;
  label: string;
  closeLabel?: string;
  controls: string;
  testId: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="bomi-btn-secondary bomi-focus-ring text-sm font-semibold"
      aria-expanded={open}
      aria-controls={controls}
      data-testid={testId}
      onClick={onClick}
    >
      {open ? closeLabel : label}
    </button>
  );
}

function ReadOnlyBadge({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex rounded-full border border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
      {children}
    </span>
  );
}

export function IntelligenceWorkspace({
  nodes,
  permissions,
  modelNodes,
  analysisNodes,
  providerNodes,
  taskNodes,
  reviewNodes,
  testProviderNodes,
  budgetNodes,
  scheduleNodes,
  submitWorkflowNodes,
  canRead,
  registerModel,
  recordAnalysis,
  permissionsAvailable,
  modelsResult,
  promptsResult,
  analysesResult,
  sourcesResult,
  proposalsResult,
  providerConnectionsResult,
  executableModelsResult,
  taskCatalogueResult,
  taskRunsResult,
  usageResult,
  providerTestsResult,
  defaultModelsResult,
  usageBudgetsResult,
  schedulesResult,
  initialTaskKey,
  initialScopeType,
  initialScopeId,
  initialTab = "start",
}: IntelligenceWorkspaceProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const timeDisplay = useBusinessTimeDisplay();
  const [openForm, setOpenForm] = useState<OpenForm>(null);
  const [confirmation, setConfirmation] = useState("");
  const [activeTab, setActiveTab] = useState<IntelligenceTabId>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.hash === "#analysis-tasks") {
      setActiveTab("ai-tasks");
    }
  }, []);

  function selectTab(tab: IntelligenceTabId) {
    setActiveTab(tab);
    const params = new URLSearchParams(searchParams.toString());
    if (tab === "start") params.delete("tab");
    else params.set("tab", tab);
    const qs = params.toString();
    router.replace(qs ? `/intelligence?${qs}` : "/intelligence", { scroll: false });
  }

  const canRunAiTasks = taskNodes.length > 0;
  const canManageAdmin = providerNodes.length > 0 || budgetNodes.length > 0 || scheduleNodes.length > 0;

  const models = rowsOf(modelsResult);
  const prompts = rowsOf(promptsResult);
  const analyses = rowsOf(analysesResult);
  const sources = rowsOf(sourcesResult);
  const proposals = rowsOf(proposalsResult);

  const modelLabels = useMemo(() => modelLabelMap(models), [models]);
  const promptTexts = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of prompts) {
      const id = String(row.id ?? "");
      if (!id) continue;
      map.set(id, String(row.prompt_text ?? "").trim());
    }
    return map;
  }, [prompts]);
  const sourcesByAnalysis = useMemo(() => {
    const map = new Map<string, JsonRecord[]>();
    for (const row of sources) {
      const analysisId = String(row.analysis_id ?? "");
      if (!analysisId) continue;
      const list = map.get(analysisId) ?? [];
      list.push(row);
      map.set(analysisId, list);
    }
    return map;
  }, [sources]);

  const modelRows: SimpleRow[] = useMemo(
    () =>
      models.map((row, index) => ({
        id: String(row.id ?? `model-${index}`),
        model: resolveModelLabel(modelLabels, row.id),
        scope: scopeLabel(nodes, row.scope_type, row.scope_id),
        registered: formatDateTimeWithDisplay(row.created_at, timeDisplay),
      })),
    [models, modelLabels, nodes, timeDisplay],
  );

  const promptRows: SimpleRow[] = useMemo(
    () =>
      prompts.map((row, index) => ({
        id: String(row.id ?? `prompt-${index}`),
        prompt: truncateText(row.prompt_text, 120) || "Untitled prompt",
        model: resolveModelLabel(modelLabels, row.model_version_id),
        scope: scopeLabel(nodes, row.scope_type, row.scope_id),
        saved: formatDateTimeWithDisplay(row.created_at, timeDisplay),
      })),
    [prompts, modelLabels, nodes, timeDisplay],
  );

  const proposalRows: SimpleRow[] = useMemo(
    () =>
      proposals.map((row, index) => ({
        id: String(row.id ?? `proposal-${index}`),
        proposal: proposalKindLabel(row.proposal_kind),
        summary: truncateText(row.proposal_text, 160) || "–",
        scope: scopeLabel(nodes, row.scope_type, row.scope_id),
        model: row.model_version_id
          ? resolveModelLabel(modelLabels, row.model_version_id)
          : "Not recorded",
        created: formatDateTimeWithDisplay(row.created_at, timeDisplay),
      })),
    [proposals, modelLabels, nodes, timeDisplay],
  );

  function toggleForm(form: Exclude<OpenForm, null>) {
    setOpenForm((current) => (current === form ? null : form));
  }

  function closeForm() {
    setOpenForm(null);
  }

  function handleSuccess(message: string) {
    setOpenForm(null);
    setConfirmation(message);
    toast.success(message);
    router.refresh();
  }

  return (
    <main data-testid="ai-workspace">
      <WorkspacePageIntro
        eyebrow="Management intelligence"
        title="Intelligence"
        description="Human notes and governed AI analysis in one place. Use the tabs below to switch between everyday work and administrator setup—nothing here changes journals, stock, tasks or evidence without separate approval in Workflow or operations."
      />

      <IntelligenceTabNav active={activeTab} onSelect={selectTab} />

      {!permissionsAvailable ? (
        <div className="mb-5">
          <Callout tone="warn" title="Permissions could not be checked">
            Forms are hidden until BOMI can check what you are allowed to do. Refresh the page; if
            the problem continues, sign in again.
          </Callout>
        </div>
      ) : null}

      {!canRead ? (
        <div className="mb-5">
          <Callout tone="warn" title="View access required">
            You need permission to view intelligence records (ai.read) at your levels to see
            existing model labels, prompts, analyses and cited sources. You can still use a form if
            you hold its action permission.
          </Callout>
        </div>
      ) : null}

      {confirmation ? (
        <div
          role="status"
          data-testid="intelligence-success"
          className="mb-5 flex items-start justify-between gap-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-good)]/50 bg-[color-mix(in_srgb,var(--bomi-good)_10%,var(--bomi-surface-raised))] px-4 py-3 text-sm leading-relaxed text-[var(--bomi-ink)]"
        >
          <p>{confirmation}</p>
          <button
            type="button"
            onClick={() => setConfirmation("")}
            className="bomi-focus-ring shrink-0 rounded px-1.5 text-xs font-semibold text-[var(--bomi-text-muted)] underline-offset-2 hover:underline"
            aria-label="Dismiss confirmation"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {activeTab === "start" ? (
        <IntelligenceStartPanel
          canRecordAnalysis={recordAnalysis}
          canRunAiTasks={canRunAiTasks}
          canManageProviders={canManageAdmin}
          onGoTo={selectTab}
        />
      ) : null}

      {activeTab === "recorded" ? (
        <div
          id="intelligence-panel-recorded"
          role="tabpanel"
          aria-labelledby="intelligence-tab-recorded"
          data-testid="intelligence-panel-recorded"
          className="mt-5 flex flex-col gap-5"
        >
        <CardShell
          id="analyses"
          title="Recorded analyses"
          description="Plain-language explanations, anomalies, risks, forecasts and recommendations written by people. Each analysis cites an existing record and never changes it."
          count={
            analysesResult.ok
              ? `${analyses.length} ${analyses.length === 1 ? "analysis" : "analyses"}`
              : undefined
          }
          action={
            recordAnalysis ? (
              <ActionButton
                open={openForm === "analysis"}
                label="Record analysis"
                controls="analysis-form-panel"
                testId="open-record-analysis"
                onClick={() => toggleForm("analysis")}
              />
            ) : (
              <ReadOnlyBadge>View only</ReadOnlyBadge>
            )
          }
        >
          {openForm === "analysis" && recordAnalysis ? (
            <div
              id="analysis-form-panel"
              role="region"
              aria-label="Record analysis form"
              className="mt-4 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4 sm:p-5"
            >
              <AnalysisForm
                allowedNodes={analysisNodes}
                modelsResult={modelsResult}
                promptsResult={promptsResult}
                canRead={canRead}
                canManageModelLabels={registerModel}
                onCancel={closeForm}
                onSuccess={handleSuccess}
                onOpenModelForm={() => setOpenForm("model")}
                onOpenPromptForm={() => setOpenForm("prompt")}
              />
            </div>
          ) : null}

          {!recordAnalysis ? (
            <p className="mt-2 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
              You do not have permission to record analyses at any organisational level you can
              access. Ask an administrator if you need to add one.
            </p>
          ) : null}

          {!analysesResult.ok ? (
            <ListUnavailable result={analysesResult} />
          ) : analyses.length === 0 ? (
            <div
              className="mt-4 rounded-[var(--bomi-radius-md)] border border-dashed border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-4 py-6 text-center"
              data-testid="analyses-empty"
            >
              <p className="text-sm leading-relaxed text-[var(--bomi-text-muted)]">
                No analyses have been recorded at the levels you can view yet.
                {recordAnalysis
                  ? " Use Record analysis above to add the first one."
                  : " A colleague with recording permission can add one."}
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-3" data-testid="analyses-list">
              {analyses.map((row, index) => {
                const id = String(row.id ?? `analysis-${index}`);
                const analysisSources = sourcesByAnalysis.get(id) ?? [];
                const promptText = promptTexts.get(String(row.prompt_version_id ?? "")) ?? "";
                return (
                  <li
                    key={id}
                    data-testid="analysis-item"
                    className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--bomi-ink)]">
                          {analysisKindLabel(row.analysis_kind)}
                          <span className="font-normal text-[var(--bomi-text-muted)]">
                            {" "}
                            · {scopeLabel(nodes, row.scope_type, row.scope_id)}
                          </span>
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">
                          Recorded {formatDateTimeWithDisplay(row.created_at, timeDisplay)}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {sourcesResult.ok ? (
                          analysisSources.length > 0 ? (
                            analysisSources.map((source) => (
                              <span
                                key={String(
                                  source.id ?? `${source.source_module}-${source.source_kind}`,
                                )}
                                className="inline-flex rounded-full border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] px-2.5 py-0.5 text-xs font-medium text-[var(--bomi-ink)]"
                              >
                                Cites {citedSourceLabel(source.source_module, source.source_kind)}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-[var(--bomi-text-muted)]">
                              Cited source not visible
                            </span>
                          )
                        ) : (
                          <span className="text-xs text-[var(--bomi-text-muted)]">
                            Cited sources unavailable
                          </span>
                        )}
                      </div>
                    </div>

                    <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                      <div>
                        <dt className="font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                          Model label
                        </dt>
                        <dd className="mt-0.5 text-sm text-[var(--bomi-ink)]">
                          {resolveModelLabel(modelLabels, row.model_version_id)}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                          Prompt version
                        </dt>
                        <dd className="mt-0.5 text-sm text-[var(--bomi-ink)]">
                          {promptText ? truncateText(promptText, 96) : "Prompt not visible"}
                        </dd>
                      </div>
                    </dl>

                    <p className="mt-3 text-sm leading-relaxed text-[var(--bomi-text)]">
                      {truncateText(row.interpretation, 180) || "No interpretation text."}
                    </p>

                    <details className="mt-2 text-sm">
                      <summary className="bomi-focus-ring cursor-pointer text-sm font-medium text-[var(--bomi-copper)]">
                        Read assumptions, uncertainty and full interpretation
                      </summary>
                      <dl className="mt-3 space-y-2 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-3">
                        <div>
                          <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                            Assumptions
                          </dt>
                          <dd className="mt-0.5 whitespace-pre-wrap leading-relaxed text-[var(--bomi-text)]">
                            {String(row.assumptions ?? "") || "–"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                            Uncertainty
                          </dt>
                          <dd className="mt-0.5 whitespace-pre-wrap leading-relaxed text-[var(--bomi-text)]">
                            {String(row.uncertainty ?? "") || "–"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                            Interpretation
                          </dt>
                          <dd className="mt-0.5 whitespace-pre-wrap leading-relaxed text-[var(--bomi-text)]">
                            {String(row.interpretation ?? "") || "–"}
                          </dd>
                        </div>
                      </dl>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </CardShell>
        </div>
      ) : null}

      {activeTab === "reference" ? (
        <div
          id="intelligence-panel-reference"
          role="tabpanel"
          aria-labelledby="intelligence-tab-reference"
          data-testid="intelligence-panel-reference"
          className="mt-5 flex flex-col gap-5"
        >
        <CardShell
          id="model-labels"
          title="Model labels"
          description="Provider and version labels that identify which model framed an analysis. Labels are stored for reference only; BOMI does not call any external provider or save provider credentials in this release."
          count={
            modelsResult.ok
              ? `${models.length} ${models.length === 1 ? "label" : "labels"}`
              : undefined
          }
          action={
            registerModel ? (
              <ActionButton
                open={openForm === "model"}
                label="Register model label"
                controls="model-form-panel"
                testId="open-register-model"
                onClick={() => toggleForm("model")}
              />
            ) : (
              <ReadOnlyBadge>View only</ReadOnlyBadge>
            )
          }
        >
          {openForm === "model" && registerModel ? (
            <div
              id="model-form-panel"
              role="region"
              aria-label="Register model label form"
              className="mt-4 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4 sm:p-5"
            >
              <ModelLabelForm
                allowedNodes={modelNodes}
                onCancel={closeForm}
                onSuccess={handleSuccess}
              />
            </div>
          ) : null}

          {!registerModel ? (
            <p className="mt-2 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
              You do not have permission to register model labels at any organisational level you
              can access. Ask an administrator if you need to add one.
            </p>
          ) : null}

          {!modelsResult.ok ? (
            <ListUnavailable result={modelsResult} />
          ) : (
            <SimpleTable
              columns={[
                { key: "model", label: "Model label" },
                { key: "scope", label: "Where it applies" },
                { key: "registered", label: "Registered" },
              ]}
              rows={modelRows}
              testId="models-list"
              searchLabel="Model labels"
              searchPlaceholder="Search model labels…"
              empty={
                registerModel
                  ? "No model labels are registered at the levels you can view yet. Use Register model label above to add the first one."
                  : "No model labels are registered at the levels you can view yet."
              }
            />
          )}
        </CardShell>

        <CardShell
          id="prompt-versions"
          title="Prompt versions"
          description="Saved instructions that belong to a model label at the same organisational level. Prompts are kept for reference and are not run or sent to an external provider in this release."
          count={
            promptsResult.ok
              ? `${prompts.length} ${prompts.length === 1 ? "prompt" : "prompts"}`
              : undefined
          }
          action={
            registerModel ? (
              <ActionButton
                open={openForm === "prompt"}
                label="Register prompt version"
                controls="prompt-form-panel"
                testId="open-register-prompt"
                onClick={() => toggleForm("prompt")}
              />
            ) : (
              <ReadOnlyBadge>View only</ReadOnlyBadge>
            )
          }
        >
          {openForm === "prompt" && registerModel ? (
            <div
              id="prompt-form-panel"
              role="region"
              aria-label="Register prompt version form"
              className="mt-4 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4 sm:p-5"
            >
              <PromptVersionForm
                allowedNodes={modelNodes}
                modelsResult={modelsResult}
                canRead={canRead}
                onCancel={closeForm}
                onSuccess={handleSuccess}
                onRegisterModel={() => setOpenForm("model")}
              />
            </div>
          ) : null}

          {!registerModel ? (
            <p className="mt-2 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
              You do not have permission to register prompt versions at any organisational level you
              can access. Ask an administrator if you need to add one.
            </p>
          ) : null}

          {!promptsResult.ok ? (
            <ListUnavailable result={promptsResult} />
          ) : (
            <SimpleTable
              columns={[
                { key: "prompt", label: "Prompt" },
                { key: "model", label: "Model label" },
                { key: "scope", label: "Where it applies" },
                { key: "saved", label: "Saved" },
              ]}
              rows={promptRows}
              testId="prompts-list"
              searchLabel="Prompt versions"
              searchPlaceholder="Search prompt versions…"
              empty={
                registerModel
                  ? "No prompt versions are saved at the levels you can view yet. Use Register prompt version above, after a model label exists at the same level."
                  : "No prompt versions are saved at the levels you can view yet."
              }
            />
          )}
        </CardShell>

        <CardShell
          id="configuration-proposals"
          title="Configuration proposals"
          description="Suggestions for organisation structure, workflow or controls that a person must review before anything changes. This page shows proposals for reference only; it cannot create or approve them."
          count={
            proposalsResult.ok
              ? `${proposals.length} ${proposals.length === 1 ? "proposal" : "proposals"}`
              : undefined
          }
          action={<ReadOnlyBadge>Read-only</ReadOnlyBadge>}
        >
          {!proposalsResult.ok ? (
            <ListUnavailable result={proposalsResult} />
          ) : (
            <SimpleTable
              columns={[
                { key: "proposal", label: "Proposal type" },
                { key: "summary", label: "Summary" },
                { key: "scope", label: "Where it applies" },
                { key: "model", label: "Model label" },
                { key: "created", label: "Created" },
              ]}
              rows={proposalRows}
              testId="proposals-list"
              searchLabel="Configuration proposals"
              searchPlaceholder="Search configuration proposals…"
              empty="No configuration proposals are visible to you yet. Proposals appear here only when generated by an approved workflow; none can be created from this page."
            />
          )}
        </CardShell>
        </div>
      ) : null}

      {activeTab === "ai-tasks" ? (
        <div
          id="intelligence-panel-ai-tasks"
          role="tabpanel"
          aria-labelledby="intelligence-tab-ai-tasks"
          data-testid="intelligence-panel-ai-tasks"
          className="mt-5"
        >
      <ProviderInfrastructureWorkspace
        section="tasks"
        nodes={nodes}
        permissions={permissions}
        providerNodes={providerNodes}
        taskNodes={taskNodes}
        reviewNodes={reviewNodes}
        testProviderNodes={testProviderNodes}
        budgetNodes={budgetNodes}
        scheduleNodes={scheduleNodes}
        submitWorkflowNodes={submitWorkflowNodes}
        providerConnectionsResult={providerConnectionsResult}
        executableModelsResult={executableModelsResult}
        taskCatalogueResult={taskCatalogueResult}
        taskRunsResult={taskRunsResult}
        usageResult={usageResult}
        providerTestsResult={providerTestsResult}
        defaultModelsResult={defaultModelsResult}
        usageBudgetsResult={usageBudgetsResult}
        schedulesResult={schedulesResult}
        initialTaskKey={initialTaskKey}
        initialScopeType={initialScopeType}
        initialScopeId={initialScopeId}
        onSuccess={handleSuccess}
      />
        </div>
      ) : null}

      {activeTab === "admin" ? (
        <div
          id="intelligence-panel-admin"
          role="tabpanel"
          aria-labelledby="intelligence-tab-admin"
          data-testid="intelligence-panel-admin"
          className="mt-5"
        >
      <ProviderInfrastructureWorkspace
        section="admin"
        nodes={nodes}
        permissions={permissions}
        providerNodes={providerNodes}
        taskNodes={taskNodes}
        reviewNodes={reviewNodes}
        testProviderNodes={testProviderNodes}
        budgetNodes={budgetNodes}
        scheduleNodes={scheduleNodes}
        submitWorkflowNodes={submitWorkflowNodes}
        providerConnectionsResult={providerConnectionsResult}
        executableModelsResult={executableModelsResult}
        taskCatalogueResult={taskCatalogueResult}
        taskRunsResult={taskRunsResult}
        usageResult={usageResult}
        providerTestsResult={providerTestsResult}
        defaultModelsResult={defaultModelsResult}
        usageBudgetsResult={usageBudgetsResult}
        schedulesResult={schedulesResult}
        onSuccess={handleSuccess}
      />
        </div>
      ) : null}
    </main>
  );
}
