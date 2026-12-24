"use client";

import { useRef, useState } from "react";
import type { NodeChoice } from "../../lib/organisation.server";
import {
  defaultScope,
  friendlyRequestError,
  postBomiJson,
  scopeLabel,
  validateModelForm,
  type FormErrors,
} from "../../lib/intelligence";
import {
  describedBy,
  FieldError,
  FieldHelp,
  FieldLabel,
  FormActions,
  FormAlert,
  FormSection,
} from "./FormSupport";
import { IntelligenceScopeFieldset } from "./IntelligenceScopeFieldset";

const TEST_ID = "form-register-model";

export function ModelLabelForm({
  allowedNodes,
  onCancel,
  onSuccess,
}: {
  allowedNodes: readonly NodeChoice[];
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const initial = defaultScope(allowedNodes);
  const [scopeType, setScopeType] = useState(initial.scopeType);
  const [scopeId, setScopeId] = useState(initial.scopeId);
  const [providerLabel, setProviderLabel] = useState("");
  const [versionLabel, setVersionLabel] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);

  function focusFirstError(fieldErrors: FormErrors) {
    const order = ["scope", "providerLabel", "versionLabel"];
    const first = order.find((key) => fieldErrors[key]);
    if (!first) return;
    const targetId =
      first === "scope"
        ? "model-scope-level"
        : first === "providerLabel"
          ? "model-provider-label"
          : "model-version-label";
    window.setTimeout(() => document.getElementById(targetId)?.focus(), 0);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || submitting.current) return;
    setServerError("");
    const fieldErrors = validateModelForm({
      scopeType,
      scopeId,
      providerLabel,
      versionLabel,
    });
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) {
      focusFirstError(fieldErrors);
      return;
    }
    submitting.current = true;
    setLoading(true);
    const provider = providerLabel.trim();
    const version = versionLabel.trim();
    const result = await postBomiJson("/api/bomi/ai/model-versions", {
      providerLabel: provider,
      versionLabel: version,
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
      `Model label “${provider} — ${version}” registered at ${scopeLabel(
        allowedNodes,
        scopeType,
        scopeId,
      )}.`,
    );
    setLoading(false);
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="space-y-4"
      data-testid={TEST_ID}
      aria-label="Register model label"
    >
      <div>
        <h3 className="text-base font-semibold text-[var(--bomi-ink)]">Register model label</h3>
        <p className="mt-1 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
          Add a provider and version label so your team can identify which model framed an analysis.
          This stores labels only — BOMI does not contact a provider or save credentials in this
          release.
        </p>
        <p className="mt-1 text-xs text-[var(--bomi-text-muted)]">
          Fields marked <span className="font-semibold text-red-700">*</span> are required.
        </p>
      </div>

      <IntelligenceScopeFieldset
        idPrefix="model"
        nodes={allowedNodes}
        scopeType={scopeType}
        scopeId={scopeId}
        onChange={(next) => {
          setScopeType(next.scopeType);
          setScopeId(next.scopeId);
          setErrors((current) => ({ ...current, scope: "" }));
        }}
        error={errors.scope}
      />

      <FormSection
        title="Model details"
        description="Use plain labels that will make sense to a reviewer who was not involved in recording the analysis."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="model-provider-label">Provider label</FieldLabel>
            <FieldHelp id="model-provider-label-help">
              Who supplies or defines the model. Use a plain name — for example, OpenAI, Anthropic,
              or Internal template. Do not enter an API key or secret.
            </FieldHelp>
            <input
              id="model-provider-label"
              type="text"
              value={providerLabel}
              onChange={(event) => {
                setProviderLabel(event.target.value);
                setErrors((current) => ({ ...current, providerLabel: "" }));
              }}
              placeholder="e.g. OpenAI or Internal template"
              maxLength={200}
              autoComplete="off"
              aria-required="true"
              aria-invalid={errors.providerLabel ? true : undefined}
              aria-describedby={describedBy(
                "model-provider-label-help",
                errors.providerLabel && "model-provider-label-error",
              )}
              className={`bomi-input bomi-focus-ring mt-1 ${errors.providerLabel ? "border-red-600" : ""}`}
            />
            <FieldError id="model-provider-label-error" message={errors.providerLabel} />
          </div>
          <div>
            <FieldLabel htmlFor="model-version-label">Version label</FieldLabel>
            <FieldHelp id="model-version-label-help">
              The version or configuration your team refers to — for example, gpt-4.1-mini or
              internal-v2. Keep it distinct so analyses point to the right label.
            </FieldHelp>
            <input
              id="model-version-label"
              type="text"
              value={versionLabel}
              onChange={(event) => {
                setVersionLabel(event.target.value);
                setErrors((current) => ({ ...current, versionLabel: "" }));
              }}
              placeholder="e.g. gpt-4.1-mini or internal-v2"
              maxLength={200}
              autoComplete="off"
              aria-required="true"
              aria-invalid={errors.versionLabel ? true : undefined}
              aria-describedby={describedBy(
                "model-version-label-help",
                errors.versionLabel && "model-version-label-error",
              )}
              className={`bomi-input bomi-focus-ring mt-1 ${errors.versionLabel ? "border-red-600" : ""}`}
            />
            <FieldError id="model-version-label-error" message={errors.versionLabel} />
          </div>
        </div>
      </FormSection>

      <FormAlert message={serverError} testId="form-register-model-error" />
      <FormActions
        onCancel={onCancel}
        submitLabel="Register model label"
        pendingLabel="Registering…"
        loading={loading}
        testId={TEST_ID}
      />
    </form>
  );
}
