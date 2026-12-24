"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ApiResult } from "../../lib/api.server";
import type { JsonRecord } from "../../lib/records";
import type { NodeChoice } from "../../lib/organisation.server";
import {
  ANALYSIS_KIND_OPTIONS,
  analysisKindOption,
  buildModelOptions,
  buildPromptOptions,
  defaultScope,
  friendlyRequestError,
  postBomiJson,
  resolveModelLabel,
  modelLabelMap,
  scopeLabel,
  validateAnalysisForm,
  type FormErrors,
} from "../../lib/intelligence";
import {
  describedBy,
  FieldError,
  FieldHelp,
  FieldLabel,
  FormActions,
  FormAlert,
  FormInfo,
  FormSection,
} from "./FormSupport";
import { IntelligenceScopeFieldset } from "./IntelligenceScopeFieldset";
import { SearchableChoice } from "./SearchableChoice";
import { AnalysisSourcePicker } from "./AnalysisSourcePicker";

const TEST_ID = "form-record-analysis";

export function AnalysisForm({
  allowedNodes,
  modelsResult,
  promptsResult,
  canRead,
  canManageModelLabels,
  onCancel,
  onSuccess,
  onOpenModelForm,
  onOpenPromptForm,
}: {
  allowedNodes: readonly NodeChoice[];
  modelsResult: ApiResult<JsonRecord[]>;
  promptsResult: ApiResult<JsonRecord[]>;
  canRead: boolean;
  canManageModelLabels: boolean;
  onCancel: () => void;
  onSuccess: (message: string) => void;
  onOpenModelForm?: () => void;
  onOpenPromptForm?: () => void;
}) {
  const initial = defaultScope(allowedNodes);
  const [scopeType, setScopeType] = useState(initial.scopeType);
  const [scopeId, setScopeId] = useState(initial.scopeId);
  const [analysisKind, setAnalysisKind] = useState("explanation");
  const [modelVersionId, setModelVersionId] = useState("");
  const [promptVersionId, setPromptVersionId] = useState("");
  const [sourceModule, setSourceModule] = useState("");
  const [sourceKind, setSourceKind] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [assumptions, setAssumptions] = useState("");
  const [uncertainty, setUncertainty] = useState("");
  const [interpretation, setInterpretation] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);

  const models = modelsResult.ok ? modelsResult.data : [];
  const prompts = promptsResult.ok ? promptsResult.data : [];
  const modelOptions = useMemo(
    () => buildModelOptions(models, scopeType, scopeId),
    [models, scopeType, scopeId],
  );
  const promptOptions = useMemo(
    () => buildPromptOptions(prompts, scopeType, scopeId, modelVersionId),
    [prompts, scopeType, scopeId, modelVersionId],
  );
  const selectedModelLabel = useMemo(() => {
    const labels = modelLabelMap(models);
    return resolveModelLabel(labels, modelVersionId);
  }, [models, modelVersionId]);

  useEffect(() => {
    if (modelOptions.length === 0) {
      if (modelVersionId) setModelVersionId("");
      return;
    }
    if (modelOptions.some((option) => option.id === modelVersionId)) return;
    setModelVersionId(modelOptions.length === 1 ? (modelOptions[0]?.id ?? "") : "");
  }, [modelOptions, modelVersionId]);

  useEffect(() => {
    if (promptOptions.length === 0) {
      if (promptVersionId) setPromptVersionId("");
      return;
    }
    if (promptOptions.some((option) => option.id === promptVersionId)) return;
    setPromptVersionId(promptOptions.length === 1 ? (promptOptions[0]?.id ?? "") : "");
  }, [promptOptions, promptVersionId]);

  const handleSourceChange = useCallback(
    (next: { sourceModule: string; sourceKind: string; sourceId: string }) => {
      setSourceModule(next.sourceModule);
      setSourceKind(next.sourceKind);
      setSourceId(next.sourceId);
      if (next.sourceModule && next.sourceKind && next.sourceId) {
        setErrors((current) => ({ ...current, sourceModule: "", sourceKind: "", sourceId: "" }));
      } else if (next.sourceModule && next.sourceKind) {
        setErrors((current) => ({ ...current, sourceModule: "", sourceKind: "" }));
      }
    },
    [],
  );

  function clearError(field: string) {
    setErrors((current) => ({ ...current, [field]: "" }));
  }

  function focusFirstError(fieldErrors: FormErrors) {
    const targets: Record<string, string> = {
      scope: "analysis-scope-level",
      analysisKind: "analysis-kind",
      modelVersionId: "analysis-model-version",
      promptVersionId: "analysis-prompt-version",
      sourceModule: "analysis-source-area",
      sourceKind: "analysis-source-type",
      sourceId: "analysis-source-search",
      assumptions: "analysis-assumptions",
      uncertainty: "analysis-uncertainty",
      interpretation: "analysis-interpretation",
    };
    const order = [
      "scope",
      "analysisKind",
      "modelVersionId",
      "promptVersionId",
      "sourceModule",
      "sourceKind",
      "sourceId",
      "assumptions",
      "uncertainty",
      "interpretation",
    ];
    const first = order.find((key) => fieldErrors[key]);
    if (!first) return;
    const targetId = targets[first];
    window.setTimeout(() => document.getElementById(targetId ?? "")?.focus(), 0);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || submitting.current) return;
    setServerError("");
    const fieldErrors = validateAnalysisForm({
      scopeType,
      scopeId,
      analysisKind,
      modelVersionId,
      promptVersionId,
      sourceModule,
      sourceKind,
      sourceId,
      assumptions,
      uncertainty,
      interpretation,
    });
    if (!fieldErrors.modelVersionId && !modelOptions.some((o) => o.id === modelVersionId)) {
      fieldErrors.modelVersionId =
        "Choose a model label registered at this level before recording the analysis.";
    }
    if (!fieldErrors.promptVersionId && !promptOptions.some((o) => o.id === promptVersionId)) {
      fieldErrors.promptVersionId =
        "Choose a prompt version saved for that model label at this level.";
    }
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) {
      focusFirstError(fieldErrors);
      return;
    }
    submitting.current = true;
    setLoading(true);
    const result = await postBomiJson("/api/bomi/ai/analyses", {
      analysisKind,
      modelVersionId,
      promptVersionId,
      assumptions: assumptions.trim(),
      uncertainty: uncertainty.trim(),
      interpretation: interpretation.trim(),
      sourceModule,
      sourceKind,
      sourceId,
      scopeType,
      scopeId,
    });
    if (!result.ok) {
      submitting.current = false;
      setServerError(friendlyRequestError(result.status, result.body));
      setLoading(false);
      return;
    }
    onSuccess(
      `Analysis recorded at ${scopeLabel(
        allowedNodes,
        scopeType,
        scopeId,
      )} using ${selectedModelLabel}. The cited source record was not changed.`,
    );
    setLoading(false);
  }

  const selectedKind = analysisKindOption(analysisKind);
  const modelUnavailableMessage = !modelsResult.ok
    ? "Model labels could not be loaded right now. Refresh the page and try again."
    : !canRead
      ? "No model labels are visible to you at this level. You need view access to intelligence records (ai.read) at the same level as the model label."
      : "No model label is registered at this level yet. Record an analysis only after a model label exists at the same level.";
  const promptUnavailableMessage = !modelOptions.some((option) => option.id === modelVersionId)
    ? "Choose a model label first; its saved prompt versions will appear here."
    : !promptsResult.ok
      ? "Prompt versions could not be loaded right now. Refresh the page and try again."
      : !canRead
        ? "No prompt versions are visible to you at this level. You need view access to intelligence records (ai.read) at the same level as the prompt."
        : "No prompt version is saved for that model label at this level yet. Save a prompt version for the model label first.";

  return (
    <form
      onSubmit={submit}
      noValidate
      className="space-y-4"
      data-testid={TEST_ID}
      aria-label="Record analysis"
    >
      <div>
        <h3 className="text-base font-semibold text-[var(--bomi-ink)]">Record analysis</h3>
        <p className="mt-1 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
          Record a human interpretation that relies on an existing business record. This does not
          post journals, move stock, approve work or change the source record, and BOMI does not
          call an external model.
        </p>
        <p className="mt-1 text-xs text-[var(--bomi-text-muted)]">
          Fields marked <span className="font-semibold text-red-700">*</span> are required.
        </p>
      </div>

      <IntelligenceScopeFieldset
        idPrefix="analysis"
        nodes={allowedNodes}
        scopeType={scopeType}
        scopeId={scopeId}
        onChange={(next) => {
          setScopeType(next.scopeType);
          setScopeId(next.scopeId);
          setModelVersionId("");
          setPromptVersionId("");
          setSourceModule("");
          setSourceKind("");
          setSourceId("");
          setErrors((current) => ({
            ...current,
            scope: "",
            modelVersionId: "",
            promptVersionId: "",
            sourceModule: "",
            sourceKind: "",
            sourceId: "",
          }));
        }}
        error={errors.scope}
      />

      <FormSection
        title="What are you recording?"
        description="Choose the kind of interpretation that best matches your written finding. The kind helps reviewers understand the intent; it does not approve anything."
      >
        <div>
          <FieldLabel htmlFor="analysis-kind">Kind of analysis</FieldLabel>
          <FieldHelp id="analysis-kind-help">
            Pick one. Example: choose Explanation to clarify a variance, Anomaly to flag something
            unusual, Risk to describe an exposure, Forecast to project an outcome, or Recommendation
            to suggest a next step for review.
          </FieldHelp>
          <select
            id="analysis-kind"
            value={analysisKind}
            onChange={(event) => {
              setAnalysisKind(event.target.value);
              clearError("analysisKind");
            }}
            aria-required="true"
            aria-invalid={errors.analysisKind ? true : undefined}
            aria-describedby={describedBy(
              "analysis-kind-help",
              errors.analysisKind && "analysis-kind-error",
            )}
            className={`bomi-input bomi-focus-ring mt-1 ${
              errors.analysisKind ? "border-red-600" : ""
            }`}
          >
            {ANALYSIS_KIND_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {selectedKind ? (
            <div className="mt-2 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-3 py-2 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
              <p>
                <span className="font-semibold text-[var(--bomi-ink)]">{selectedKind.label}:</span>{" "}
                {selectedKind.description}
              </p>
              <p className="mt-1">
                <span className="font-semibold text-[var(--bomi-ink)]">Example:</span>{" "}
                {selectedKind.example}
              </p>
            </div>
          ) : null}
          <FieldError id="analysis-kind-error" message={errors.analysisKind} />
        </div>
      </FormSection>

      <FormSection
        title="Which model label and prompt version framed this analysis?"
        description="Choose labels already saved at the same organisational level. These are references only; entering an analysis does not contact a model provider."
      >
        {modelOptions.length > 0 ? (
          <SearchableChoice
            id="analysis-model-version"
            label="Model label"
            value={modelVersionId}
            options={modelOptions}
            onChange={(value) => {
              setModelVersionId(value);
              setPromptVersionId("");
              clearError("modelVersionId");
              clearError("promptVersionId");
            }}
            help="Search by provider or version, for example OpenAI or gpt-4.1-mini. Only model labels registered at the selected level are listed."
            error={errors.modelVersionId}
            placeholder="Search model labels by provider or version…"
            emptyMessage="No model labels at this level match your search."
            testId="analysis-model-picker"
          />
        ) : (
          <div className="space-y-3">
            <FormInfo>{modelUnavailableMessage}</FormInfo>
            {canManageModelLabels && onOpenModelForm ? (
              <button
                type="button"
                onClick={onOpenModelForm}
                className="bomi-btn-secondary bomi-focus-ring text-sm font-semibold"
              >
                Register model label
              </button>
            ) : null}
            <FieldError id="analysis-model-version-error" message={errors.modelVersionId} />
          </div>
        )}

        {promptOptions.length > 0 ? (
          <SearchableChoice
            id="analysis-prompt-version"
            label="Prompt version"
            value={promptVersionId}
            options={promptOptions}
            onChange={(value) => {
              setPromptVersionId(value);
              clearError("promptVersionId");
            }}
            help="The saved instruction used for this model label at the selected level. Search by words from the prompt; the preview shows the first part of the saved instruction."
            error={errors.promptVersionId}
            placeholder="Search saved prompt versions…"
            emptyMessage="No saved prompt versions for that model label match your search."
            testId="analysis-prompt-picker"
          />
        ) : (
          <div className="space-y-3">
            <FormInfo>{promptUnavailableMessage}</FormInfo>
            {modelOptions.some((option) => option.id === modelVersionId) &&
            canManageModelLabels &&
            onOpenPromptForm ? (
              <button
                type="button"
                onClick={onOpenPromptForm}
                className="bomi-btn-secondary bomi-focus-ring text-sm font-semibold"
              >
                Register prompt version
              </button>
            ) : null}
            <FieldError id="analysis-prompt-version-error" message={errors.promptVersionId} />
          </div>
        )}
      </FormSection>

      <FormSection
        title="Which business record does this analysis rely on?"
        description="Cite one existing record at the same level. Only record types you are allowed to read at this level are shown, and the record must already exist in BOMI."
      >
        <AnalysisSourcePicker
          scopeType={scopeType}
          scopeId={scopeId}
          value={{ sourceModule, sourceKind, sourceId }}
          onChange={handleSourceChange}
          errors={{
            ...(errors.sourceModule ? { sourceModule: errors.sourceModule } : {}),
            ...(errors.sourceKind ? { sourceKind: errors.sourceKind } : {}),
            ...(errors.sourceId ? { sourceId: errors.sourceId } : {}),
          }}
        />
      </FormSection>

      <FormSection
        title="Your interpretation"
        description="Write in plain language for a reviewer who may not have seen the source record. Separate what you assumed, what remains uncertain, and what you conclude."
      >
        <div>
          <FieldLabel htmlFor="analysis-assumptions">Assumptions</FieldLabel>
          <FieldHelp id="analysis-assumptions-help">
            What did you take as true when forming this view? Example: “Supplier prices are recorded
            in Nigerian naira and the budget covers the same period.”
          </FieldHelp>
          <textarea
            id="analysis-assumptions"
            value={assumptions}
            onChange={(event) => {
              setAssumptions(event.target.value);
              clearError("assumptions");
            }}
            placeholder="List what you assumed to be true…"
            rows={3}
            maxLength={10_000}
            aria-required="true"
            aria-invalid={errors.assumptions ? true : undefined}
            aria-describedby={describedBy(
              "analysis-assumptions-help",
              errors.assumptions && "analysis-assumptions-error",
            )}
            className={`bomi-input bomi-focus-ring mt-1 min-h-24 w-full ${
              errors.assumptions ? "border-red-600" : ""
            }`}
          />
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <FieldError id="analysis-assumptions-error" message={errors.assumptions} />
            <p className="ml-auto text-xs text-[var(--bomi-text-muted)]">
              {assumptions.length.toLocaleString("en-GB")} / 10,000 characters
            </p>
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="analysis-uncertainty">Uncertainty</FieldLabel>
          <FieldHelp id="analysis-uncertainty-help">
            What could make this view incomplete or wrong? Example: “Two invoices are not yet
            matched to goods receipts, so the total could change.”
          </FieldHelp>
          <textarea
            id="analysis-uncertainty"
            value={uncertainty}
            onChange={(event) => {
              setUncertainty(event.target.value);
              clearError("uncertainty");
            }}
            placeholder="Describe what is uncertain or unverified…"
            rows={3}
            maxLength={10_000}
            aria-required="true"
            aria-invalid={errors.uncertainty ? true : undefined}
            aria-describedby={describedBy(
              "analysis-uncertainty-help",
              errors.uncertainty && "analysis-uncertainty-error",
            )}
            className={`bomi-input bomi-focus-ring mt-1 min-h-24 w-full ${
              errors.uncertainty ? "border-red-600" : ""
            }`}
          />
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <FieldError id="analysis-uncertainty-error" message={errors.uncertainty} />
            <p className="ml-auto text-xs text-[var(--bomi-text-muted)]">
              {uncertainty.length.toLocaleString("en-GB")} / 10,000 characters
            </p>
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="analysis-interpretation">Interpretation</FieldLabel>
          <FieldHelp id="analysis-interpretation-help">
            Your plain-language finding and why it matters. Example: “Payments were higher than the
            budget because two suppliers were paid early; confirm whether those invoices were due
            this month.”
          </FieldHelp>
          <textarea
            id="analysis-interpretation"
            value={interpretation}
            onChange={(event) => {
              setInterpretation(event.target.value);
              clearError("interpretation");
            }}
            placeholder="Write what you conclude and why…"
            rows={5}
            maxLength={20_000}
            aria-required="true"
            aria-invalid={errors.interpretation ? true : undefined}
            aria-describedby={describedBy(
              "analysis-interpretation-help",
              errors.interpretation && "analysis-interpretation-error",
            )}
            className={`bomi-input bomi-focus-ring mt-1 min-h-32 w-full ${
              errors.interpretation ? "border-red-600" : ""
            }`}
          />
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <FieldError id="analysis-interpretation-error" message={errors.interpretation} />
            <p className="ml-auto text-xs text-[var(--bomi-text-muted)]">
              {interpretation.length.toLocaleString("en-GB")} / 20,000 characters
            </p>
          </div>
        </div>
      </FormSection>

      <FormAlert message={serverError} testId="form-record-analysis-error" />
      <FormActions
        onCancel={onCancel}
        submitLabel="Record analysis"
        pendingLabel="Recording…"
        loading={loading}
        testId={TEST_ID}
      />
    </form>
  );
}
