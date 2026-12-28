"use client";

import { useEffect, useMemo, useState } from "react";
import type { ApiResult } from "../../lib/api.server";
import type { JsonRecord } from "../../lib/records";
import type { EffectivePermission, NodeChoice } from "../../lib/organisation.server";
import { deleteBomiJson, postBomiJson, scopeLabel, type FormErrors } from "../../lib/intelligence";
import { formatDateTimeWithDisplay } from "../../lib/format";
import { useBusinessTimeDisplay } from "../TimeZoneProvider";
import {
  activeModelOptions,
  allowlistedModelsWithoutExecutable,
  governanceExecutableModelOptions,
  formatTokenCount,
  formatUsd,
  friendlyInfrastructureError,
  optionLabelForModel,
  providerKeyLabel,
  taskCatalogueOptionsForScope,
  taskKeyLabel,
} from "../../lib/ai-infrastructure";
import {
  AI_TASK_MODULE_PERMISSION_CODES,
  BUDGET_ENFORCEMENT_OPTIONS,
  SCHEDULE_CADENCE_OPTIONS,
  budgetEnforcementLabel,
  budgetPercentUsed,
  budgetStatusLabel,
  cadenceLabel,
  providerTestErrorLabel,
  scheduleParametersText,
  scheduleStatusLabel,
  holdsPermission,
  governanceInfrastructureUnavailableMessage,
} from "../../lib/ai-governance";
import { Callout } from "../Callout";
import { ConfirmDialog } from "./ConfirmDialog";
import { IntelligenceScopeFieldset } from "./IntelligenceScopeFieldset";
import {
  describedBy,
  FieldError,
  FieldHelp,
  FieldLabel,
  FormActions,
  FormAlert,
  FormSection,
} from "./FormSupport";

function rowsOf(result: ApiResult<JsonRecord[]>): JsonRecord[] {
  return result.ok ? result.data : [];
}

function hasNodeScope(nodes: readonly NodeChoice[], scopeType: unknown, scopeId: unknown): boolean {
  return nodes.some(
    (node) => node.scopeType === String(scopeType ?? "") && node.id === String(scopeId ?? ""),
  );
}

export function mergeNodeChoices(...lists: readonly (readonly NodeChoice[])[]): NodeChoice[] {
  const seen = new Set<string>();
  const merged: NodeChoice[] = [];
  for (const list of lists) {
    for (const node of list) {
      const key = `${node.scopeType}:${node.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(node);
    }
  }
  return merged;
}

function firstScope(nodes: readonly NodeChoice[]) {
  const first = nodes[0];
  return { scopeType: first?.scopeType ?? "", scopeId: first?.id ?? "" };
}

function governanceError(status: number, body: unknown): string {
  const record =
    typeof body === "object" && body !== null
      ? (body as { code?: unknown; message?: unknown })
      : {};
  const code = typeof record.code === "string" ? record.code : "";
  const message = typeof record.message === "string" ? record.message.trim() : "";
  if (
    status === 409 ||
    status === 503 ||
    code === "ai_usage_budget_reached" ||
    code === "ai_budget_exists" ||
    code === "ai_finding_already_submitted" ||
    code === "ai_schedule_slot_already_queued"
  ) {
    if (message) return message;
  }
  return friendlyInfrastructureError(status, body);
}

function Unavailable({
  result,
  label,
}: {
  result: Extract<ApiResult<unknown>, { ok: false }>;
  label: string;
}) {
  if (result.status === 403 || result.code === "permission_denied") {
    return (
      <p
        className="mt-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-3.5 py-3 text-sm leading-relaxed text-[var(--bomi-text-muted)]"
        data-testid={`${label}-unavailable`}
      >
        You cannot view these records at your current levels. Ask an administrator to check your
        access.
      </p>
    );
  }
  const detail = governanceInfrastructureUnavailableMessage(result.code);
  return (
    <div className="mt-3" role="alert" data-testid={`${label}-error`}>
      <Callout tone="warn" title={`Unavailable: ${result.message}`}>
        Code {result.code}. This is not an empty list — we do not show zero when the server could
        not answer.
        {detail ? ` ${detail}` : ""}
      </Callout>
    </div>
  );
}

function GovernanceCard({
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

function ToggleButton({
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

function StatusPill({
  children,
  tone = "muted",
}: {
  children: React.ReactNode;
  tone?: "muted" | "good" | "warn" | "bad";
}) {
  const toneClass =
    tone === "good"
      ? "border-[var(--bomi-good)]/50 bg-[color-mix(in_srgb,var(--bomi-good)_10%,var(--bomi-surface))] text-[var(--bomi-ink)]"
      : tone === "warn"
        ? "border-amber-400/60 bg-amber-50 text-amber-950"
        : tone === "bad"
          ? "border-red-300 bg-red-50 text-red-900"
          : "border-[var(--bomi-border)] bg-[var(--bomi-surface)] text-[var(--bomi-text-muted)]";
  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${toneClass}`}
    >
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Provider connection checks                                                  */
/* -------------------------------------------------------------------------- */

function ProviderCheckForm({
  allowedNodes,
  connections,
  models,
  onCancel,
  onSuccess,
}: {
  allowedNodes: readonly NodeChoice[];
  connections: readonly JsonRecord[];
  models: readonly JsonRecord[];
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const initial = firstScope(allowedNodes);
  const [scopeType, setScopeType] = useState<string>(initial.scopeType);
  const [scopeId, setScopeId] = useState(initial.scopeId);
  const [modelId, setModelId] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);
  const modelOptions = useMemo(
    () => governanceExecutableModelOptions(models, scopeType, scopeId),
    [models, scopeType, scopeId],
  );
  const allowlistGaps = useMemo(
    () => allowlistedModelsWithoutExecutable(connections, models, scopeType, scopeId),
    [connections, models, scopeType, scopeId],
  );
  const selectedModel = models.find((row) => String(row.id ?? "") === modelId);
  const canSubmit = Boolean(scopeType && scopeId && modelId);

  useEffect(() => {
    if (modelOptions.some((option) => option.id === modelId)) return;
    setModelId(modelOptions.length === 1 ? (modelOptions[0]?.id ?? "") : "");
  }, [modelOptions, modelId]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setServerError("");
    const fieldErrors: FormErrors = {};
    if (!scopeType || !scopeId) fieldErrors.scope = "Choose where this connection belongs.";
    if (!modelId) fieldErrors.modelId = "Choose an active executable model to check.";
    const connectionId = selectedModel ? String(selectedModel.connectionId ?? "") : "";
    if (modelId && !connectionId)
      fieldErrors.modelId = "The selected model has no visible active connection.";
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) return;
    setLoading(true);
    const result = await postBomiJson(`/api/bomi/ai/provider-connections/${connectionId}/test`, {
      modelId,
    });
    setLoading(false);
    if (!result.ok) {
      setServerError(governanceError(result.status, result.body));
      return;
    }
    const data =
      typeof result.data === "object" && result.data !== null
        ? (result.data as { status?: unknown; latencyMs?: unknown; errorCode?: unknown })
        : {};
    if (data.status === "succeeded") {
      onSuccess(
        `Provider check succeeded in ${Number(data.latencyMs ?? 0)} ms. Only a synthetic message was sent; no business data left BOMI.`,
      );
    } else {
      onSuccess(
        `Provider check failed: ${providerTestErrorLabel(data.errorCode)} The outcome was recorded; no business data left BOMI.`,
      );
    }
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mt-4 space-y-4 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4 sm:p-5"
      data-testid="form-provider-check"
      aria-label="Check a provider connection"
    >
      <div>
        <h3 className="text-base font-semibold text-[var(--bomi-ink)]">Check a connection</h3>
        <p className="mt-1 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
          Sends one short synthetic connectivity message through the selected active connection and
          model. It does not include business records, and the provider&apos;s reply is not stored
          or displayed.
        </p>
      </div>
      <IntelligenceScopeFieldset
        idPrefix="provider-check"
        nodes={allowedNodes}
        scopeType={scopeType as never}
        scopeId={scopeId}
        onChange={(next) => {
          setScopeType(next.scopeType);
          setScopeId(next.scopeId);
          setModelId("");
          setErrors((current) => ({ ...current, scope: "", modelId: "" }));
        }}
        error={errors.scope}
      />
      <div>
        <FieldLabel htmlFor="provider-check-model">Model to check</FieldLabel>
        <FieldHelp id="provider-check-model-help">
          Choose an active executable model registered at the same level. Its connection receives
          the synthetic check.
        </FieldHelp>
        <select
          id="provider-check-model"
          value={modelId}
          onChange={(event) => {
            setModelId(event.target.value);
            setErrors((current) => ({ ...current, modelId: "" }));
          }}
          aria-invalid={errors.modelId ? true : undefined}
          aria-describedby={describedBy(
            "provider-check-model-help",
            errors.modelId && "provider-check-model-error",
          )}
          className={`bomi-input bomi-focus-ring mt-1 ${errors.modelId ? "border-red-600" : ""}`}
        >
          <option value="">Choose model…</option>
          {modelOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        {modelOptions.length === 0 ? (
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
            No active executable model is registered at this level. Provider connections only
            allowlist provider model ids; register each id under{" "}
            <strong className="font-semibold text-[var(--bomi-ink)]">Executable models</strong> before
            you can run a check.
            {allowlistGaps.length > 0 ? (
              <>
                {" "}
                Still allowlisted but not registered:{" "}
                <span className="font-mono">{allowlistGaps.join(", ")}</span>.
              </>
            ) : null}
          </p>
        ) : null}
        <FieldError id="provider-check-model-error" message={errors.modelId} />
      </div>
      <FormAlert message={serverError} testId="form-provider-check-error" />
      <FormActions
        onCancel={onCancel}
        submitLabel="Run synthetic check"
        pendingLabel="Checking…"
        loading={loading}
        submitDisabled={!canSubmit}
        testId="form-provider-check"
      />
    </form>
  );
}

export function ProviderChecksCard({
  allowedNodes,
  connectionsResult,
  result,
  modelsResult,
  onSuccess,
}: {
  allowedNodes: readonly NodeChoice[];
  connectionsResult: ApiResult<JsonRecord[]>;
  result: ApiResult<JsonRecord[]>;
  modelsResult: ApiResult<JsonRecord[]>;
  onSuccess: (message: string) => void;
}) {
  const timeDisplay = useBusinessTimeDisplay();
  const [open, setOpen] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState("");
  const [deletingId, setDeletingId] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const checks = rowsOf(result);
  const connections = rowsOf(connectionsResult);
  const models = rowsOf(modelsResult);
  const canCheck = allowedNodes.length > 0;

  async function confirmRemoveCheck() {
    const testId = pendingDeleteId;
    if (!testId || deletingId) return;
    setDeletingId(testId);
    setDeleteError("");
    const response = await deleteBomiJson(`/api/bomi/ai/provider-connection-tests/${testId}`);
    setDeletingId("");
    if (!response.ok) {
      setDeleteError(governanceError(response.status, response.body));
      return;
    }
    setPendingDeleteId("");
    setDeleteError("");
    onSuccess("Provider connection check removed from the list.");
  }

  return (
    <>
      <ConfirmDialog
        open={Boolean(pendingDeleteId)}
        title="Remove this check?"
        description="This only removes the record from your list. It does not change the provider connection, credential, or executable models."
        confirmLabel="Remove from list"
        danger
        loading={Boolean(deletingId)}
        errorMessage={pendingDeleteId ? deleteError : ""}
        onCancel={() => {
          if (!deletingId) {
            setPendingDeleteId("");
            setDeleteError("");
          }
        }}
        onConfirm={() => void confirmRemoveCheck()}
        testId="confirm-remove-provider-check"
      />
      <GovernanceCard
      id="provider-checks"
      title="Provider connection checks"
      description="Recent synthetic connectivity checks. A check verifies that a business-owned connection and model can answer a tiny non-business request. It never stores provider output, never exposes credentials and never runs a business analysis."
      count={result.ok ? `${checks.length} ${checks.length === 1 ? "check" : "checks"}` : undefined}
      action={
        canCheck ? (
          <ToggleButton
            open={open}
            label="Check connection"
            controls="provider-check-form"
            testId="open-provider-check"
            onClick={() => setOpen((value) => !value)}
          />
        ) : (
          <ReadOnlyBadge>View only</ReadOnlyBadge>
        )
      }
    >
      {open && canCheck ? (
        <div id="provider-check-form">
          <ProviderCheckForm
            allowedNodes={allowedNodes}
            connections={connections}
            models={models}
            onCancel={() => setOpen(false)}
            onSuccess={(message) => {
              setOpen(false);
              onSuccess(message);
            }}
          />
        </div>
      ) : null}
      {!result.ok ? (
        <Unavailable result={result} label="provider-checks" />
      ) : checks.length === 0 ? (
        <div
          className="mt-4 rounded-[var(--bomi-radius-md)] border border-dashed border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-4 py-6 text-center"
          data-testid="provider-checks-empty"
        >
          <p className="text-sm leading-relaxed text-[var(--bomi-text-muted)]">
            No provider connection checks have been recorded at the levels you can view yet.
            {canCheck ? " Use Check connection above to run the first synthetic test." : ""}
          </p>
        </div>
      ) : (
        <>
          <FormAlert message={deleteError} testId="provider-checks-delete-error" />
          <ul className="mt-4 space-y-2.5" data-testid="provider-checks-list">
          {checks.map((row, index) => {
            const status = String(row.status ?? "failed");
            const testId = String(row.id ?? `check-${index}`);
            const canRemove = hasNodeScope(allowedNodes, row.scopeType, row.scopeId);
            return (
              <li
                key={testId}
                data-testid="provider-check-item"
                className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--bomi-ink)]">
                      {String(row.modelDisplayName ?? row.modelKey ?? "Executable model")}
                      {row.connectionName ? (
                        <span className="font-normal text-[var(--bomi-text-muted)]">
                          {" "}
                          · {String(row.connectionName)}
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">
                      {row.providerKey ? `${providerKeyLabel(row.providerKey)} · ` : ""}
                      {scopeLabel(allowedNodes, row.scopeType, row.scopeId)} ·{" "}
                      {formatDateTimeWithDisplay(row.createdAt, timeDisplay)}
                    </p>
                  </div>
                  <StatusPill tone={status === "succeeded" ? "good" : "bad"}>
                    {status === "succeeded" ? "Succeeded" : "Failed"}
                  </StatusPill>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
                  {status === "succeeded"
                    ? `Answer received in ${Number(row.latencyMs ?? 0)} ms. Only a synthetic message was sent.`
                    : `Failed in ${Number(row.latencyMs ?? 0)} ms: ${providerTestErrorLabel(
                        row.errorCode,
                      )}`}
                </p>
                {canRemove ? (
                  <div className="mt-2">
                    <button
                      type="button"
                      className="bomi-btn-secondary bomi-focus-ring text-xs font-semibold"
                      disabled={deletingId === testId}
                      onClick={() => {
                        setDeleteError("");
                        setPendingDeleteId(testId);
                      }}
                      data-testid="delete-provider-check"
                    >
                      {deletingId === testId ? "Removing…" : "Remove from list"}
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
          </ul>
        </>
      )}
    </GovernanceCard>
    </>
  );
}

function DefaultModelForm({
  allowedNodes,
  connections,
  models,
  onCancel,
  onSuccess,
}: {
  allowedNodes: readonly NodeChoice[];
  connections: readonly JsonRecord[];
  models: readonly JsonRecord[];
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const initial = firstScope(allowedNodes);
  const [scopeType, setScopeType] = useState<string>(initial.scopeType);
  const [scopeId, setScopeId] = useState(initial.scopeId);
  const [modelId, setModelId] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);
  const modelOptions = useMemo(
    () => governanceExecutableModelOptions(models, scopeType, scopeId),
    [models, scopeType, scopeId],
  );
  const allowlistGaps = useMemo(
    () => allowlistedModelsWithoutExecutable(connections, models, scopeType, scopeId),
    [connections, models, scopeType, scopeId],
  );
  const selectedModel = models.find((row) => String(row.id ?? "") === modelId);
  const canSubmit = Boolean(scopeType && scopeId && modelId);

  useEffect(() => {
    if (modelOptions.some((option) => option.id === modelId)) return;
    setModelId(modelOptions.length === 1 ? (modelOptions[0]?.id ?? "") : "");
  }, [modelOptions, modelId]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setServerError("");
    const fieldErrors: FormErrors = {};
    if (!scopeType || !scopeId) fieldErrors.scope = "Choose where this default applies.";
    if (!modelId) fieldErrors.modelId = "Choose an active executable model.";
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) return;
    setLoading(true);
    const result = await postBomiJson("/api/bomi/ai/default-models", { modelId });
    setLoading(false);
    if (!result.ok) {
      setServerError(governanceError(result.status, result.body));
      return;
    }
    onSuccess(
      `Default model set for ${scopeLabel(allowedNodes, scopeType, scopeId)} to ${
        selectedModel ? optionLabelForModel(selectedModel) : "the selected model"
      }. It is a convenience suggestion only; runs still need a person to queue them.`,
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mt-4 space-y-4 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4 sm:p-5"
      data-testid="form-default-model"
      aria-label="Choose default model"
    >
      <div>
        <h3 className="text-base font-semibold text-[var(--bomi-ink)]">Choose a default model</h3>
        <p className="mt-1 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
          Preselects an active executable model for future analysis forms at this level. It does not
          start any analysis or change past runs.
        </p>
      </div>
      <IntelligenceScopeFieldset
        idPrefix="default-model"
        nodes={allowedNodes}
        scopeType={scopeType as never}
        scopeId={scopeId}
        onChange={(next) => {
          setScopeType(next.scopeType);
          setScopeId(next.scopeId);
          setModelId("");
          setErrors((current) => ({ ...current, scope: "", modelId: "" }));
        }}
        error={errors.scope}
      />
      <div>
        <FieldLabel htmlFor="default-model-id">Default model</FieldLabel>
        <FieldHelp id="default-model-id-help">
          Only active models on active connections at this exact level can be chosen.
        </FieldHelp>
        <select
          id="default-model-id"
          value={modelId}
          onChange={(event) => {
            setModelId(event.target.value);
            setErrors((current) => ({ ...current, modelId: "" }));
          }}
          aria-invalid={errors.modelId ? true : undefined}
          aria-describedby={describedBy(
            "default-model-id-help",
            errors.modelId && "default-model-id-error",
          )}
          className={`bomi-input bomi-focus-ring mt-1 ${errors.modelId ? "border-red-600" : ""}`}
        >
          <option value="">Choose model…</option>
          {modelOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        {modelOptions.length === 0 ? (
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
            Register an active executable model at this level first.
            {allowlistGaps.length > 0 ? (
              <>
                {" "}
                Allowlisted provider ids without a registration:{" "}
                <span className="font-mono">{allowlistGaps.join(", ")}</span>.
              </>
            ) : null}
          </p>
        ) : null}
        <FieldError id="default-model-id-error" message={errors.modelId} />
      </div>
      <FormAlert message={serverError} testId="form-default-model-error" />
      <FormActions
        onCancel={onCancel}
        submitLabel="Save default model"
        pendingLabel="Saving…"
        loading={loading}
        submitDisabled={!canSubmit}
        testId="form-default-model"
      />
    </form>
  );
}

export function DefaultModelsCard({
  allowedNodes,
  connectionsResult,
  result,
  modelsResult,
  onSuccess,
}: {
  allowedNodes: readonly NodeChoice[];
  connectionsResult: ApiResult<JsonRecord[]>;
  result: ApiResult<JsonRecord[]>;
  modelsResult: ApiResult<JsonRecord[]>;
  onSuccess: (message: string) => void;
}) {
  const timeDisplay = useBusinessTimeDisplay();
  const [open, setOpen] = useState(false);
  const defaults = rowsOf(result);
  const connections = rowsOf(connectionsResult);
  const models = rowsOf(modelsResult);
  const canManage = allowedNodes.length > 0;

  return (
    <GovernanceCard
      id="default-models"
      title="Default models"
      description="The preselected model suggested in analysis forms at each organisational level. Defaults are a convenience only; a person still queues each run and permissions are still checked at that level."
      count={
        result.ok
          ? `${defaults.length} ${defaults.length === 1 ? "default" : "defaults"}`
          : undefined
      }
      action={
        canManage ? (
          <ToggleButton
            open={open}
            label="Set default model"
            controls="default-model-form"
            testId="open-default-model"
            onClick={() => setOpen((value) => !value)}
          />
        ) : (
          <ReadOnlyBadge>View only</ReadOnlyBadge>
        )
      }
    >
      {open && canManage ? (
        <div id="default-model-form">
          <DefaultModelForm
            allowedNodes={allowedNodes}
            connections={connections}
            models={models}
            onCancel={() => setOpen(false)}
            onSuccess={(message) => {
              setOpen(false);
              onSuccess(message);
            }}
          />
        </div>
      ) : null}
      {!result.ok ? (
        <Unavailable result={result} label="default-models" />
      ) : defaults.length === 0 ? (
        <div
          className="mt-4 rounded-[var(--bomi-radius-md)] border border-dashed border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-4 py-6 text-center"
          data-testid="default-models-empty"
        >
          <p className="text-sm leading-relaxed text-[var(--bomi-text-muted)]">
            No default model has been chosen at the levels you can view yet.
            {canManage ? " A person can still choose any active model when queueing a run." : ""}
          </p>
        </div>
      ) : (
        <ul className="mt-4 space-y-2.5" data-testid="default-models-list">
          {defaults.map((row, index) => (
            <li
              key={`${String(row.scopeType)}-${String(row.scopeId)}-${index}`}
              data-testid="default-model-item"
              className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3.5"
            >
              <p className="text-sm font-semibold text-[var(--bomi-ink)]">
                {String(row.modelDisplayName ?? row.modelKey ?? "Executable model")}
              </p>
              <p className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">
                {String(row.modelKey ?? "")}
                {row.connectionName ? ` · ${String(row.connectionName)}` : ""}
                {row.providerKey ? ` · ${providerKeyLabel(row.providerKey)}` : ""}
              </p>
              <p className="mt-1 text-xs text-[var(--bomi-text-muted)]">
                {scopeLabel(allowedNodes, row.scopeType, row.scopeId)} · updated{" "}
                {formatDateTimeWithDisplay(row.updatedAt, timeDisplay)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </GovernanceCard>
  );
}

/* -------------------------------------------------------------------------- */
/* Usage budgets                                                               */
/* -------------------------------------------------------------------------- */

function BudgetCreateForm({
  allowedNodes,
  onCancel,
  onSuccess,
}: {
  allowedNodes: readonly NodeChoice[];
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const initial = firstScope(allowedNodes);
  const [scopeType, setScopeType] = useState<string>(initial.scopeType);
  const [scopeId, setScopeId] = useState(initial.scopeId);
  const [name, setName] = useState("");
  const [limitText, setLimitText] = useState("25");
  const [thresholdText, setThresholdText] = useState("80");
  const [mode, setMode] = useState("monitor");
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);
  const canSubmit = useMemo(() => {
    if (!scopeType || !scopeId || !name.trim()) return false;
    const limit = Number(limitText);
    const threshold = Number(thresholdText);
    return (
      Number.isFinite(limit) &&
      limit >= 0 &&
      limit <= 1_000_000 &&
      Number.isInteger(threshold) &&
      threshold >= 1 &&
      threshold <= 100
    );
  }, [scopeType, scopeId, name, limitText, thresholdText]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setServerError("");
    const fieldErrors: FormErrors = {};
    if (!scopeType || !scopeId) fieldErrors.scope = "Choose where this budget applies.";
    if (!name.trim()) fieldErrors.name = "Enter a short name for this budget.";
    const limit = Number(limitText);
    if (!Number.isFinite(limit) || limit < 0 || limit > 1_000_000) {
      fieldErrors.limit = "Enter a monthly limit between 0 and 1,000,000 US dollars.";
    }
    const threshold = Number(thresholdText);
    if (!Number.isInteger(threshold) || threshold < 1 || threshold > 100) {
      fieldErrors.threshold = "Enter a whole-number warning threshold from 1 to 100.";
    }
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) return;
    setLoading(true);
    const result = await postBomiJson("/api/bomi/ai/usage-budgets", {
      name: name.trim(),
      scopeType,
      scopeId,
      monthlyLimitUsd: limit,
      warningThresholdPercent: threshold,
      enforcementMode: mode,
    });
    setLoading(false);
    if (!result.ok) {
      setServerError(governanceError(result.status, result.body));
      return;
    }
    onSuccess(
      `Usage budget “${name.trim()}” created for ${scopeLabel(allowedNodes, scopeType, scopeId)}. It only governs AI analysis runs at that level.`,
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mt-4 space-y-4 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4 sm:p-5"
      data-testid="form-usage-budget"
      aria-label="Create usage budget"
    >
      <div>
        <h3 className="text-base font-semibold text-[var(--bomi-ink)]">New usage budget</h3>
        <p className="mt-1 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
          Set a monthly estimated-cost limit for AI analysis runs at one level. One active budget is
          allowed per level. A budget can warn or block new runs; it never approves business
          actions.
        </p>
      </div>
      <IntelligenceScopeFieldset
        idPrefix="usage-budget"
        nodes={allowedNodes}
        scopeType={scopeType as never}
        scopeId={scopeId}
        onChange={(next) => {
          setScopeType(next.scopeType);
          setScopeId(next.scopeId);
          setErrors((current) => ({ ...current, scope: "" }));
        }}
        error={errors.scope}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <FieldLabel htmlFor="usage-budget-name">Budget name</FieldLabel>
          <FieldHelp id="usage-budget-name-help">
            A plain-language label people will recognise, such as “Monthly AI limit”.
          </FieldHelp>
          <input
            id="usage-budget-name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setErrors((current) => ({ ...current, name: "" }));
            }}
            maxLength={120}
            placeholder="e.g. Monthly AI analysis limit"
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={describedBy(
              "usage-budget-name-help",
              errors.name && "usage-budget-name-error",
            )}
            className={`bomi-input bomi-focus-ring mt-1 ${errors.name ? "border-red-600" : ""}`}
          />
          <FieldError id="usage-budget-name-error" message={errors.name} />
        </div>
        <div>
          <FieldLabel htmlFor="usage-budget-limit">Monthly limit (USD)</FieldLabel>
          <FieldHelp id="usage-budget-limit-help">
            Estimated provider cost for the current calendar month.
          </FieldHelp>
          <input
            id="usage-budget-limit"
            type="number"
            inputMode="decimal"
            min="0"
            max="1000000"
            step="0.01"
            value={limitText}
            onChange={(event) => {
              setLimitText(event.target.value);
              setErrors((current) => ({ ...current, limit: "" }));
            }}
            aria-invalid={errors.limit ? true : undefined}
            aria-describedby={describedBy(
              "usage-budget-limit-help",
              errors.limit && "usage-budget-limit-error",
            )}
            className={`bomi-input bomi-focus-ring mt-1 ${errors.limit ? "border-red-600" : ""}`}
          />
          <FieldError id="usage-budget-limit-error" message={errors.limit} />
        </div>
        <div>
          <FieldLabel htmlFor="usage-budget-threshold">Warn at (% of limit)</FieldLabel>
          <FieldHelp id="usage-budget-threshold-help">
            A warning appears once this share of the limit is used.
          </FieldHelp>
          <input
            id="usage-budget-threshold"
            type="number"
            inputMode="numeric"
            min="1"
            max="100"
            step="1"
            value={thresholdText}
            onChange={(event) => {
              setThresholdText(event.target.value);
              setErrors((current) => ({ ...current, threshold: "" }));
            }}
            aria-invalid={errors.threshold ? true : undefined}
            aria-describedby={describedBy(
              "usage-budget-threshold-help",
              errors.threshold && "usage-budget-threshold-error",
            )}
            className={`bomi-input bomi-focus-ring mt-1 ${errors.threshold ? "border-red-600" : ""}`}
          />
          <FieldError id="usage-budget-threshold-error" message={errors.threshold} />
        </div>
        <div className="sm:col-span-2">
          <FieldLabel htmlFor="usage-budget-mode">When the limit is reached</FieldLabel>
          <select
            id="usage-budget-mode"
            value={mode}
            onChange={(event) => setMode(event.target.value)}
            className="bomi-input bomi-focus-ring mt-1"
          >
            {BUDGET_ENFORCEMENT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <FieldHelp id="usage-budget-mode-help">
            {BUDGET_ENFORCEMENT_OPTIONS.find((option) => option.value === mode)?.description ?? ""}
          </FieldHelp>
        </div>
      </div>
      <FormAlert message={serverError} testId="form-usage-budget-error" />
      <FormActions
        onCancel={onCancel}
        submitLabel="Create budget"
        pendingLabel="Creating…"
        loading={loading}
        submitDisabled={!canSubmit}
        testId="form-usage-budget"
      />
    </form>
  );
}

function BudgetUpdateForm({
  budget,
  onCancel,
  onSuccess,
}: {
  budget: JsonRecord;
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const budgetId = String(budget.id ?? "");
  const [status, setStatus] = useState(String(budget.status ?? "active"));
  const [limitText, setLimitText] = useState(String(Number(budget.monthlyLimitUsd ?? 0)));
  const [thresholdText, setThresholdText] = useState(
    String(Number(budget.warningThresholdPercent ?? 80)),
  );
  const [mode, setMode] = useState(String(budget.enforcementMode ?? "monitor"));
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);
  const canSubmit = useMemo(() => {
    const limit = Number(limitText);
    const threshold = Number(thresholdText);
    return (
      Number.isFinite(limit) &&
      limit >= 0 &&
      limit <= 1_000_000 &&
      Number.isInteger(threshold) &&
      threshold >= 1 &&
      threshold <= 100
    );
  }, [limitText, thresholdText]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setServerError("");
    const fieldErrors: FormErrors = {};
    const limit = Number(limitText);
    if (!Number.isFinite(limit) || limit < 0 || limit > 1_000_000) {
      fieldErrors.limit = "Enter a monthly limit between 0 and 1,000,000 US dollars.";
    }
    const threshold = Number(thresholdText);
    if (!Number.isInteger(threshold) || threshold < 1 || threshold > 100) {
      fieldErrors.threshold = "Enter a whole-number warning threshold from 1 to 100.";
    }
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) return;
    setLoading(true);
    const result = await postBomiJson(`/api/bomi/ai/usage-budgets/${budgetId}`, {
      status,
      monthlyLimitUsd: limit,
      warningThresholdPercent: threshold,
      enforcementMode: mode,
    });
    setLoading(false);
    if (!result.ok) {
      setServerError(governanceError(result.status, result.body));
      return;
    }
    onSuccess(
      status === "archived"
        ? "Budget archived. Archived budgets cannot be reopened; create a new budget for a future limit."
        : "Budget updated. The new limit and mode apply to future AI analysis runs.",
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mt-3 space-y-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-3.5"
      data-testid="form-update-budget"
      aria-label={`Update budget ${String(budget.name ?? "")}`}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor={`budget-update-limit-${budgetId}`}>Monthly limit (USD)</FieldLabel>
          <input
            id={`budget-update-limit-${budgetId}`}
            type="number"
            min="0"
            max="1000000"
            step="0.01"
            value={limitText}
            onChange={(event) => setLimitText(event.target.value)}
            className="bomi-input bomi-focus-ring mt-1"
          />
          <FieldError id={`budget-update-limit-error-${budgetId}`} message={errors.limit} />
        </div>
        <div>
          <FieldLabel htmlFor={`budget-update-threshold-${budgetId}`}>Warn at (%)</FieldLabel>
          <input
            id={`budget-update-threshold-${budgetId}`}
            type="number"
            min="1"
            max="100"
            step="1"
            value={thresholdText}
            onChange={(event) => setThresholdText(event.target.value)}
            className="bomi-input bomi-focus-ring mt-1"
          />
          <FieldError id={`budget-update-threshold-error-${budgetId}`} message={errors.threshold} />
        </div>
        <div>
          <FieldLabel htmlFor={`budget-update-mode-${budgetId}`}>When limit is reached</FieldLabel>
          <select
            id={`budget-update-mode-${budgetId}`}
            value={mode}
            onChange={(event) => setMode(event.target.value)}
            className="bomi-input bomi-focus-ring mt-1"
          >
            {BUDGET_ENFORCEMENT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <FieldLabel htmlFor={`budget-update-status-${budgetId}`}>Status</FieldLabel>
          <select
            id={`budget-update-status-${budgetId}`}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="bomi-input bomi-focus-ring mt-1"
          >
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
          <FieldHelp id={`budget-update-status-help-${budgetId}`}>
            Archiving stops enforcement and cannot be undone.
          </FieldHelp>
        </div>
      </div>
      <FormAlert message={serverError} testId="form-update-budget-error" />
      <FormActions
        onCancel={onCancel}
        submitLabel="Save budget"
        pendingLabel="Saving…"
        loading={loading}
        submitDisabled={!canSubmit}
        testId="form-update-budget"
      />
    </form>
  );
}

export function UsageBudgetsCard({
  allowedNodes,
  result,
  nodes,
  onSuccess,
}: {
  allowedNodes: readonly NodeChoice[];
  result: ApiResult<JsonRecord[]>;
  nodes: readonly NodeChoice[];
  onSuccess: (message: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState("");
  const budgets = rowsOf(result);
  const canCreate = allowedNodes.length > 0;
  const displayNodes = nodes.length > 0 ? nodes : allowedNodes;

  return (
    <GovernanceCard
      id="usage-budgets"
      title="Usage budgets"
      description="Monthly AI usage limits by organisational level. Progress uses the same estimated cost as the usage table. A block mode stops new analysis runs at that level and never stops ordinary BOMI work or changes business records."
      count={
        result.ok ? `${budgets.length} ${budgets.length === 1 ? "budget" : "budgets"}` : undefined
      }
      action={
        canCreate ? (
          <ToggleButton
            open={open}
            label="New budget"
            controls="usage-budget-form"
            testId="open-usage-budget"
            onClick={() => setOpen((value) => !value)}
          />
        ) : (
          <ReadOnlyBadge>View only</ReadOnlyBadge>
        )
      }
    >
      {open && canCreate ? (
        <div id="usage-budget-form">
          <BudgetCreateForm
            allowedNodes={allowedNodes}
            onCancel={() => setOpen(false)}
            onSuccess={(message) => {
              setOpen(false);
              onSuccess(message);
            }}
          />
        </div>
      ) : null}
      {!result.ok ? (
        <Unavailable result={result} label="usage-budgets" />
      ) : budgets.length === 0 ? (
        <div
          className="mt-4 rounded-[var(--bomi-radius-md)] border border-dashed border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-4 py-6 text-center"
          data-testid="usage-budgets-empty"
        >
          <p className="text-sm leading-relaxed text-[var(--bomi-text-muted)]">
            No AI usage budget has been set at the levels you can view yet. Without a budget, runs
            are not blocked by cost limits.
          </p>
        </div>
      ) : (
        <ul className="mt-4 space-y-3" data-testid="usage-budgets-list">
          {budgets.map((row, index) => {
            const id = String(row.id ?? `budget-${index}`);
            const status = String(row.status ?? "active");
            const limit = Number(row.monthlyLimitUsd ?? 0);
            const spent = Number(row.monthSpentUsd ?? 0);
            const percent = budgetPercentUsed(limit, spent);
            const threshold = Number(row.warningThresholdPercent ?? 80);
            const overWarning = percent >= threshold;
            const canEditThis =
              status === "active" && hasNodeScope(allowedNodes, row.scopeType, row.scopeId);
            return (
              <li
                key={id}
                data-testid="usage-budget-item"
                className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--bomi-ink)]">
                      {String(row.name ?? "Usage budget")}
                      <span className="font-normal text-[var(--bomi-text-muted)]">
                        {" "}
                        · {scopeLabel(displayNodes, row.scopeType, row.scopeId)}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">
                      {formatUsd(spent)} of {formatUsd(limit)} estimated this month ·{" "}
                      {Number(row.monthRunCount ?? 0)} run
                      {Number(row.monthRunCount ?? 0) === 1 ? "" : "s"} ·{" "}
                      {budgetEnforcementLabel(row.enforcementMode)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusPill
                      tone={status === "active" ? (overWarning ? "warn" : "good") : "muted"}
                    >
                      {budgetStatusLabel(status)}
                    </StatusPill>
                    {canEditThis ? (
                      <button
                        type="button"
                        className="bomi-btn-secondary bomi-focus-ring text-xs font-semibold"
                        aria-expanded={editingId === id}
                        onClick={() => setEditingId((current) => (current === id ? "" : id))}
                        data-testid="edit-usage-budget"
                      >
                        {editingId === id ? "Close editor" : "Edit budget"}
                      </button>
                    ) : null}
                  </div>
                </div>
                <div
                  className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--bomi-border)]"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent}
                  aria-label={`${percent}% of monthly limit used`}
                >
                  <div
                    className={`h-full rounded-full ${
                      percent >= 100
                        ? "bg-red-600"
                        : overWarning
                          ? "bg-amber-500"
                          : "bg-[var(--bomi-good)]"
                    }`}
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <p className="mt-1.5 text-xs text-[var(--bomi-text-muted)]">
                  {percent}% of the monthly limit used · warning at {threshold}%{" "}
                  {status === "active" && String(row.enforcementMode) === "block_new_runs"
                    ? "· new runs are blocked once the limit is reached"
                    : "· monitor only; new runs are not blocked"}
                </p>
                {editingId === id && canEditThis ? (
                  <BudgetUpdateForm
                    budget={row}
                    onCancel={() => setEditingId("")}
                    onSuccess={(message) => {
                      setEditingId("");
                      onSuccess(message);
                    }}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </GovernanceCard>
  );
}

/* -------------------------------------------------------------------------- */
/* Analysis schedules                                                          */
/* -------------------------------------------------------------------------- */

function ScheduleCreateForm({
  allowedNodes,
  permissions,
  catalogue,
  models,
  onCancel,
  onSuccess,
}: {
  allowedNodes: readonly NodeChoice[];
  permissions: readonly EffectivePermission[];
  catalogue: readonly JsonRecord[];
  models: readonly JsonRecord[];
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const initial = firstScope(allowedNodes);
  const [scopeType, setScopeType] = useState<string>(initial.scopeType);
  const [scopeId, setScopeId] = useState(initial.scopeId);
  const [name, setName] = useState("");
  const [taskKey, setTaskKey] = useState("");
  const [modelId, setModelId] = useState("");
  const [cadence, setCadence] = useState("weekly");
  const [firstRunAt, setFirstRunAt] = useState("");
  const [periodDaysText, setPeriodDaysText] = useState("30");
  const [maxRecordsText, setMaxRecordsText] = useState("25");
  const [focus, setFocus] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);

  const taskOptions = useMemo(
    () => taskCatalogueOptionsForScope(catalogue, permissions, scopeType, scopeId),
    [catalogue, permissions, scopeType, scopeId],
  );
  const modelOptions = useMemo(
    () => activeModelOptions(models, scopeType, scopeId),
    [models, scopeType, scopeId],
  );

  useEffect(() => {
    if (taskOptions.some((option) => option.key === taskKey)) return;
    setTaskKey(taskOptions[0]?.key ?? "");
  }, [taskOptions, taskKey]);

  useEffect(() => {
    if (modelOptions.some((option) => option.id === modelId)) return;
    setModelId(modelOptions.length === 1 ? (modelOptions[0]?.id ?? "") : "");
  }, [modelOptions, modelId]);

  const selectedTask = taskOptions.find((option) => option.key === taskKey);
  const selectedModel = models.find((row) => String(row.id ?? "") === modelId);
  const canSubmit = useMemo(() => {
    if (!scopeType || !scopeId || !name.trim() || !taskKey || !modelId) return false;
    const period = Number(periodDaysText);
    const maxRecords = Number(maxRecordsText);
    return (
      Number.isInteger(period) &&
      period >= 1 &&
      period <= 365 &&
      Number.isInteger(maxRecords) &&
      maxRecords >= 1 &&
      maxRecords <= 50
    );
  }, [scopeType, scopeId, name, taskKey, modelId, periodDaysText, maxRecordsText]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setServerError("");
    const fieldErrors: FormErrors = {};
    if (!scopeType || !scopeId) fieldErrors.scope = "Choose where this schedule applies.";
    if (!name.trim()) fieldErrors.name = "Enter a short name for this schedule.";
    if (!taskKey) fieldErrors.taskKey = "Choose an analysis task available at this level.";
    if (!modelId) fieldErrors.modelId = "Choose an active executable model at this level.";
    const period = Number(periodDaysText);
    if (!Number.isInteger(period) || period < 1 || period > 365) {
      fieldErrors.parameters = "Period must be a whole number of days from 1 to 365.";
    }
    const maxRecords = Number(maxRecordsText);
    if (!Number.isInteger(maxRecords) || maxRecords < 1 || maxRecords > 50) {
      fieldErrors.parameters = "Record limit must be a whole number from 1 to 50.";
    }
    if (firstRunAt) {
      const parsed = new Date(firstRunAt);
      if (!Number.isFinite(parsed.getTime())) {
        fieldErrors.firstRunAt = "Enter a valid first run date and time.";
      }
    }
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) return;
    setLoading(true);
    const parameters: Record<string, unknown> = {
      periodDays: period,
      maxRecords,
    };
    if (focus.trim()) parameters.focus = focus.trim();
    const body: Record<string, unknown> = {
      name: name.trim(),
      taskKey,
      modelId,
      scopeType,
      scopeId,
      parameters,
      cadence,
    };
    if (firstRunAt) body.firstRunAt = new Date(firstRunAt).toISOString();
    const result = await postBomiJson("/api/bomi/ai/analysis-schedules", body);
    setLoading(false);
    if (!result.ok) {
      setServerError(governanceError(result.status, result.body));
      return;
    }
    onSuccess(
      `Schedule “${name.trim()}” saved for ${selectedTask?.label ?? taskKeyLabel(taskKey)} using ${
        selectedModel ? optionLabelForModel(selectedModel) : "the selected model"
      }. It only queues advisory analyses; a schedule run is queued for human review when triggered.`,
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mt-4 space-y-4 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4 sm:p-5"
      data-testid="form-analysis-schedule"
      aria-label="Create analysis schedule"
    >
      <div>
        <h3 className="text-base font-semibold text-[var(--bomi-ink)]">New analysis schedule</h3>
        <p className="mt-1 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
          Recurring analyses queue the same governed task runs as manual requests. They never send
          business data to a provider directly, never approve anything and never change operational
          records. Recurring processing stays off in production unless an operator enables both
          worker gates.
        </p>
      </div>
      <IntelligenceScopeFieldset
        idPrefix="schedule"
        nodes={allowedNodes}
        scopeType={scopeType as never}
        scopeId={scopeId}
        onChange={(next) => {
          setScopeType(next.scopeType);
          setScopeId(next.scopeId);
          setTaskKey("");
          setModelId("");
          setErrors((current) => ({ ...current, scope: "", taskKey: "", modelId: "" }));
        }}
        error={errors.scope}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <FieldLabel htmlFor="schedule-name">Schedule name</FieldLabel>
          <input
            id="schedule-name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setErrors((current) => ({ ...current, name: "" }));
            }}
            maxLength={120}
            placeholder="e.g. Weekly inventory review"
            aria-invalid={errors.name ? true : undefined}
            className={`bomi-input bomi-focus-ring mt-1 ${errors.name ? "border-red-600" : ""}`}
          />
          <FieldError id="schedule-name-error" message={errors.name} />
        </div>
        <div>
          <FieldLabel htmlFor="schedule-task">Analysis task</FieldLabel>
          <FieldHelp id="schedule-task-help">
            {taskOptions.length === 0
              ? "No task is available at this level with your current module read permissions."
              : selectedTask?.description || "Choose a reusable analysis task."}
          </FieldHelp>
          <select
            id="schedule-task"
            value={taskKey}
            onChange={(event) => {
              setTaskKey(event.target.value);
              setErrors((current) => ({ ...current, taskKey: "" }));
            }}
            aria-invalid={errors.taskKey ? true : undefined}
            className={`bomi-input bomi-focus-ring mt-1 ${errors.taskKey ? "border-red-600" : ""}`}
          >
            <option value="">Choose task…</option>
            {taskOptions.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
          <FieldError id="schedule-task-error" message={errors.taskKey} />
        </div>
        <div>
          <FieldLabel htmlFor="schedule-model">Executable model</FieldLabel>
          <select
            id="schedule-model"
            value={modelId}
            onChange={(event) => {
              setModelId(event.target.value);
              setErrors((current) => ({ ...current, modelId: "" }));
            }}
            aria-invalid={errors.modelId ? true : undefined}
            className={`bomi-input bomi-focus-ring mt-1 ${errors.modelId ? "border-red-600" : ""}`}
          >
            <option value="">Choose model…</option>
            {modelOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
          <FieldError id="schedule-model-error" message={errors.modelId} />
        </div>
        <div>
          <FieldLabel htmlFor="schedule-cadence">How often</FieldLabel>
          <select
            id="schedule-cadence"
            value={cadence}
            onChange={(event) => setCadence(event.target.value)}
            className="bomi-input bomi-focus-ring mt-1"
          >
            {SCHEDULE_CADENCE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <FieldHelp id="schedule-cadence-help">
            {SCHEDULE_CADENCE_OPTIONS.find((option) => option.value === cadence)?.description ?? ""}
          </FieldHelp>
        </div>
        <div>
          <FieldLabel htmlFor="schedule-first-run" required={false}>
            First run time
          </FieldLabel>
          <input
            id="schedule-first-run"
            type="datetime-local"
            value={firstRunAt}
            onChange={(event) => {
              setFirstRunAt(event.target.value);
              setErrors((current) => ({ ...current, firstRunAt: "" }));
            }}
            className="bomi-input bomi-focus-ring mt-1"
          />
          <FieldHelp id="schedule-first-run-help">
            Leave blank to start at the next natural time for the chosen frequency.
          </FieldHelp>
          <FieldError id="schedule-first-run-error" message={errors.firstRunAt} />
        </div>
      </div>
      <FormSection
        title="What the analysis reads"
        description="The task supplies only authorised, minimised records for the selected level. Parameters narrow that window."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="schedule-period">Look-back window (days)</FieldLabel>
            <input
              id="schedule-period"
              type="number"
              min="1"
              max="365"
              step="1"
              value={periodDaysText}
              onChange={(event) => {
                setPeriodDaysText(event.target.value);
                setErrors((current) => ({ ...current, parameters: "" }));
              }}
              className="bomi-input bomi-focus-ring mt-1"
            />
          </div>
          <div>
            <FieldLabel htmlFor="schedule-max-records">Maximum records</FieldLabel>
            <input
              id="schedule-max-records"
              type="number"
              min="1"
              max="50"
              step="1"
              value={maxRecordsText}
              onChange={(event) => {
                setMaxRecordsText(event.target.value);
                setErrors((current) => ({ ...current, parameters: "" }));
              }}
              className="bomi-input bomi-focus-ring mt-1"
            />
          </div>
          <div className="sm:col-span-2">
            <FieldLabel htmlFor="schedule-focus" required={false}>
              Focus question
            </FieldLabel>
            <textarea
              id="schedule-focus"
              value={focus}
              onChange={(event) => setFocus(event.target.value)}
              maxLength={1000}
              rows={2}
              placeholder="Optional plain-language focus, e.g. Review slow-moving stock"
              className="bomi-input bomi-focus-ring mt-1"
            />
          </div>
        </div>
        <FieldError id="schedule-parameters-error" message={errors.parameters} />
      </FormSection>
      <FormAlert message={serverError} testId="form-analysis-schedule-error" />
      <FormActions
        onCancel={onCancel}
        submitLabel="Save schedule"
        pendingLabel="Saving…"
        loading={loading}
        submitDisabled={!canSubmit}
        testId="form-analysis-schedule"
      />
    </form>
  );
}

export function SchedulesCard({
  manageNodes,
  runNodes,
  result,
  catalogueResult,
  modelsResult,
  permissions,
  nodes,
  onSuccess,
}: {
  manageNodes: readonly NodeChoice[];
  runNodes: readonly NodeChoice[];
  result: ApiResult<JsonRecord[]>;
  catalogueResult: ApiResult<JsonRecord[]>;
  modelsResult: ApiResult<JsonRecord[]>;
  permissions: readonly EffectivePermission[];
  nodes: readonly NodeChoice[];
  onSuccess: (message: string) => void;
}) {
  const timeDisplay = useBusinessTimeDisplay();
  const [open, setOpen] = useState(false);
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState("");
  const schedules = rowsOf(result);
  const catalogue = rowsOf(catalogueResult);
  const models = rowsOf(modelsResult);
  const createNodes = useMemo(() => {
    const runIds = new Set(runNodes.map((node) => `${node.scopeType}:${node.id}`));
    return manageNodes.filter((node) => runIds.has(`${node.scopeType}:${node.id}`));
  }, [manageNodes, runNodes]);
  const canCreate = createNodes.length > 0;
  const displayNodes = nodes.length > 0 ? nodes : manageNodes;

  async function updateStatus(scheduleId: string, status: "active" | "paused") {
    if (busyId) return;
    setActionError("");
    setBusyId(scheduleId);
    const response = await postBomiJson(`/api/bomi/ai/analysis-schedules/${scheduleId}/status`, {
      status,
    });
    setBusyId("");
    if (!response.ok) {
      setActionError(governanceError(response.status, response.body));
      return;
    }
    onSuccess(
      status === "active"
        ? "Schedule resumed. It will queue analyses again when the scheduler is enabled."
        : "Schedule paused. No further runs will be queued from it.",
    );
  }

  async function runNow(scheduleId: string) {
    if (busyId) return;
    setActionError("");
    setBusyId(scheduleId);
    const response = await postBomiJson(`/api/bomi/ai/analysis-schedules/${scheduleId}/run`, {});
    setBusyId("");
    if (!response.ok) {
      setActionError(governanceError(response.status, response.body));
      return;
    }
    onSuccess(
      "Analysis queued from this schedule. It waits for the worker and a person must review the output before anything else happens.",
    );
  }

  return (
    <GovernanceCard
      id="analysis-schedules"
      title="Recurring analyses"
      description="Scheduled reviews that queue the same advisory task runs as manual requests. Schedules never call a provider from the browser, never approve findings and never act on business records. Recurring processing is disabled in production unless the worker and scheduler are both explicitly enabled."
      count={
        result.ok
          ? `${schedules.length} ${schedules.length === 1 ? "schedule" : "schedules"}`
          : undefined
      }
      action={
        canCreate ? (
          <ToggleButton
            open={open}
            label="New schedule"
            controls="schedule-form"
            testId="open-analysis-schedule"
            onClick={() => setOpen((value) => !value)}
          />
        ) : (
          <ReadOnlyBadge>View only</ReadOnlyBadge>
        )
      }
    >
      {open && canCreate ? (
        <div id="schedule-form">
          <ScheduleCreateForm
            allowedNodes={createNodes}
            permissions={permissions}
            catalogue={catalogue}
            models={models}
            onCancel={() => setOpen(false)}
            onSuccess={(message) => {
              setOpen(false);
              onSuccess(message);
            }}
          />
        </div>
      ) : null}
      {actionError ? (
        <div className="mt-3" role="alert" data-testid="schedule-action-error">
          <Callout tone="warn" title="Schedule action did not complete">
            {actionError}
          </Callout>
        </div>
      ) : null}
      {!result.ok ? (
        <Unavailable result={result} label="analysis-schedules" />
      ) : schedules.length === 0 ? (
        <div
          className="mt-4 rounded-[var(--bomi-radius-md)] border border-dashed border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-4 py-6 text-center"
          data-testid="analysis-schedules-empty"
        >
          <p className="text-sm leading-relaxed text-[var(--bomi-text-muted)]">
            No recurring analysis schedules exist at the levels you can view yet.
          </p>
        </div>
      ) : (
        <ul className="mt-4 space-y-3" data-testid="analysis-schedules-list">
          {schedules.map((row, index) => {
            const id = String(row.id ?? `schedule-${index}`);
            const status = String(row.status ?? "active");
            const canManageThis = hasNodeScope(manageNodes, row.scopeType, row.scopeId);
            const node = createNodes.find(
              (item) => item.scopeType === row.scopeType && item.id === row.scopeId,
            );
            const moduleCodes =
              AI_TASK_MODULE_PERMISSION_CODES[
                String(row.taskKey ?? "") as keyof typeof AI_TASK_MODULE_PERMISSION_CODES
              ] ?? [];
            const canRunThis =
              status === "active" &&
              Boolean(node) &&
              moduleCodes.every((code) => holdsPermission(permissions, code, node!));
            return (
              <li
                key={id}
                data-testid="analysis-schedule-item"
                className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--bomi-ink)]">
                      {String(row.name ?? "Analysis schedule")}
                      <span className="font-normal text-[var(--bomi-text-muted)]">
                        {" "}
                        · {scopeLabel(displayNodes, row.scopeType, row.scopeId)}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">
                      {taskKeyLabel(row.taskKey)}
                      {row.modelDisplayName
                        ? ` · ${String(row.modelDisplayName)}`
                        : row.modelKey
                          ? ` · ${String(row.modelKey)}`
                          : ""}
                      {row.connectionName ? ` · ${String(row.connectionName)}` : ""}
                      {row.providerKey ? ` · ${providerKeyLabel(row.providerKey)}` : ""}
                    </p>
                  </div>
                  <StatusPill tone={status === "active" ? "good" : "muted"}>
                    {scheduleStatusLabel(status)}
                  </StatusPill>
                </div>
                <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-4">
                  <div>
                    <dt className="font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                      Frequency
                    </dt>
                    <dd className="mt-0.5 text-sm text-[var(--bomi-ink)]">
                      {cadenceLabel(row.cadence)}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                      Next run
                    </dt>
                    <dd className="mt-0.5 text-sm text-[var(--bomi-ink)]">
                      {status === "active"
                        ? formatDateTimeWithDisplay(row.nextRunAt, timeDisplay)
                        : "Paused"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                      Last run
                    </dt>
                    <dd className="mt-0.5 text-sm text-[var(--bomi-ink)]">
                      {row.lastRunAt
                        ? formatDateTimeWithDisplay(row.lastRunAt, timeDisplay)
                        : "Not yet run"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                      Queued runs
                    </dt>
                    <dd className="mt-0.5 text-sm text-[var(--bomi-ink)]">
                      {formatTokenCount(row.runCount)}
                    </dd>
                  </div>
                </dl>
                <p className="mt-2 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
                  {scheduleParametersText(row.parameters)}
                </p>
                {canManageThis ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === id}
                      onClick={() =>
                        void updateStatus(id, status === "active" ? "paused" : "active")
                      }
                      className="bomi-btn-secondary bomi-focus-ring text-xs font-semibold disabled:opacity-60"
                      data-testid="toggle-analysis-schedule"
                    >
                      {busyId === id
                        ? "Saving…"
                        : status === "active"
                          ? "Pause schedule"
                          : "Resume schedule"}
                    </button>
                    {canRunThis ? (
                      <button
                        type="button"
                        disabled={busyId === id}
                        onClick={() => void runNow(id)}
                        className="bomi-btn-secondary bomi-focus-ring text-xs font-semibold disabled:opacity-60"
                        data-testid="run-analysis-schedule"
                      >
                        {busyId === id ? "Queueing…" : "Queue run now"}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </GovernanceCard>
  );
}
