"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ApiResult } from "../../lib/api.server";
import type { JsonRecord } from "../../lib/records";
import type { NodeChoice } from "../../lib/organisation.server";
import {
  buildModelOptions,
  defaultScope,
  friendlyRequestError,
  postBomiJson,
  scopeLabel,
  validatePromptForm,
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

const TEST_ID = "form-register-prompt";

export function PromptVersionForm({
  allowedNodes,
  modelsResult,
  canRead,
  onCancel,
  onSuccess,
  onRegisterModel,
}: {
  allowedNodes: readonly NodeChoice[];
  modelsResult: ApiResult<JsonRecord[]>;
  canRead: boolean;
  onCancel: () => void;
  onSuccess: (message: string) => void;
  onRegisterModel?: () => void;
}) {
  const initial = defaultScope(allowedNodes);
  const [scopeType, setScopeType] = useState(initial.scopeType);
  const [scopeId, setScopeId] = useState(initial.scopeId);
  const [modelVersionId, setModelVersionId] = useState("");
  const [promptText, setPromptText] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);

  const models = modelsResult.ok ? modelsResult.data : [];
  const modelOptions = useMemo(
    () => buildModelOptions(models, scopeType, scopeId),
    [models, scopeType, scopeId],
  );

  useEffect(() => {
    if (modelOptions.length === 0) {
      if (modelVersionId) setModelVersionId("");
      return;
    }
    if (modelOptions.some((option) => option.id === modelVersionId)) return;
    setModelVersionId(modelOptions.length === 1 ? modelOptions[0].id : "");
  }, [modelOptions, modelVersionId]);

  const selectedModel = modelOptions.find((option) => option.id === modelVersionId) ?? null;

  function focusFirstError(fieldErrors: FormErrors) {
    const order = ["scope", "modelVersionId", "promptText"];
    const first = order.find((key) => fieldErrors[key]);
    if (!first) return;
    const targetId =
      first === "scope"
        ? "prompt-scope-level"
        : first === "modelVersionId"
          ? "prompt-model-version"
          : "prompt-text";
    window.setTimeout(() => document.getElementById(targetId)?.focus(), 0);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || submitting.current) return;
    setServerError("");
    const fieldErrors = validatePromptForm({
      scopeType,
      scopeId,
      modelVersionId,
      promptText,
    });
    if (!fieldErrors.modelVersionId && !modelOptions.some((o) => o.id === modelVersionId)) {
      fieldErrors.modelVersionId =
        "Choose a model label registered at this level before saving the prompt.";
    }
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) {
      focusFirstError(fieldErrors);
      return;
    }
    submitting.current = true;
    setLoading(true);
    const result = await postBomiJson("/api/bomi/ai/prompt-versions", {
      modelVersionId,
      promptText: promptText.trim(),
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
      `Prompt version saved for “${selectedModel?.label ?? "the selected model label"}” at ${scopeLabel(
        allowedNodes,
        scopeType,
        scopeId,
      )}.`,
    );
    setLoading(false);
  }

  const emptyModelMessage = !modelsResult.ok
    ? "Model labels are unavailable right now. Refresh and try again."
    : !canRead
      ? "No model labels are visible at this level. You need ai.read access at the same level to choose a model label; a prompt must reference a visible model label."
      : "No model label is registered at this level yet. Register a model label at the same level first.";

  return (
    <form
      onSubmit={submit}
      noValidate
      className="space-y-4"
      data-testid={TEST_ID}
      aria-label="Register prompt version"
    >
      <div>
        <h3 className="text-base font-semibold text-[var(--bomi-ink)]">Register prompt version</h3>
        <p className="mt-1 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
          Save the prepared instruction that belongs with a model label. Prompts are stored for
          reference and are not executed or sent to an external provider in this release.
        </p>
        <p className="mt-1 text-xs text-[var(--bomi-text-muted)]">
          Fields marked <span className="font-semibold text-red-700">*</span> are required.
        </p>
      </div>

      <IntelligenceScopeFieldset
        idPrefix="prompt"
        nodes={allowedNodes}
        scopeType={scopeType}
        scopeId={scopeId}
        onChange={(next) => {
          setScopeType(next.scopeType);
          setScopeId(next.scopeId);
          setModelVersionId("");
          setErrors((current) => ({ ...current, scope: "", modelVersionId: "" }));
        }}
        error={errors.scope}
      />

      <FormSection
        title="Prompt details"
        description="Choose the model label at the same level, then write the instruction. A prompt can only be used in analyses recorded at its own level."
      >
        {modelOptions.length > 0 ? (
          <SearchableChoice
            id="prompt-model-version"
            label="Model label"
            value={modelVersionId}
            options={modelOptions}
            onChange={(value) => {
              setModelVersionId(value);
              setErrors((current) => ({ ...current, modelVersionId: "" }));
            }}
            help="The model label this prompt is written for. Only model labels registered at the selected level are listed; search by provider or version."
            error={errors.modelVersionId}
            placeholder="Search model labels by provider or version…"
            emptyMessage="No model labels match your search."
            testId="prompt-model-picker"
          />
        ) : (
          <div className="space-y-3">
            <FormInfo>{emptyModelMessage}</FormInfo>
            {onRegisterModel ? (
              <button
                type="button"
                onClick={onRegisterModel}
                className="bomi-btn-secondary bomi-focus-ring text-sm font-semibold"
              >
                Register model label
              </button>
            ) : null}
            <FieldError id="prompt-model-version-error" message={errors.modelVersionId} />
          </div>
        )}

        <div>
          <FieldLabel htmlFor="prompt-text">Prompt text</FieldLabel>
          <FieldHelp id="prompt-text-help">
            Write the full instruction you want associated with this model label. Plain language is
            fine. Example: “Explain the variance between the cited budget and actual payments,
            stating your assumptions and what remains uncertain.”
          </FieldHelp>
          <textarea
            id="prompt-text"
            value={promptText}
            onChange={(event) => {
              setPromptText(event.target.value);
              setErrors((current) => ({ ...current, promptText: "" }));
            }}
            placeholder="Write the instruction exactly as it should be stored…"
            rows={7}
            maxLength={20_000}
            aria-required="true"
            aria-invalid={errors.promptText ? true : undefined}
            aria-describedby={describedBy(
              "prompt-text-help",
              errors.promptText && "prompt-text-error",
            )}
            className={`bomi-input bomi-focus-ring mt-1 min-h-36 w-full ${
              errors.promptText ? "border-red-600" : ""
            }`}
          />
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <FieldError id="prompt-text-error" message={errors.promptText} />
            <p className="ml-auto text-xs text-[var(--bomi-text-muted)]">
              {promptText.length.toLocaleString("en-GB")} / 20,000 characters
            </p>
          </div>
        </div>
      </FormSection>

      <FormAlert message={serverError} testId="form-register-prompt-error" />
      <FormActions
        onCancel={onCancel}
        submitLabel="Save prompt version"
        pendingLabel="Saving…"
        loading={loading}
        testId={TEST_ID}
      />
    </form>
  );
}
