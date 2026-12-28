"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ApiResult } from "../../lib/api.server";
import type { JsonRecord } from "../../lib/records";
import type { EffectivePermission, NodeChoice } from "../../lib/organisation.server";
import {
  scopeLabel,
  postBomiJson,
  patchBomiJson,
  firstErrorField,
  type FormErrors,
} from "../../lib/intelligence";
import { formatDateTimeWithDisplay } from "../../lib/format";
import { useBusinessTimeDisplay } from "../TimeZoneProvider";
import {
  CAPABILITY_OPTIONS,
  OWNERSHIP_OPTIONS,
  PROVIDER_OPTIONS,
  TASK_REVIEW_DECISIONS,
  activeConnectionOptions,
  activeModelOptions,
  buildExecutableModelPayload,
  buildExecutableModelUpdatePayload,
  buildProviderConnectionPayload,
  buildProviderConnectionUpdatePayload,
  providerConnectionFormIsComplete,
  executableModelFormIsComplete,
  networkSettingsFormFromConnection,
  validateProviderConnectionUpdateForm,
  buildTaskRunPayload,
  connectionAllowlist,
  normalizeModelAllowlistEntries,
  connectionStatusLabel,
  formatCostRate,
  formatTokenCount,
  formatUsd,
  friendlyInfrastructureError,
  modelStatusLabel,
  modelSummaryLine,
  newIdempotencyKey,
  optionLabelForModel,
  ownershipLabel,
  providerKeyLabel,
  providerOption,
  providerRecommendedModels,
  provenanceExplanation,
  provenanceLabel,
  reviewDecisionLabel,
  taskCatalogueOptionsForScope,
  taskKeyLabel,
  taskRunStatusLabel,
  validateExecutableModelForm,
  validateProviderConnectionForm,
  validateTaskReviewForm,
  validateTaskRunForm,
} from "../../lib/ai-infrastructure";
import { governanceInfrastructureUnavailableMessage } from "../../lib/ai-governance";
import { Callout } from "../Callout";
import { IntelligenceScopeFieldset } from "./IntelligenceScopeFieldset";
import {
  DefaultModelsCard,
  mergeNodeChoices,
  ProviderChecksCard,
  SchedulesCard,
  UsageBudgetsCard,
} from "./GovernancePanels";
import { SearchableChoice } from "./SearchableChoice";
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
import { ProviderModelAllowlistField } from "./ProviderModelAllowlistField";

function rowsOf(result: ApiResult<JsonRecord[]>): JsonRecord[] {
  return result.ok ? result.data : [];
}

function rowsOfCatalogue(result: ApiResult<JsonRecord[]>): JsonRecord[] {
  return result.ok ? result.data : [];
}

function hasNodeScope(nodes: readonly NodeChoice[], scopeType: unknown, scopeId: unknown): boolean {
  return nodes.some(
    (node) => node.scopeType === String(scopeType ?? "") && node.id === String(scopeId ?? ""),
  );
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

function WorkspaceCard({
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

function statusTone(status: unknown): "muted" | "good" | "warn" | "bad" {
  const value = String(status ?? "");
  if (value === "succeeded" || value === "active") return "good";
  if (value === "queued" || value === "running") return "warn";
  if (value === "failed") return "bad";
  return "muted";
}

function emptyDefaults(nodes: readonly NodeChoice[]) {
  const first = nodes[0];
  return { scopeType: first?.scopeType ?? "", scopeId: first?.id ?? "" };
}

/* -------------------------------------------------------------------------- */
/* Provider connections                                                       */
/* -------------------------------------------------------------------------- */

function ProviderConnectionForm({
  allowedNodes,
  onCancel,
  onSuccess,
  mode = "create",
  connectionId,
  initialConnection,
}: {
  allowedNodes: readonly NodeChoice[];
  onCancel: () => void;
  onSuccess: (message: string) => void;
  mode?: "create" | "edit";
  connectionId?: string;
  initialConnection?: JsonRecord;
}) {
  const initial = emptyDefaults(allowedNodes);
  const editing = mode === "edit" && initialConnection;
  const initialNetwork = editing ? networkSettingsFormFromConnection(initialConnection) : null;
  const initialAllowlist = editing
    ? normalizeModelAllowlistEntries(
        Array.isArray(initialConnection.modelAllowlist)
          ? initialConnection.modelAllowlist.map((entry) => String(entry))
          : [],
      ).join(", ")
    : "";
  const [scopeType, setScopeType] = useState<string>(
    editing ? String(initialConnection.scopeType ?? "") : initial.scopeType,
  );
  const [scopeId, setScopeId] = useState(
    editing ? String(initialConnection.scopeId ?? "") : initial.scopeId,
  );
  const [name, setName] = useState(editing ? String(initialConnection.name ?? "") : "");
  const [providerKey, setProviderKey] = useState(
    editing ? String(initialConnection.providerKey ?? "openrouter") : "openrouter",
  );
  const [ownership, setOwnership] = useState(
    editing ? String(initialConnection.ownership ?? "business_owned") : "business_owned",
  );
  const [endpointUrl, setEndpointUrl] = useState<string>(
    editing
      ? String(initialConnection.endpointUrl ?? "")
      : (providerOption("openrouter")?.defaultEndpoint ?? ""),
  );
  const [apiKey, setApiKey] = useState("");
  const [modelAllowlistText, setModelAllowlistText] = useState(initialAllowlist);
  const [allowedHostsText, setAllowedHostsText] = useState(initialNetwork?.allowedHostsText ?? "");
  const [allowPrivateNetwork, setAllowPrivateNetwork] = useState(
    initialNetwork?.allowPrivateNetwork ?? false,
  );
  const [timeoutMsText, setTimeoutMsText] = useState(initialNetwork?.timeoutMsText ?? "");
  const [maxResponseBytesText, setMaxResponseBytesText] = useState(
    initialNetwork?.maxResponseBytesText ?? "",
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);
  const provider = providerOption(providerKey);
  const formValues = {
    scopeType,
    scopeId,
    name,
    providerKey,
    ownership,
    endpointUrl,
    apiKey,
    modelAllowlistText,
    allowedHostsText,
    allowPrivateNetwork,
    timeoutMsText,
    maxResponseBytesText,
  };
  const canSubmit = providerConnectionFormIsComplete(formValues, mode);

  function changeProvider(nextKey: string) {
    const previous = providerOption(providerKey);
    const next = providerOption(nextKey);
    setProviderKey(nextKey);
    setErrors((current) => ({ ...current, providerKey: "", allowedHosts: "" }));
    if (next && (!endpointUrl.trim() || endpointUrl.trim() === previous?.defaultEndpoint)) {
      setEndpointUrl(next.defaultEndpoint);
    }
    if (!next?.supportsPrivateNetwork) setAllowPrivateNetwork(false);
    if (!next?.requiresHostAllowlist) setAllowedHostsText("");
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || submitting.current) return;
    setServerError("");
    const fieldErrors =
      mode === "edit"
        ? validateProviderConnectionUpdateForm({
            name,
            endpointUrl,
            modelAllowlistText,
            allowedHostsText,
            allowPrivateNetwork,
            timeoutMsText,
            maxResponseBytesText,
            providerKey,
          })
        : validateProviderConnectionForm(formValues);
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) {
      const first = firstErrorField(fieldErrors);
      const focusId =
        first === "scope"
          ? "provider-scope-type"
          : first === "modelAllowlist"
            ? "provider-model-allowlist"
            : first
              ? `provider-${first === "endpointUrl" ? "endpoint" : first}`
              : undefined;
      if (focusId) {
        document.getElementById(focusId)?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }
    submitting.current = true;
    setLoading(true);
    const result =
      mode === "edit" && connectionId
        ? await patchBomiJson(
            `/api/bomi/ai/provider-connections/${connectionId}`,
            buildProviderConnectionUpdatePayload(formValues),
          )
        : await postBomiJson(
            "/api/bomi/ai/provider-connections",
            buildProviderConnectionPayload(formValues),
          );
    if (!result.ok) {
      submitting.current = false;
      setServerError(friendlyInfrastructureError(result.status, result.body));
      setLoading(false);
      return;
    }
    setApiKey("");
    setLoading(false);
    onSuccess(
      mode === "edit"
        ? `Provider connection “${name.trim()}” updated. Rotate the API key separately if the credential changed.`
        : `Provider connection “${name.trim()}” saved at ${scopeLabel(
            allowedNodes,
            scopeType,
            scopeId,
          )}. The API key is encrypted on the server and is never shown again.`,
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mt-4 space-y-4 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4 sm:p-5"
      data-testid={mode === "edit" ? "form-provider-connection-edit" : "form-provider-connection"}
      aria-label={mode === "edit" ? "Edit provider connection" : "Add provider connection"}
    >
      <div>
        <h3 className="text-base font-semibold text-[var(--bomi-ink)]">
          {mode === "edit" ? "Edit provider connection" : "Add provider connection"}
        </h3>
        <p className="mt-1 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
          {mode === "edit"
            ? "Update the connection name, endpoint, model allowlist and network limits. Provider type, scope and credentials are unchanged — use Rotate key when the API key changes."
            : "Save an executable provider connection and its encrypted credential. This creates routing configuration only; no record is sent anywhere until a queued task run is processed by the server worker."}
        </p>
        {mode === "create" ? (
          <p className="mt-1 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
            The key is write-only: after saving, BOMI never displays it, never returns it through the
            API, and records only a short non-reversible fingerprint for rotation reference.
          </p>
        ) : null}
      </div>

      {mode === "create" ? (
        <IntelligenceScopeFieldset
          idPrefix="provider"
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
      ) : (
        <FormInfo>
          Applies at {scopeLabel(allowedNodes, scopeType, scopeId)} ·{" "}
          {providerKeyLabel(providerKey)} · {ownershipLabel(ownership)}
        </FormInfo>
      )}

      <FormSection
        title="Connection details"
        description="Use plain names that tell a reviewer which provider and ownership this connection represents."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="provider-name">Connection name</FieldLabel>
            <FieldHelp id="provider-name-help">
              A short label for this connection, for example “Team OpenRouter”.
            </FieldHelp>
            <input
              id="provider-name"
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setErrors((current) => ({ ...current, name: "" }));
              }}
              maxLength={120}
              autoComplete="off"
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={describedBy(
                "provider-name-help",
                errors.name && "provider-name-error",
              )}
              className={`bomi-input bomi-focus-ring mt-1 ${errors.name ? "border-red-600" : ""}`}
            />
            <FieldError id="provider-name-error" message={errors.name} />
          </div>
          {mode === "create" ? (
            <div>
              <FieldLabel htmlFor="provider-key">Provider</FieldLabel>
              <FieldHelp id="provider-key-help">
                Only providers with implemented adapters are listed. Model suggestions follow this
                choice.
              </FieldHelp>
              <select
                id="provider-key"
                value={providerKey}
                onChange={(event) => changeProvider(event.target.value)}
                aria-invalid={errors.providerKey ? true : undefined}
                aria-describedby={describedBy(
                  "provider-key-help",
                  errors.providerKey && "provider-key-error",
                )}
                className="bomi-input bomi-focus-ring mt-1"
              >
                {PROVIDER_OPTIONS.map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
                {provider?.description}
              </p>
              <FieldError id="provider-key-error" message={errors.providerKey} />
            </div>
          ) : null}
          {mode === "create" ? (
            <div>
              <FieldLabel htmlFor="provider-ownership">Credential ownership</FieldLabel>
              <FieldHelp id="provider-ownership-help">
                Business-owned keys belong to this business. Platform-managed keys are operated
                centrally on its behalf.
              </FieldHelp>
              <select
                id="provider-ownership"
                value={ownership}
                onChange={(event) => {
                  setOwnership(event.target.value);
                  setErrors((current) => ({ ...current, ownership: "" }));
                }}
                aria-invalid={errors.ownership ? true : undefined}
                aria-describedby={describedBy(
                  "provider-ownership-help",
                  errors.ownership && "provider-ownership-error",
                )}
                className="bomi-input bomi-focus-ring mt-1"
              >
                {OWNERSHIP_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <FieldError id="provider-ownership-error" message={errors.ownership} />
            </div>
          ) : null}
          <div>
            <FieldLabel htmlFor="provider-endpoint">HTTPS endpoint</FieldLabel>
            <FieldHelp id="provider-endpoint-help">
              HTTPS only, with certificate validation, DNS/IP checks and no redirects. A private or
              proprietary endpoint also needs an explicit host allowlist below.
            </FieldHelp>
            <input
              id="provider-endpoint"
              type="url"
              value={endpointUrl}
              onChange={(event) => {
                setEndpointUrl(event.target.value);
                setErrors((current) => ({
                  ...current,
                  endpointUrl: "",
                  allowedHosts: "",
                }));
              }}
              placeholder="https://provider.example/v1"
              maxLength={2048}
              autoComplete="off"
              aria-invalid={errors.endpointUrl ? true : undefined}
              aria-describedby={describedBy(
                "provider-endpoint-help",
                errors.endpointUrl && "provider-endpoint-error",
              )}
              className={`bomi-input bomi-focus-ring mt-1 ${errors.endpointUrl ? "border-red-600" : ""}`}
            />
            <FieldError id="provider-endpoint-error" message={errors.endpointUrl} />
          </div>
        </div>
      </FormSection>

      <FormSection
        title="Credential and model allowlist"
        description="The credential is encrypted on the server before storage. Only allowlisted provider model ids may be routed on this connection."
      >
        <div className="grid gap-4">
          {mode === "create" ? (
          <div className="sm:max-w-md">
            <FieldLabel htmlFor="provider-api-key">Provider API key</FieldLabel>
            <FieldHelp id="provider-api-key-help">
              Entered once here. It is never displayed again and never returned by the API. Never
              paste a key into a task prompt or analysis note.
            </FieldHelp>
            <input
              id="provider-api-key"
              type="password"
              value={apiKey}
              onChange={(event) => {
                setApiKey(event.target.value);
                setErrors((current) => ({ ...current, apiKey: "" }));
              }}
              maxLength={2048}
              autoComplete="new-password"
              spellCheck={false}
              aria-invalid={errors.apiKey ? true : undefined}
              aria-describedby={describedBy(
                "provider-api-key-help",
                errors.apiKey && "provider-api-key-error",
              )}
              className={`bomi-input bomi-focus-ring mt-1 ${errors.apiKey ? "border-red-600" : ""}`}
            />
            <FieldError id="provider-api-key-error" message={errors.apiKey} />
          </div>
          ) : null}
          <ProviderModelAllowlistField
            id="provider-model-allowlist"
            value={modelAllowlistText}
            onChange={(next) => {
              setModelAllowlistText(next);
              setErrors((current) => ({ ...current, modelAllowlist: "" }));
            }}
            providerKey={providerKey}
            error={errors.modelAllowlist}
            helpId="provider-model-allowlist-help"
            errorId="provider-model-allowlist-error"
          />
          {mode === "edit" ? (
            <p
              id="provider-model-allowlist-edit-note"
              className="text-xs leading-relaxed text-[var(--bomi-text-muted)]"
            >
              Removing a provider model id from this list archives any{" "}
              <strong className="font-semibold text-[var(--bomi-ink)]">active executable model</strong>{" "}
              on this connection that still routes through that id when you save. You can also
              archive models individually under Executable models.
            </p>
          ) : null}
        </div>
      </FormSection>

      <details className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4">
        <summary className="bomi-focus-ring cursor-pointer text-sm font-medium text-[var(--bomi-copper)]">
          Network controls and timeouts (optional unless using a private endpoint)
        </summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel
              htmlFor="provider-allowed-hosts"
              required={Boolean(provider?.requiresHostAllowlist)}
            >
              Allowed host names
            </FieldLabel>
            <FieldHelp id="provider-allowed-hosts-help">
              Explicit host names separated by commas. Required for a private or proprietary
              endpoint. Link-local, loopback and reserved addresses are blocked unless private
              network access is explicitly enabled for such a provider.
            </FieldHelp>
            <input
              id="provider-allowed-hosts"
              type="text"
              value={allowedHostsText}
              onChange={(event) => {
                setAllowedHostsText(event.target.value);
                setErrors((current) => ({ ...current, allowedHosts: "" }));
              }}
              placeholder="api.example.com"
              autoComplete="off"
              aria-invalid={errors.allowedHosts ? true : undefined}
              aria-describedby={describedBy(
                "provider-allowed-hosts-help",
                errors.allowedHosts && "provider-allowed-hosts-error",
              )}
              className={`bomi-input bomi-focus-ring mt-1 ${errors.allowedHosts ? "border-red-600" : ""}`}
            />
            <FieldError id="provider-allowed-hosts-error" message={errors.allowedHosts} />
          </div>
          <div>
            <FieldLabel htmlFor="provider-timeout" required={false}>
              Request timeout (milliseconds)
            </FieldLabel>
            <FieldHelp id="provider-timeout-help">
              Optional. Defaults to 30,000 ms; server bounds are 1,000 to 60,000 ms.
            </FieldHelp>
            <input
              id="provider-timeout"
              type="number"
              min={1000}
              max={60000}
              step={1000}
              value={timeoutMsText}
              onChange={(event) => {
                setTimeoutMsText(event.target.value);
                setErrors((current) => ({ ...current, advanced: "" }));
              }}
              placeholder="30000"
              aria-describedby="provider-timeout-help"
              className="bomi-input bomi-focus-ring mt-1"
            />
          </div>
          <div>
            <FieldLabel htmlFor="provider-max-bytes" required={false}>
              Maximum response size (bytes)
            </FieldLabel>
            <FieldHelp id="provider-max-bytes-help">
              Optional. Defaults to 1,000,000 bytes; server limits prevent unbounded responses.
            </FieldHelp>
            <input
              id="provider-max-bytes"
              type="number"
              min={1024}
              max={2000000}
              step={1024}
              value={maxResponseBytesText}
              onChange={(event) => {
                setMaxResponseBytesText(event.target.value);
                setErrors((current) => ({ ...current, advanced: "" }));
              }}
              placeholder="1000000"
              aria-describedby="provider-max-bytes-help"
              className="bomi-input bomi-focus-ring mt-1"
            />
          </div>
          <div className="flex items-start gap-2 pt-6">
            <input
              id="provider-allow-private"
              type="checkbox"
              checked={allowPrivateNetwork}
              disabled={!provider?.supportsPrivateNetwork}
              onChange={(event) => {
                setAllowPrivateNetwork(event.target.checked);
                setErrors((current) => ({ ...current, allowedHosts: "" }));
              }}
              className="mt-0.5 h-4 w-4"
              aria-describedby="provider-allow-private-help"
            />
            <div>
              <label
                htmlFor="provider-allow-private"
                className="text-sm font-medium text-[var(--bomi-ink)]"
              >
                Allow private network addresses
              </label>
              <p
                id="provider-allow-private-help"
                className="mt-1 text-xs leading-relaxed text-[var(--bomi-text-muted)]"
              >
                Available only for private / proprietary endpoints, and only when the allowlist is
                explicit. Keep this off unless the endpoint is intentionally on a private network.
              </p>
            </div>
          </div>
        </div>
        <FieldError id="provider-advanced-error" message={errors.advanced} />
      </details>

      <FormAlert message={serverError} testId="form-provider-connection-error" />
      <FormActions
        onCancel={onCancel}
        submitLabel={mode === "edit" ? "Save connection changes" : "Save provider connection"}
        pendingLabel="Saving…"
        loading={loading}
        submitDisabled={!canSubmit}
        testId="form-provider-connection"
      />
    </form>
  );
}

function ProviderConnectionsCard({
  allowedNodes,
  result,
  onSuccess,
}: {
  allowedNodes: readonly NodeChoice[];
  result: ApiResult<JsonRecord[]>;
  onSuccess: (message: string) => void;
}) {
  const timeDisplay = useBusinessTimeDisplay();
  const [open, setOpen] = useState(false);
  const [rotatingId, setRotatingId] = useState("");
  const [newApiKey, setNewApiKey] = useState("");
  const [rotateLoading, setRotateLoading] = useState(false);
  const [rotatingError, setRotatingError] = useState("");
  const [revokingId, setRevokingId] = useState("");
  const [revokeLoading, setRevokeLoading] = useState(false);
  const [editingId, setEditingId] = useState("");
  const connections = rowsOf(result);
  const canManage = allowedNodes.length > 0;

  async function rotate(connectionId: string) {
    if (rotateLoading) return;
    if (newApiKey.trim().length < 8) {
      setRotatingError("Enter the replacement API key (at least 8 characters).");
      return;
    }
    setRotateLoading(true);
    setRotatingError("");
    const response = await postBomiJson(
      `/api/bomi/ai/provider-connections/${connectionId}/rotate-credential`,
      { apiKey: newApiKey.trim() },
    );
    setRotateLoading(false);
    if (!response.ok) {
      setRotatingError(friendlyInfrastructureError(response.status, response.body));
      return;
    }
    setNewApiKey("");
    setRotatingId("");
    onSuccess("Provider credential rotated. The previous active key was retired.");
  }

  async function revoke(connectionId: string) {
    if (revokeLoading) return;
    setRevokeLoading(true);
    const response = await postBomiJson(
      `/api/bomi/ai/provider-connections/${connectionId}/revoke`,
      {},
    );
    setRevokeLoading(false);
    if (!response.ok) {
      setRotatingError(friendlyInfrastructureError(response.status, response.body));
      return;
    }
    setRevokingId("");
    setRotatingId("");
    onSuccess("Provider connection revoked. Its credential can no longer be used.");
  }

  return (
    <WorkspaceCard
      id="provider-connections"
      title="Provider connections"
      description="Executable connections to implemented AI providers, separate from model labels. Credentials are encrypted at rest, write-only and never returned to the browser. Revoking a connection stops routing from its models."
      count={
        result.ok
          ? `${connections.length} ${connections.length === 1 ? "connection" : "connections"}`
          : undefined
      }
      action={
        canManage ? (
          <ToggleButton
            open={open}
            label="Add provider connection"
            controls="provider-connection-form"
            testId="open-add-provider-connection"
            onClick={() => setOpen((value) => !value)}
          />
        ) : (
          <ReadOnlyBadge>View only</ReadOnlyBadge>
        )
      }
    >
      {open && canManage ? (
        <div id="provider-connection-form">
          <ProviderConnectionForm
            allowedNodes={allowedNodes}
            onCancel={() => setOpen(false)}
            onSuccess={(message) => {
              setOpen(false);
              onSuccess(message);
            }}
          />
        </div>
      ) : null}

      {!canManage ? (
        <p className="mt-2 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
          You do not have permission to manage provider connections (ai.manage_providers) at any
          organisational level you can access.
        </p>
      ) : null}

      {!result.ok ? (
        <Unavailable result={result} label="provider-connections" />
      ) : connections.length === 0 ? (
        <div
          className="mt-4 rounded-[var(--bomi-radius-md)] border border-dashed border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-4 py-6 text-center"
          data-testid="provider-connections-empty"
        >
          <p className="text-sm leading-relaxed text-[var(--bomi-text-muted)]">
            No executable provider connections are configured at the levels you can view yet.
            {canManage ? " Use Add provider connection above to add one." : ""}
          </p>
        </div>
      ) : (
        <ul className="mt-4 space-y-3" data-testid="provider-connections-list">
          {connections.map((row, index) => {
            const id = String(row.id ?? `connection-${index}`);
            const active = String(row.status ?? "") === "active";
            const canManageRow = hasNodeScope(allowedNodes, row.scopeType, row.scopeId);
            const allowlist = normalizeModelAllowlistEntries(
              Array.isArray(row.modelAllowlist)
                ? row.modelAllowlist.map((entry) => String(entry))
                : [],
            );
            return (
              <li
                key={id}
                data-testid="provider-connection-item"
                className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--bomi-ink)]">
                      {String(row.name ?? "Provider connection")}
                      <span className="font-normal text-[var(--bomi-text-muted)]">
                        {" "}
                        · {providerKeyLabel(row.providerKey)} · {ownershipLabel(row.ownership)}
                      </span>
                    </p>
                    <p className="mt-0.5 break-all text-xs text-[var(--bomi-text-muted)]">
                      {String(row.endpointUrl ?? "")}
                    </p>
                  </div>
                  <StatusPill tone={active ? "good" : "muted"}>
                    {connectionStatusLabel(row.status)}
                  </StatusPill>
                </div>
                <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
                  <div>
                    <dt className="font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                      Applies at
                    </dt>
                    <dd className="mt-0.5 text-sm text-[var(--bomi-ink)]">
                      {scopeLabel(allowedNodes, row.scopeType, row.scopeId)}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                      Allowed provider model ids
                    </dt>
                    <dd className="mt-0.5 flex flex-wrap gap-1">
                      {allowlist.length > 0 ? (
                        allowlist.map((key) => (
                          <span
                            key={key}
                            className="inline-flex rounded-full border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] px-2 py-0.5 font-mono text-xs text-[var(--bomi-ink)]"
                          >
                            {key}
                          </span>
                        ))
                      ) : (
                        <span className="text-sm text-[var(--bomi-text-muted)]">None</span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                      Created
                    </dt>
                    <dd className="mt-0.5 text-sm text-[var(--bomi-ink)]">
                      {formatDateTimeWithDisplay(row.createdAt, timeDisplay)}
                    </dd>
                  </div>
                </dl>

                {canManageRow && active ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="bomi-btn-secondary bomi-focus-ring text-xs font-semibold"
                      onClick={() => {
                        setEditingId((current) => (current === id ? "" : id));
                        setRotatingId("");
                        setRevokingId("");
                        setRotatingError("");
                        setOpen(false);
                      }}
                      aria-expanded={editingId === id}
                      data-testid="edit-provider-connection"
                    >
                      {editingId === id ? "Close edit" : "Edit connection"}
                    </button>
                    <button
                      type="button"
                      className="bomi-btn-secondary bomi-focus-ring text-xs font-semibold"
                      onClick={() => {
                        setRotatingId((current) => (current === id ? "" : id));
                        setRevokingId("");
                        setEditingId("");
                        setNewApiKey("");
                        setRotatingError("");
                      }}
                      aria-expanded={rotatingId === id}
                    >
                      {rotatingId === id ? "Close rotation" : "Rotate key"}
                    </button>
                    <button
                      type="button"
                      className="bomi-btn-secondary bomi-focus-ring text-xs font-semibold"
                      onClick={() => {
                        setRevokingId((current) => (current === id ? "" : id));
                        setRotatingId("");
                        setRotatingError("");
                      }}
                      aria-expanded={revokingId === id}
                    >
                      {revokingId === id ? "Keep connection" : "Revoke connection"}
                    </button>
                  </div>
                ) : null}

                {canManageRow && active && editingId === id ? (
                  <ProviderConnectionForm
                    key={`edit-${id}`}
                    mode="edit"
                    connectionId={id}
                    initialConnection={row}
                    allowedNodes={allowedNodes}
                    onCancel={() => setEditingId("")}
                    onSuccess={(message) => {
                      setEditingId("");
                      onSuccess(message);
                    }}
                  />
                ) : null}

                {canManageRow && active && rotatingId === id ? (
                  <form
                    className="mt-3 space-y-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void rotate(id);
                    }}
                  >
                    <div>
                      <FieldLabel htmlFor={`rotate-key-${id}`}>Replacement API key</FieldLabel>
                      <FieldHelp id={`rotate-key-help-${id}`}>
                        The new key replaces the active credential. The old key is retired
                        immediately and neither key is ever displayed again.
                      </FieldHelp>
                      <input
                        id={`rotate-key-${id}`}
                        type="password"
                        value={newApiKey}
                        onChange={(event) => setNewApiKey(event.target.value)}
                        maxLength={2048}
                        autoComplete="new-password"
                        spellCheck={false}
                        aria-describedby={`rotate-key-help-${id}`}
                        className="bomi-input bomi-focus-ring mt-1"
                        data-testid="rotate-provider-key-input"
                      />
                    </div>
                    <FormAlert message={rotatingError} testId="rotate-provider-key-error" />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="bomi-btn-secondary bomi-focus-ring text-sm font-semibold"
                        onClick={() => {
                          setRotatingId("");
                          setNewApiKey("");
                          setRotatingError("");
                        }}
                        disabled={rotateLoading}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="bomi-btn-primary bomi-focus-ring text-sm font-semibold disabled:opacity-60"
                        disabled={rotateLoading}
                        data-testid="rotate-provider-key-submit"
                      >
                        {rotateLoading ? "Rotating…" : "Rotate credential"}
                      </button>
                    </div>
                  </form>
                ) : null}

                {canManageRow && active && revokingId === id ? (
                  <div className="mt-3 rounded-[var(--bomi-radius-md)] border border-red-300 bg-red-50 p-3 text-sm text-red-950">
                    <p className="leading-relaxed">
                      Revoking “{String(row.name ?? "this connection")}” retires its credential and
                      archives its models. Existing task runs already saved keep their history, but
                      new requests cannot use this connection. This cannot be undone; add a new
                      connection instead.
                    </p>
                    <FormAlert message={rotatingError} testId="revoke-provider-error" />
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        className="bomi-btn-secondary bomi-focus-ring text-sm font-semibold"
                        onClick={() => setRevokingId("")}
                        disabled={revokeLoading}
                      >
                        Keep connection
                      </button>
                      <button
                        type="button"
                        className="bomi-focus-ring rounded-[var(--bomi-radius-pill)] bg-red-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                        onClick={() => void revoke(id)}
                        disabled={revokeLoading}
                        data-testid="confirm-revoke-provider"
                      >
                        {revokeLoading ? "Revoking…" : "Confirm revoke connection"}
                      </button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </WorkspaceCard>
  );
}

/* -------------------------------------------------------------------------- */
/* Executable models                                                          */
/* -------------------------------------------------------------------------- */

function ExecutableModelForm({
  allowedNodes,
  connections,
  onCancel,
  onSuccess,
}: {
  allowedNodes: readonly NodeChoice[];
  connections: readonly JsonRecord[];
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const initial = emptyDefaults(allowedNodes);
  const [scopeType, setScopeType] = useState<string>(initial.scopeType);
  const [scopeId, setScopeId] = useState(initial.scopeId);
  const [connectionId, setConnectionId] = useState("");
  const [modelKey, setModelKey] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [capabilities, setCapabilities] = useState<string[]>([
    "structured_output",
    "analysis",
    "citations",
  ]);
  const [contextWindowTokensText, setContextWindowTokensText] = useState("128000");
  const [maxOutputTokensText, setMaxOutputTokensText] = useState("2400");
  const [inputCostPerMillionUsdText, setInputCostPerMillionUsdText] = useState("");
  const [outputCostPerMillionUsdText, setOutputCostPerMillionUsdText] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);

  const connectionOptions = useMemo(
    () => activeConnectionOptions(connections, scopeType, scopeId),
    [connections, scopeType, scopeId],
  );
  const allowlist = useMemo(
    () => connectionAllowlist(connections, connectionId),
    [connections, connectionId],
  );
  const selectedConnection = useMemo(
    () => connections.find((row) => String(row.id ?? "") === connectionId),
    [connections, connectionId],
  );
  const allowlistOptions = useMemo(() => {
    const providerKey = String(selectedConnection?.providerKey ?? "");
    const labels = new Map(
      providerRecommendedModels(providerKey).map((entry) => [entry.id, entry.label]),
    );
    return allowlist.map((id) => ({
      id,
      label: labels.get(id) ? `${labels.get(id)} (${id})` : id,
      searchText: id,
    }));
  }, [allowlist, selectedConnection]);
  const formValues = useMemo(
    () => ({
      scopeType,
      scopeId,
      connectionId,
      modelKey,
      displayName,
      capabilities,
      contextWindowTokensText,
      maxOutputTokensText,
      inputCostPerMillionUsdText,
      outputCostPerMillionUsdText,
    }),
    [
      scopeType,
      scopeId,
      connectionId,
      modelKey,
      displayName,
      capabilities,
      contextWindowTokensText,
      maxOutputTokensText,
      inputCostPerMillionUsdText,
      outputCostPerMillionUsdText,
    ],
  );
  const canSubmit = executableModelFormIsComplete(formValues, {
    hasActiveConnection: connectionOptions.length > 0,
  });
  const [validationBanner, setValidationBanner] = useState("");

  useEffect(() => {
    if (connectionId && !connectionOptions.some((option) => option.id === connectionId)) {
      setConnectionId("");
    }
  }, [connectionOptions, connectionId]);

  useEffect(() => {
    if (modelKey && !allowlist.includes(modelKey)) setModelKey("");
  }, [allowlist, modelKey]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || submitting.current) return;
    setServerError("");
    setValidationBanner("");
    const values = formValues;
    const fieldErrors = validateExecutableModelForm(values);
    if (connectionId && !allowlist.includes(modelKey.trim())) {
      fieldErrors.modelKey = "Choose a provider model id from this connection's allowlist.";
    }
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) {
      setValidationBanner("Complete the required fields below before adding this model.");
      const first = firstErrorField(fieldErrors);
      const focusId =
        first === "scope"
          ? "model-route-scope-type"
          : first === "connectionId"
            ? "executable-model-connection"
            : first === "modelKey"
              ? "executable-model-key"
              : first === "displayName"
                ? "executable-model-display-name"
                : first === "capabilities"
                  ? undefined
                  : first
                    ? `executable-model-${first.replace(/Usd$/, "-cost").replace(/Tokens$/, "-context")}`
                    : undefined;
      if (focusId) {
        document.getElementById(focusId)?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }
    submitting.current = true;
    setLoading(true);
    const result = await postBomiJson(
      "/api/bomi/ai/executable-models",
      buildExecutableModelPayload(values),
    );
    if (!result.ok) {
      submitting.current = false;
      setServerError(friendlyInfrastructureError(result.status, result.body));
      setLoading(false);
      return;
    }
    setLoading(false);
    onSuccess(
      `Executable model “${displayName.trim()}” added at ${scopeLabel(
        allowedNodes,
        scopeType,
        scopeId,
      )}. It can now be chosen for analysis tasks at that level.`,
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mt-4 space-y-4 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4 sm:p-5"
      data-testid="form-executable-model"
      aria-label="Add executable model"
    >
      <div>
        <h3 className="text-base font-semibold text-[var(--bomi-ink)]">Add executable model</h3>
        <p className="mt-1 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
          Register an allowlisted model on one active provider connection, with honest capability
          and price metadata. Reusable task runs require structured output, analysis and citations.
        </p>
      </div>

      <IntelligenceScopeFieldset
        idPrefix="model-route"
        nodes={allowedNodes}
        scopeType={scopeType as never}
        scopeId={scopeId}
        onChange={(next) => {
          setScopeType(next.scopeType);
          setScopeId(next.scopeId);
          setConnectionId("");
          setModelKey("");
          setErrors((current) => ({ ...current, scope: "", connectionId: "" }));
        }}
        error={errors.scope}
      />

      <FormSection
        title="Connection and model route"
        description="Choose an active connection at the same organisational level, then the provider model id this executable model will call."
      >
        {connectionOptions.length === 0 ? (
          <FormInfo>
            No active provider connection is available at this level. Add a provider connection at
            the same level first, then register its executable model here.
          </FormInfo>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <SearchableChoice
              id="executable-model-connection"
              label="Provider connection"
              value={connectionId}
              options={connectionOptions}
              onChange={(next) => {
                setConnectionId(next);
                setModelKey("");
                setErrors((current) => ({ ...current, connectionId: "", modelKey: "" }));
              }}
              help="Only active connections at the selected level appear."
              placeholder="Search connections…"
              emptyMessage="No active connection matches."
              error={errors.connectionId}
              testId="executable-model-connection-picker"
            />
            <SearchableChoice
              id="executable-model-key"
              label="Provider model id"
              value={modelKey}
              options={allowlistOptions}
              onChange={(next) => {
                setModelKey(next);
                setErrors((current) => ({ ...current, modelKey: "" }));
              }}
              help="The exact id your provider expects in API calls (for example an OpenRouter model slug). This is not a secret key and is separate from the display name people see in BOMI."
              placeholder="Search allowed model ids…"
              emptyMessage={
                connectionId ? "No allowlisted models on this connection." : "Choose a connection first."
              }
              disabled={!connectionId}
              error={errors.modelKey}
              testId="executable-model-key-picker"
            />
            <div>
              <FieldLabel htmlFor="executable-model-display-name">Display name</FieldLabel>
              <FieldHelp id="executable-model-display-name-help">
                A plain name shown to people choosing models, for example “GPT-4.1 mini”.
              </FieldHelp>
              <input
                id="executable-model-display-name"
                type="text"
                value={displayName}
                onChange={(event) => {
                  setDisplayName(event.target.value);
                  setErrors((current) => ({ ...current, displayName: "" }));
                }}
                maxLength={200}
                autoComplete="off"
                aria-invalid={errors.displayName ? true : undefined}
                aria-describedby={describedBy(
                  "executable-model-display-name-help",
                  errors.displayName && "executable-model-display-name-error",
                )}
                className={`bomi-input bomi-focus-ring mt-1 ${errors.displayName ? "border-red-600" : ""}`}
              />
              <FieldError id="executable-model-display-name-error" message={errors.displayName} />
            </div>
            <div>
              <FieldLabel htmlFor="executable-model-max-output">Maximum output tokens</FieldLabel>
              <FieldHelp id="executable-model-max-output-help">
                Upper bound on tokens BOMI requests for one analysis. Bounded by the context window.
              </FieldHelp>
              <input
                id="executable-model-max-output"
                type="number"
                min={256}
                max={128000}
                value={maxOutputTokensText}
                onChange={(event) => {
                  setMaxOutputTokensText(event.target.value);
                  setErrors((current) => ({ ...current, maxOutputTokens: "" }));
                }}
                aria-invalid={errors.maxOutputTokens ? true : undefined}
                aria-describedby={describedBy(
                  "executable-model-max-output-help",
                  errors.maxOutputTokens && "executable-model-max-output-error",
                )}
                className={`bomi-input bomi-focus-ring mt-1 ${errors.maxOutputTokens ? "border-red-600" : ""}`}
              />
              <FieldError id="executable-model-max-output-error" message={errors.maxOutputTokens} />
            </div>
          </div>
        )}
      </FormSection>

      <FormSection
        title="Capabilities and pricing"
        description="Capabilities are checked before routing a task. Prices are used to estimate run cost; provider-reported cost is recorded separately when supplied."
      >
        <fieldset>
          <legend className="text-sm font-medium text-[var(--bomi-ink)]">Capabilities</legend>
          {errors.capabilities ? (
            <p role="alert" className="mt-1 text-sm text-red-800">
              {errors.capabilities}
            </p>
          ) : null}
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {CAPABILITY_OPTIONS.map((option) => (
              <label key={option.value} className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={capabilities.includes(option.value)}
                  onChange={(event) => {
                    setCapabilities((current) =>
                      event.target.checked
                        ? [...current, option.value]
                        : current.filter((entry) => entry !== option.value),
                    );
                    setErrors((current) => ({ ...current, capabilities: "" }));
                  }}
                  className="mt-0.5 h-4 w-4"
                />
                <span>
                  <span className="font-medium text-[var(--bomi-ink)]">{option.label}</span>
                  <span className="block text-xs text-[var(--bomi-text-muted)]">
                    {option.description}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <FieldLabel htmlFor="executable-model-context">Context window tokens</FieldLabel>
            <input
              id="executable-model-context"
              type="number"
              min={1024}
              max={2000000}
              value={contextWindowTokensText}
              onChange={(event) => {
                setContextWindowTokensText(event.target.value);
                setErrors((current) => ({ ...current, contextWindowTokens: "" }));
              }}
              aria-invalid={errors.contextWindowTokens ? true : undefined}
              className={`bomi-input bomi-focus-ring mt-1 ${errors.contextWindowTokens ? "border-red-600" : ""}`}
            />
            <FieldError id="executable-model-context-error" message={errors.contextWindowTokens} />
          </div>
          <div>
            <FieldLabel htmlFor="executable-model-input-cost">
              Input cost per 1M tokens (USD)
            </FieldLabel>
            <input
              id="executable-model-input-cost"
              type="number"
              min={0}
              max={10000}
              step="0.0001"
              value={inputCostPerMillionUsdText}
              onChange={(event) => {
                setInputCostPerMillionUsdText(event.target.value);
                setErrors((current) => ({ ...current, inputCostPerMillionUsd: "" }));
              }}
              placeholder="e.g. 0.40"
              aria-invalid={errors.inputCostPerMillionUsd ? true : undefined}
              className={`bomi-input bomi-focus-ring mt-1 ${errors.inputCostPerMillionUsd ? "border-red-600" : ""}`}
            />
            <FieldError
              id="executable-model-input-cost-error"
              message={errors.inputCostPerMillionUsd}
            />
          </div>
          <div>
            <FieldLabel htmlFor="executable-model-output-cost">
              Output cost per 1M tokens (USD)
            </FieldLabel>
            <input
              id="executable-model-output-cost"
              type="number"
              min={0}
              max={10000}
              step="0.0001"
              value={outputCostPerMillionUsdText}
              onChange={(event) => {
                setOutputCostPerMillionUsdText(event.target.value);
                setErrors((current) => ({ ...current, outputCostPerMillionUsd: "" }));
              }}
              placeholder="e.g. 1.60"
              aria-invalid={errors.outputCostPerMillionUsd ? true : undefined}
              className={`bomi-input bomi-focus-ring mt-1 ${errors.outputCostPerMillionUsd ? "border-red-600" : ""}`}
            />
            <FieldError
              id="executable-model-output-cost-error"
              message={errors.outputCostPerMillionUsd}
            />
          </div>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
          Enter 0 only when a price is genuinely zero or unknown. Estimates are labelled as
          estimates and never replace provider-reported cost.
        </p>
      </FormSection>

      <FormAlert message={validationBanner} testId="form-executable-model-validation" />
      <FormAlert message={serverError} testId="form-executable-model-error" />
      <FormActions
        onCancel={onCancel}
        submitLabel="Add executable model"
        pendingLabel="Adding…"
        loading={loading}
        submitDisabled={!canSubmit}
        testId="form-executable-model"
      />
    </form>
  );
}

function ExecutableModelEditForm({
  model,
  onCancel,
  onSuccess,
}: {
  model: JsonRecord;
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const modelId = String(model.id ?? "");
  const [displayName, setDisplayName] = useState(String(model.displayName ?? ""));
  const [capabilities, setCapabilities] = useState<string[]>(
    Array.isArray(model.capabilities) ? model.capabilities.map((entry) => String(entry)) : [],
  );
  const contextWindowTokensText = String(model.contextWindowTokens ?? "");
  const maxOutputTokensText = String(model.maxOutputTokens ?? "");
  const inputCostPerMillionUsdText = String(model.inputCostPerMillionUsd ?? "");
  const outputCostPerMillionUsdText = String(model.outputCostPerMillionUsd ?? "");
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);

  const formValues = useMemo(
    () => ({
      scopeType: String(model.scopeType ?? ""),
      scopeId: String(model.scopeId ?? ""),
      connectionId: String(model.connectionId ?? ""),
      modelKey: String(model.modelKey ?? ""),
      displayName,
      capabilities,
      contextWindowTokensText,
      maxOutputTokensText,
      inputCostPerMillionUsdText,
      outputCostPerMillionUsdText,
    }),
    [
      model.scopeType,
      model.scopeId,
      model.connectionId,
      model.modelKey,
      displayName,
      capabilities,
      contextWindowTokensText,
      maxOutputTokensText,
      inputCostPerMillionUsdText,
      outputCostPerMillionUsdText,
    ],
  );
  const canSubmit = executableModelFormIsComplete(formValues, { hasActiveConnection: true });

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setServerError("");
    const fieldErrors = validateExecutableModelForm(formValues);
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) return;
    setLoading(true);
    const result = await patchBomiJson(
      `/api/bomi/ai/executable-models/${modelId}`,
      buildExecutableModelUpdatePayload(formValues),
    );
    setLoading(false);
    if (!result.ok) {
      setServerError(friendlyInfrastructureError(result.status, result.body));
      return;
    }
    onSuccess(`Executable model “${displayName.trim()}” updated.`);
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mt-3 space-y-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-3.5"
      data-testid="form-edit-executable-model"
    >
      <p className="text-xs text-[var(--bomi-text-muted)]">
        Provider id{" "}
        <span className="font-mono text-[var(--bomi-ink)]">{String(model.modelKey ?? "")}</span> cannot
        be changed here. Update the connection allowlist if routing must change.
      </p>
      <div>
        <FieldLabel htmlFor={`edit-model-name-${modelId}`}>Display name</FieldLabel>
        <input
          id={`edit-model-name-${modelId}`}
          type="text"
          value={displayName}
          onChange={(event) => {
            setDisplayName(event.target.value);
            setErrors((current) => ({ ...current, displayName: "" }));
          }}
          maxLength={200}
          className={`bomi-input bomi-focus-ring mt-1 ${errors.displayName ? "border-red-600" : ""}`}
        />
        <FieldError id={`edit-model-name-error-${modelId}`} message={errors.displayName} />
      </div>
      <fieldset>
        <legend className="text-sm font-medium text-[var(--bomi-ink)]">Capabilities</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {CAPABILITY_OPTIONS.map((option) => (
            <label key={option.value} className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={capabilities.includes(option.value)}
                onChange={(event) => {
                  setCapabilities((current) =>
                    event.target.checked
                      ? [...current, option.value]
                      : current.filter((entry) => entry !== option.value),
                  );
                  setErrors((current) => ({ ...current, capabilities: "" }));
                }}
                className="mt-0.5 h-4 w-4"
              />
              <span className="font-medium text-[var(--bomi-ink)]">{option.label}</span>
            </label>
          ))}
        </div>
        <FieldError id={`edit-model-cap-error-${modelId}`} message={errors.capabilities} />
      </fieldset>
      <FormAlert message={serverError} testId="form-edit-executable-model-error" />
      <FormActions
        onCancel={onCancel}
        submitLabel="Save model"
        pendingLabel="Saving…"
        loading={loading}
        submitDisabled={!canSubmit}
        testId="form-edit-executable-model"
      />
    </form>
  );
}

function ExecutableModelsCard({
  allowedNodes,
  connectionsResult,
  modelsResult,
  onSuccess,
}: {
  allowedNodes: readonly NodeChoice[];
  connectionsResult: ApiResult<JsonRecord[]>;
  modelsResult: ApiResult<JsonRecord[]>;
  onSuccess: (message: string) => void;
}) {
  const timeDisplay = useBusinessTimeDisplay();
  const [open, setOpen] = useState(false);
  const [archiveLoadingId, setArchiveLoadingId] = useState("");
  const [archiveError, setArchiveError] = useState("");
  const [editingId, setEditingId] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const connections = rowsOf(connectionsResult);
  const models = rowsOf(modelsResult);
  const activeModels = useMemo(
    () => models.filter((row) => String(row.status ?? "") === "active"),
    [models],
  );
  const archivedModels = useMemo(
    () => models.filter((row) => String(row.status ?? "") === "archived"),
    [models],
  );
  const visibleModels = showArchived ? archivedModels : activeModels;
  const canManage = allowedNodes.length > 0;

  async function archiveModel(modelId: string, label: string) {
    if (archiveLoadingId) return;
    const confirmed = window.confirm(
      `Archive “${label}”? Task runs will no longer be able to use this executable model. You can register it again later if the id is still on the connection allowlist.`,
    );
    if (!confirmed) return;
    setArchiveLoadingId(modelId);
    setArchiveError("");
    const response = await postBomiJson(`/api/bomi/ai/executable-models/${modelId}/archive`, {});
    setArchiveLoadingId("");
    if (!response.ok) {
      setArchiveError(friendlyInfrastructureError(response.status, response.body));
      return;
    }
    onSuccess(`Executable model “${label}” archived. It will not appear for new task runs.`);
  }

  return (
    <WorkspaceCard
      id="executable-models"
      title="Executable models"
      description="Allowlisted models on active provider connections, with explicit capabilities and pricing. These are the only routes task runs can use; model labels above remain reference labels and never execute."
      count={
        modelsResult.ok
          ? showArchived
            ? `${archivedModels.length} archived`
            : `${activeModels.length} active`
          : undefined
      }
      action={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {archivedModels.length > 0 || showArchived ? (
            <button
              type="button"
              className="bomi-btn-secondary bomi-focus-ring text-sm font-semibold"
              aria-pressed={showArchived}
              data-testid="toggle-archived-executable-models"
              onClick={() => {
                setShowArchived((value) => !value);
                setEditingId("");
                setOpen(false);
              }}
            >
              {showArchived ? "Back to active" : `Archived (${archivedModels.length})`}
            </button>
          ) : null}
          {canManage ? (
            <ToggleButton
              open={open}
              label="Add executable model"
              controls="executable-model-form"
              testId="open-add-executable-model"
              onClick={() => setOpen((value) => !value)}
            />
          ) : (
            <ReadOnlyBadge>View only</ReadOnlyBadge>
          )}
        </div>
      }
    >
      {open && canManage ? (
        <div id="executable-model-form">
          <ExecutableModelForm
            allowedNodes={allowedNodes}
            connections={connections}
            onCancel={() => setOpen(false)}
            onSuccess={(message) => {
              setOpen(false);
              onSuccess(message);
            }}
          />
        </div>
      ) : null}

      {!canManage ? (
        <p className="mt-2 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
          You do not have permission to manage provider connections and executable models
          (ai.manage_providers) at any organisational level you can access.
        </p>
      ) : null}

      {!modelsResult.ok ? (
        <Unavailable result={modelsResult} label="executable-models" />
      ) : models.length === 0 ? (
        <div
          className="mt-4 rounded-[var(--bomi-radius-md)] border border-dashed border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-4 py-6 text-center"
          data-testid="executable-models-empty"
        >
          <p className="text-sm leading-relaxed text-[var(--bomi-text-muted)]">
            No executable models are registered at the levels you can view yet.
            {canManage ? " Add a provider connection first, then add its executable model." : ""}
          </p>
        </div>
      ) : visibleModels.length === 0 ? (
        <div
          className="mt-4 rounded-[var(--bomi-radius-md)] border border-dashed border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-4 py-6 text-center"
          data-testid="executable-models-empty-archived"
        >
          <p className="text-sm leading-relaxed text-[var(--bomi-text-muted)]">
            {showArchived
              ? "No archived executable models at the levels you can view."
              : "No active executable models. Open Archived above to see models you have retired."}
          </p>
        </div>
      ) : (
        <>
          <FormAlert message={archiveError} testId="executable-models-archive-error" />
          <ul className="mt-4 space-y-3" data-testid="executable-models-list">
          {visibleModels.map((row, index) => {
            const id = String(row.id ?? `executable-model-${index}`);
            const active = String(row.status ?? "") === "active";
            const displayLabel = String(row.displayName ?? row.modelKey ?? "Executable model");
            const canManageRow = hasNodeScope(allowedNodes, row.scopeType, row.scopeId);
            return (
              <li
                key={id}
                data-testid="executable-model-item"
                className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--bomi-ink)]">
                      {displayLabel}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">
                      <span className="font-mono">{String(row.modelKey ?? "")}</span> ·{" "}
                      {String(row.connectionName ?? "Connection")} · {providerKeyLabel(row.providerKey)}{" "}
                      · {ownershipLabel(row.ownership)}
                    </p>
                  </div>
                  <StatusPill tone={active ? "good" : "muted"}>
                    {modelStatusLabel(row.status)}
                  </StatusPill>
                </div>
                <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-3">
                  <div>
                    <dt className="font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                      Applies at
                    </dt>
                    <dd className="mt-0.5 text-sm text-[var(--bomi-ink)]">
                      {scopeLabel(allowedNodes, row.scopeType, row.scopeId)}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                      Capabilities and limits
                    </dt>
                    <dd className="mt-0.5 text-sm text-[var(--bomi-ink)]">
                      {modelSummaryLine(row)}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                      Unit prices
                    </dt>
                    <dd className="mt-0.5 text-sm text-[var(--bomi-ink)]">
                      Input {formatCostRate(row.inputCostPerMillionUsd)} · output{" "}
                      {formatCostRate(row.outputCostPerMillionUsd)}
                    </dd>
                    <dd className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">
                      Added {formatDateTimeWithDisplay(row.createdAt, timeDisplay)}
                    </dd>
                  </div>
                </dl>
                {canManage && canManageRow && active ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="bomi-btn-secondary bomi-focus-ring text-xs font-semibold"
                      aria-expanded={editingId === id}
                      onClick={() => {
                        setEditingId((current) => (current === id ? "" : id));
                        setOpen(false);
                      }}
                      data-testid="edit-executable-model"
                    >
                      {editingId === id ? "Close edit" : "Edit model"}
                    </button>
                    <button
                      type="button"
                      className="bomi-btn-secondary bomi-focus-ring text-xs font-semibold"
                      disabled={archiveLoadingId === id}
                      onClick={() => void archiveModel(id, displayLabel)}
                      data-testid="archive-executable-model"
                    >
                      {archiveLoadingId === id ? "Archiving…" : "Archive model"}
                    </button>
                  </div>
                ) : null}
                {canManage && canManageRow && active && editingId === id ? (
                  <ExecutableModelEditForm
                    model={row}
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
        </>
      )}
    </WorkspaceCard>
  );
}

/* -------------------------------------------------------------------------- */
/* Task runs and usage                                                        */
/* -------------------------------------------------------------------------- */

function TaskRunForm({
  allowedNodes,
  models,
  catalogue,
  permissions,
  defaultModels,
  initialTaskKey,
  initialScopeType,
  initialScopeId,
  onCancel,
  onSuccess,
}: {
  allowedNodes: readonly NodeChoice[];
  models: readonly JsonRecord[];
  catalogue: readonly JsonRecord[];
  permissions: readonly EffectivePermission[];
  defaultModels?: readonly JsonRecord[];
  initialTaskKey?: string;
  initialScopeType?: string;
  initialScopeId?: string;
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const requestedNode = allowedNodes.find(
    (node) => node.scopeType === initialScopeType && node.id === initialScopeId,
  );
  const initial = requestedNode
    ? { scopeType: requestedNode.scopeType as string, scopeId: requestedNode.id }
    : emptyDefaults(allowedNodes);
  const [scopeType, setScopeType] = useState<string>(initial.scopeType);
  const [scopeId, setScopeId] = useState(initial.scopeId);
  const [taskKey, setTaskKey] = useState(initialTaskKey || "inventory");
  const [modelId, setModelId] = useState("");
  const [periodDaysText, setPeriodDaysText] = useState("30");
  const [maxRecordsText, setMaxRecordsText] = useState("25");
  const [focus, setFocus] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey);
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);
  const submitting = useRef(false);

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
    const preferred = (defaultModels ?? []).find(
      (row) => String(row.scopeType ?? "") === scopeType && String(row.scopeId ?? "") === scopeId,
    );
    const preferredId = preferred ? String(preferred.modelId ?? "") : "";
    if (preferredId && modelOptions.some((option) => option.id === preferredId)) {
      setModelId(preferredId);
      return;
    }
    setModelId(modelOptions.length === 1 ? (modelOptions[0]?.id ?? "") : "");
  }, [modelOptions, modelId, defaultModels, scopeType, scopeId]);

  useEffect(() => {
    setIdempotencyKey(newIdempotencyKey());
  }, [scopeType, scopeId, taskKey, modelId, periodDaysText, maxRecordsText, focus]);

  const selectedTask = taskOptions.find((option) => option.key === taskKey);
  const selectedModel = models.find((row) => String(row.id ?? "") === modelId);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || submitting.current) return;
    setServerError("");
    const values = {
      scopeType,
      scopeId,
      modelId,
      taskKey,
      periodDaysText,
      maxRecordsText,
      focus,
    };
    const fieldErrors = validateTaskRunForm(values, {
      allowedTaskKeys: taskOptions.map((option) => option.key),
    });
    if (modelId && !modelOptions.some((option) => option.id === modelId)) {
      fieldErrors.modelId =
        "Choose an active executable model at this level that supports structured output, analysis and citations.";
    }
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) return;
    submitting.current = true;
    setLoading(true);
    const result = await postBomiJson(
      "/api/bomi/ai/task-runs",
      buildTaskRunPayload(values, idempotencyKey),
    );
    if (!result.ok) {
      submitting.current = false;
      setServerError(friendlyInfrastructureError(result.status, result.body));
      setLoading(false);
      return;
    }
    setLoading(false);
    const data =
      typeof result.data === "object" && result.data !== null
        ? (result.data as { created?: unknown; status?: unknown })
        : {};
    const alreadyExisted = data.created === false;
    onSuccess(
      alreadyExisted
        ? `This task request already existed (${taskRunStatusLabel(data.status)}). No duplicate run was created.`
        : `Task run queued for ${selectedTask?.label ?? taskKeyLabel(taskKey)} using ${
            selectedModel ? optionLabelForModel(selectedModel) : "the selected model"
          }. No operational record has changed.`,
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mt-4 space-y-4 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4 sm:p-5"
      data-testid="form-task-run"
      aria-label="Queue analysis task"
    >
      <div>
        <h3 className="text-base font-semibold text-[var(--bomi-ink)]">Queue an analysis task</h3>
        <p className="mt-1 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
          BOMI will read only authorised, minimised records at the selected node for this task. The
          AI output is labelled AI-generated advice, requires human review, and is never applied to
          operational records automatically.
        </p>
      </div>

      <IntelligenceScopeFieldset
        idPrefix="task-run"
        nodes={allowedNodes}
        scopeType={scopeType as never}
        scopeId={scopeId}
        onChange={(next) => {
          setScopeType(next.scopeType);
          setScopeId(next.scopeId);
          setModelId("");
          setErrors((current) => ({ ...current, scope: "", modelId: "", taskKey: "" }));
        }}
        error={errors.scope}
      />

      <FormSection
        title="Task and model"
        description="Choose the reusable task and an active executable model registered at the same level. Only task-relevant authorised records are supplied."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="task-run-task-key">Analysis task</FieldLabel>
            <FieldHelp id="task-run-task-key-help">
              {taskOptions.length === 0
                ? "No analysis task is available for this organisational level with your current module read permissions."
                : selectedTask?.description || "Reusable analysis task available at this level."}
            </FieldHelp>
            <select
              id="task-run-task-key"
              value={taskKey}
              onChange={(event) => {
                setTaskKey(event.target.value);
                setErrors((current) => ({ ...current, taskKey: "" }));
              }}
              aria-invalid={errors.taskKey ? true : undefined}
              aria-describedby={describedBy(
                "task-run-task-key-help",
                errors.taskKey && "task-run-task-key-error",
              )}
              className={`bomi-input bomi-focus-ring mt-1 ${errors.taskKey ? "border-red-600" : ""}`}
            >
              {taskOptions.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
            <FieldError id="task-run-task-key-error" message={errors.taskKey} />
          </div>
          <div>
            <SearchableChoice
              id="task-run-model"
              label="Executable model"
              value={modelId}
              options={modelOptions}
              onChange={(next) => {
                setModelId(next);
                setErrors((current) => ({ ...current, modelId: "" }));
              }}
              help={
                modelOptions.length > 0
                  ? "Only active models at this exact level with structured output, analysis and citation capability appear."
                  : "No compatible executable model is active at this level yet. Add a provider connection and executable model at this level first."
              }
              placeholder="Search executable models…"
              emptyMessage="No compatible executable model is available at this level."
              error={errors.modelId}
              testId="task-run-model-picker"
            />
          </div>
        </div>
      </FormSection>

      <FormSection
        title="Scope of supplied records"
        description="Bounds limit how many authorised records are minimised and supplied. Fewer records can be supplied when permissions or available data are narrower."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="task-run-period">Period (days)</FieldLabel>
            <FieldHelp id="task-run-period-help">
              How far back windowed records are read, between 1 and 365 days.
            </FieldHelp>
            <input
              id="task-run-period"
              type="number"
              min={1}
              max={365}
              value={periodDaysText}
              onChange={(event) => {
                setPeriodDaysText(event.target.value);
                setErrors((current) => ({ ...current, periodDays: "" }));
              }}
              aria-invalid={errors.periodDays ? true : undefined}
              aria-describedby={describedBy(
                "task-run-period-help",
                errors.periodDays && "task-run-period-error",
              )}
              className={`bomi-input bomi-focus-ring mt-1 ${errors.periodDays ? "border-red-600" : ""}`}
            />
            <FieldError id="task-run-period-error" message={errors.periodDays} />
          </div>
          <div>
            <FieldLabel htmlFor="task-run-max-records">Maximum records</FieldLabel>
            <FieldHelp id="task-run-max-records-help">
              Maximum minimised records supplied to the model, between 1 and 50.
            </FieldHelp>
            <input
              id="task-run-max-records"
              type="number"
              min={1}
              max={50}
              value={maxRecordsText}
              onChange={(event) => {
                setMaxRecordsText(event.target.value);
                setErrors((current) => ({ ...current, maxRecords: "" }));
              }}
              aria-invalid={errors.maxRecords ? true : undefined}
              aria-describedby={describedBy(
                "task-run-max-records-help",
                errors.maxRecords && "task-run-max-records-error",
              )}
              className={`bomi-input bomi-focus-ring mt-1 ${errors.maxRecords ? "border-red-600" : ""}`}
            />
            <FieldError id="task-run-max-records-error" message={errors.maxRecords} />
          </div>
        </div>
        <div className="mt-4">
          <FieldLabel htmlFor="task-run-focus" required={false}>
            Focus for this review
          </FieldLabel>
          <FieldHelp id="task-run-focus-help">
            Optional plain-language focus, for example “dry store stock”. Do not include secrets,
            personal data or instructions to change records; supplied records remain untrusted data.
          </FieldHelp>
          <textarea
            id="task-run-focus"
            value={focus}
            onChange={(event) => {
              setFocus(event.target.value);
              setErrors((current) => ({ ...current, focus: "" }));
            }}
            rows={2}
            maxLength={1000}
            aria-invalid={errors.focus ? true : undefined}
            aria-describedby={describedBy(
              "task-run-focus-help",
              errors.focus && "task-run-focus-error",
            )}
            className={`bomi-input bomi-focus-ring mt-1 ${errors.focus ? "border-red-600" : ""}`}
          />
          <FieldError id="task-run-focus-error" message={errors.focus} />
        </div>
      </FormSection>

      <FormAlert message={serverError} testId="form-task-run-error" />
      <FormActions
        onCancel={onCancel}
        submitLabel="Queue analysis task"
        pendingLabel="Queuing…"
        loading={loading}
        testId="form-task-run"
      />
    </form>
  );
}

function OutputBlock({ output }: { output: unknown }) {
  if (typeof output !== "object" || output === null || Array.isArray(output)) {
    return (
      <p className="mt-2 text-sm text-[var(--bomi-text-muted)]">
        No structured output is recorded.
      </p>
    );
  }
  const record = output as {
    summary?: unknown;
    observations?: unknown;
    inferences?: unknown;
    recommendations?: unknown;
    assumptions?: unknown;
    uncertainty?: unknown;
    limitations?: unknown;
  };
  const arrays = (value: unknown): Array<Record<string, unknown>> =>
    Array.isArray(value)
      ? value.filter(
          (entry): entry is Record<string, unknown> =>
            typeof entry === "object" && entry !== null && !Array.isArray(entry),
        )
      : [];
  const strings = (value: unknown): string[] =>
    Array.isArray(value) ? value.map((entry) => String(entry)).filter(Boolean) : [];
  const observations = arrays(record.observations);
  const inferences = arrays(record.inferences);
  const recommendations = arrays(record.recommendations);
  const assumptions = strings(record.assumptions);
  const limitations = strings(record.limitations);

  function citationSummary(entry: Record<string, unknown>) {
    const count = Array.isArray(entry.citationIds) ? entry.citationIds.length : 0;
    return count > 0
      ? `Cites ${count} supplied record${count === 1 ? "" : "s"}`
      : "Citation missing";
  }

  return (
    <div className="mt-3 space-y-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-3 text-sm">
      <div>
        <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
          AI-generated summary
        </h4>
        <p className="mt-1 leading-relaxed text-[var(--bomi-text)]">
          {String(record.summary ?? "") || "No summary recorded."}
        </p>
      </div>
      {observations.length > 0 ? (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
            Observations cited to supplied records
          </h4>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {observations.map((entry, index) => (
              <li key={index}>
                {String(entry.text ?? "")}{" "}
                <span className="text-xs text-[var(--bomi-text-muted)]">
                  ({citationSummary(entry)})
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {inferences.length > 0 ? (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
            Inferences — interpretations, not facts
          </h4>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {inferences.map((entry, index) => (
              <li key={index}>
                {String(entry.text ?? "")}{" "}
                <span className="text-xs text-[var(--bomi-text-muted)]">
                  ({String(entry.confidence ?? "unspecified")} confidence · {citationSummary(entry)}
                  )
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {recommendations.length > 0 ? (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
            Recommendations — advisory, require human approval
          </h4>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {recommendations.map((entry, index) => (
              <li key={index}>
                {String(entry.text ?? "")}{" "}
                <span className="text-xs text-[var(--bomi-text-muted)]">
                  ({citationSummary(entry)})
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <dl className="grid gap-2 sm:grid-cols-3">
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
            Assumptions
          </dt>
          <dd className="mt-1 whitespace-pre-wrap">
            {assumptions.length > 0 ? assumptions.join(" · ") : "None recorded."}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
            Uncertainty
          </dt>
          <dd className="mt-1 whitespace-pre-wrap">
            {String(record.uncertainty ?? "") || "Not recorded."}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
            Limitations
          </dt>
          <dd className="mt-1 whitespace-pre-wrap">
            {limitations.length > 0 ? limitations.join(" · ") : "Not recorded."}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function TaskReviewForm({
  runId,
  onCancel,
  onSuccess,
}: {
  runId: string;
  onCancel: () => void;
  onSuccess: (message: string) => void;
}) {
  const [decision, setDecision] = useState("accepted");
  const [conclusion, setConclusion] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setServerError("");
    const fieldErrors = validateTaskReviewForm({ decision, conclusion });
    setErrors(fieldErrors);
    if (Object.keys(fieldErrors).length > 0) return;
    setLoading(true);
    const result = await postBomiJson(`/api/bomi/ai/task-runs/${runId}/review`, {
      decision,
      conclusion: conclusion.trim(),
    });
    setLoading(false);
    if (!result.ok) {
      setServerError(friendlyInfrastructureError(result.status, result.body));
      return;
    }
    onSuccess(
      `Human review recorded (${reviewDecisionLabel(decision)}). The run is now labelled human-reviewed AI, separate from human-entered records.`,
    );
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="mt-3 space-y-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-3"
      data-testid="form-task-review"
    >
      <div>
        <h4 className="text-sm font-semibold text-[var(--bomi-ink)]">Record human review</h4>
        <p className="mt-1 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
          A different person must review the AI output. The review records your conclusion; it does
          not change the AI output or any operational record.
        </p>
      </div>
      <div>
        <FieldLabel htmlFor={`task-review-decision-${runId}`}>Decision</FieldLabel>
        <select
          id={`task-review-decision-${runId}`}
          value={decision}
          onChange={(event) => {
            setDecision(event.target.value);
            setErrors((current) => ({ ...current, decision: "" }));
          }}
          className="bomi-input bomi-focus-ring mt-1"
        >
          {TASK_REVIEW_DECISIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <FieldError id={`task-review-decision-error-${runId}`} message={errors.decision} />
      </div>
      <div>
        <FieldLabel htmlFor={`task-review-conclusion-${runId}`}>Review conclusion</FieldLabel>
        <FieldHelp id={`task-review-conclusion-help-${runId}`}>
          Explain what you checked and any corrections a reader should apply.
        </FieldHelp>
        <textarea
          id={`task-review-conclusion-${runId}`}
          value={conclusion}
          onChange={(event) => {
            setConclusion(event.target.value);
            setErrors((current) => ({ ...current, conclusion: "" }));
          }}
          rows={3}
          maxLength={5000}
          aria-invalid={errors.conclusion ? true : undefined}
          aria-describedby={describedBy(
            `task-review-conclusion-help-${runId}`,
            errors.conclusion && `task-review-conclusion-error-${runId}`,
          )}
          className={`bomi-input bomi-focus-ring mt-1 ${errors.conclusion ? "border-red-600" : ""}`}
        />
        <FieldError id={`task-review-conclusion-error-${runId}`} message={errors.conclusion} />
      </div>
      <FormAlert message={serverError} testId="form-task-review-error" />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="bomi-btn-secondary bomi-focus-ring text-sm font-semibold disabled:opacity-60"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={loading}
          className="bomi-btn-primary bomi-focus-ring text-sm font-semibold disabled:opacity-60"
          data-testid="form-task-review-submit"
        >
          {loading ? "Recording review…" : "Record human review"}
        </button>
      </div>
    </form>
  );
}

function governanceHandoffError(status: number, body: unknown): string {
  const record =
    typeof body === "object" && body !== null
      ? (body as { code?: unknown; message?: unknown })
      : {};
  const message = typeof record.message === "string" ? record.message.trim() : "";
  if (status === 403 || status === 409 || status === 400) {
    if (message) return message;
  }
  return friendlyInfrastructureError(status, body);
}

function WorkflowHandoff({
  runId,
  run,
  detail,
  canSubmit,
  busyKey,
  error,
  onSend,
}: {
  runId: string;
  run: JsonRecord;
  detail: JsonRecord;
  canSubmit: boolean;
  busyKey: string;
  error: string;
  onSend: (findingIndex: number) => void;
}) {
  const timeDisplay = useBusinessTimeDisplay();
  const output =
    typeof detail.output === "object" && detail.output !== null && !Array.isArray(detail.output)
      ? (detail.output as Record<string, unknown>)
      : null;
  const recommendations = Array.isArray(output?.recommendations)
    ? (output?.recommendations as unknown[]).filter(
        (entry): entry is Record<string, unknown> =>
          typeof entry === "object" && entry !== null && !Array.isArray(entry),
      )
    : [];
  const links = Array.isArray(detail.workflowLinks)
    ? detail.workflowLinks.filter(
        (entry): entry is Record<string, unknown> =>
          typeof entry === "object" && entry !== null && !Array.isArray(entry),
      )
    : [];
  const review =
    typeof run.review === "object" && run.review !== null
      ? (run.review as Record<string, unknown>)
      : typeof detail.review === "object" && detail.review !== null
        ? (detail.review as Record<string, unknown>)
        : null;
  const decision = review ? String(review.decision ?? "") : "";
  const accepted = decision === "accepted" || decision === "accepted_with_changes";
  const succeeded = String(run.status ?? "") === "succeeded";
  if (recommendations.length === 0 && links.length === 0) return null;
  const linkedIndexes = new Set(links.map((link) => Number(link.findingIndex ?? -1)));

  return (
    <div
      className="mt-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-3.5"
      data-testid="workflow-handoff"
    >
      <h4 className="text-sm font-semibold text-[var(--bomi-ink)]">
        Human-approved workflow handoff
      </h4>
      <p className="mt-1 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
        A reviewed recommendation can be sent to Workflow as an ordinary submitted task. Workflow
        permissions and approvals still apply, and no inventory, order, payment or ledger record
        changes automatically.
      </p>
      {!accepted && succeeded ? (
        <p className="mt-2 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
          Record an accepted human review before sending a finding to Workflow.
        </p>
      ) : null}
      {!canSubmit && succeeded ? (
        <p className="mt-2 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
          You can view handoff status but you do not hold permission to send findings to Workflow at
          this level.
        </p>
      ) : null}
      {error ? (
        <div
          role="alert"
          data-testid="workflow-handoff-error"
          className="mt-2 rounded-[var(--bomi-radius-md)] border border-red-300 bg-red-50 px-3 py-2 text-xs leading-relaxed text-red-950"
        >
          {error}
        </div>
      ) : null}
      {recommendations.length > 0 ? (
        <ol className="mt-2 space-y-2">
          {recommendations.map((entry, index) => {
            const text = String(entry.text ?? "").trim() || "Recommendation";
            const linked = linkedIndexes.has(index);
            const link = links.find((item) => Number(item.findingIndex ?? -1) === index);
            const busy = busyKey === `${runId}:${index}`;
            return (
              <li
                key={index}
                className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-3 text-sm"
                data-testid="workflow-finding-item"
              >
                <p className="leading-relaxed text-[var(--bomi-text)]">{text}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {linked ? (
                    <>
                      <span
                        className="inline-flex rounded-full border border-[var(--bomi-good)]/50 bg-[color-mix(in_srgb,var(--bomi-good)_10%,var(--bomi-surface))] px-2.5 py-0.5 text-xs font-semibold text-[var(--bomi-ink)]"
                        data-testid="workflow-handoff-status"
                      >
                        Sent to Workflow
                      </span>
                      <a
                        href="/workflow"
                        className="bomi-focus-ring text-xs font-semibold text-[var(--bomi-copper)] underline-offset-2 hover:underline"
                        data-testid="workflow-link"
                      >
                        Open Workflow to track it
                      </a>
                      {link?.createdAt ? (
                        <span className="text-xs text-[var(--bomi-text-muted)]">
                          Sent {formatDateTimeWithDisplay(link.createdAt, timeDisplay)}
                        </span>
                      ) : null}
                    </>
                  ) : canSubmit && accepted && succeeded ? (
                    <button
                      type="button"
                      className="bomi-btn-secondary bomi-focus-ring text-xs font-semibold disabled:opacity-60"
                      disabled={busy}
                      onClick={() => onSend(index)}
                      data-testid="send-finding-to-workflow"
                    >
                      {busy ? "Sending…" : "Send finding to Workflow"}
                    </button>
                  ) : (
                    <span className="text-xs text-[var(--bomi-text-muted)]">
                      {accepted ? "Not sent to Workflow" : "Waiting for an accepted human review"}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}
      {links.length > 0 && recommendations.length === 0 ? (
        <ul className="mt-2 space-y-1.5" data-testid="workflow-links-list">
          {links.map((link, index) => (
            <li
              key={String(link.id ?? index)}
              className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-2.5 text-sm"
            >
              <span className="text-[var(--bomi-text)]">
                {String(link.findingText ?? "Finding")}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function TaskRunsCard({
  scopeNodes,
  taskNodes,
  reviewNodes,
  submitWorkflowNodes,
  permissions,
  modelsResult,
  catalogueResult,
  runsResult,
  defaultModelsResult,
  initialTaskKey,
  initialScopeType,
  initialScopeId,
  onSuccess,
}: {
  scopeNodes: readonly NodeChoice[];
  taskNodes: readonly NodeChoice[];
  reviewNodes: readonly NodeChoice[];
  submitWorkflowNodes: readonly NodeChoice[];
  permissions: readonly EffectivePermission[];
  modelsResult: ApiResult<JsonRecord[]>;
  catalogueResult: ApiResult<JsonRecord[]>;
  runsResult: ApiResult<JsonRecord[]>;
  defaultModelsResult?: ApiResult<JsonRecord[]>;
  initialTaskKey?: string;
  initialScopeType?: string;
  initialScopeId?: string;
  onSuccess: (message: string) => void;
}) {
  const timeDisplay = useBusinessTimeDisplay();
  const [open, setOpen] = useState(Boolean(initialTaskKey));
  const [expandedId, setExpandedId] = useState("");
  const [reviewId, setReviewId] = useState("");
  const [actionError, setActionError] = useState<{ runId: string; message: string } | null>(null);
  const [cancellingId, setCancellingId] = useState("");
  const [detailById, setDetailById] = useState<Record<string, JsonRecord>>({});
  const [detailLoadingId, setDetailLoadingId] = useState("");
  const [handoffError, setHandoffError] = useState("");
  const [handoffBusy, setHandoffBusy] = useState("");
  const models = rowsOf(modelsResult);
  const runs = rowsOf(runsResult);
  const catalogue = rowsOfCatalogue(catalogueResult);
  const defaultModels =
    defaultModelsResult && defaultModelsResult.ok ? defaultModelsResult.data : [];
  const canRun = taskNodes.length > 0;

  async function loadRunDetail(runId: string) {
    setDetailLoadingId(runId);
    try {
      const response = await fetch(`/api/bomi/ai/task-runs/${runId}`, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: { accept: "application/json" },
      });
      if (!response.ok) {
        setDetailById((current) => ({ ...current, [runId]: { __error: true } }));
        return;
      }
      const data = (await response.json()) as unknown;
      if (typeof data === "object" && data !== null) {
        setDetailById((current) => ({ ...current, [runId]: data as JsonRecord }));
      }
    } catch {
      setDetailById((current) => ({ ...current, [runId]: { __error: true } }));
    } finally {
      setDetailLoadingId("");
    }
  }

  async function sendFindingToWorkflow(runId: string, findingIndex: number) {
    if (handoffBusy) return;
    setHandoffError("");
    setHandoffBusy(`${runId}:${findingIndex}`);
    const response = await postBomiJson(`/api/bomi/ai/task-runs/${runId}/workflow`, {
      findingIndex,
    });
    setHandoffBusy("");
    if (!response.ok) {
      setHandoffError(governanceHandoffError(response.status, response.body));
      return;
    }
    await loadRunDetail(runId);
    onSuccess(
      "Finding sent to Workflow as an ordinary submitted task. A person with workflow responsibility must assign and approve it; no operational record has changed.",
    );
  }

  async function cancelRun(runId: string) {
    if (cancellingId) return;
    setCancellingId(runId);
    setActionError(null);
    const result = await postBomiJson(`/api/bomi/ai/task-runs/${runId}/cancel`, {});
    setCancellingId("");
    if (!result.ok) {
      setActionError({
        runId,
        message: friendlyInfrastructureError(result.status, result.body),
      });
      return;
    }
    const data =
      typeof result.data === "object" && result.data !== null
        ? (result.data as { status?: unknown })
        : {};
    onSuccess(
      data.status === "cancel_requested"
        ? "Cancellation requested. The worker will stop at the next safe point and keep any usage already incurred."
        : "Task run cancelled. No provider request will be made for it.",
    );
  }

  return (
    <WorkspaceCard
      id="analysis-tasks"
      title="Analysis tasks"
      description="Reusable provider-independent tasks that read only authorised, minimised records for the selected node. Runs are queued durably and processed by an operator-enabled server worker; the browser never contacts a provider or handles a credential."
      count={runsResult.ok ? `${runs.length} ${runs.length === 1 ? "run" : "runs"}` : undefined}
      action={
        canRun ? (
          <ToggleButton
            open={open}
            label="Queue analysis task"
            controls="task-run-form"
            testId="open-queue-task-run"
            onClick={() => setOpen((value) => !value)}
          />
        ) : (
          <ReadOnlyBadge>View only</ReadOnlyBadge>
        )
      }
    >
      <div className="mt-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-3.5 py-3 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
        <strong className="font-semibold text-[var(--bomi-ink)]">Provenance labels:</strong>{" "}
        AI-generated output is unverified advice produced from supplied records. Human-reviewed AI
        means a second person recorded a review decision; it remains distinct from human-entered
        records and never changes journals, stock, tasks or evidence. A server worker is disabled by
        default; queued runs wait until an operator enables it.
      </div>

      {open && canRun ? (
        <div id="task-run-form">
          <TaskRunForm
            allowedNodes={taskNodes}
            models={models}
            catalogue={catalogue}
            permissions={permissions}
            defaultModels={defaultModels}
            initialTaskKey={initialTaskKey}
            initialScopeType={initialScopeType}
            initialScopeId={initialScopeId}
            onCancel={() => setOpen(false)}
            onSuccess={(message) => {
              setOpen(false);
              onSuccess(message);
            }}
          />
        </div>
      ) : null}

      {!canRun ? (
        <p className="mt-2 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
          You do not have permission to run AI analysis tasks (ai.run_task) at any organisational
          level you can access.
        </p>
      ) : null}

      {!runsResult.ok ? (
        <Unavailable result={runsResult} label="task-runs" />
      ) : runs.length === 0 ? (
        <div
          className="mt-4 rounded-[var(--bomi-radius-md)] border border-dashed border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-4 py-6 text-center"
          data-testid="task-runs-empty"
        >
          <p className="text-sm leading-relaxed text-[var(--bomi-text-muted)]">
            No analysis task runs are visible at the levels you can view yet.
            {canRun ? " Use Queue analysis task above to request the first review." : ""}
          </p>
        </div>
      ) : (
        <ul className="mt-4 space-y-3" data-testid="task-runs-list">
          {runs.map((row, index) => {
            const id = String(row.id ?? `task-run-${index}`);
            const status = String(row.status ?? "queued");
            const reviewed = Boolean(row.review);
            const provenance = reviewed ? "human_reviewed_ai" : "ai_generated";
            const canCancelThis =
              (status === "queued" || status === "running") &&
              hasNodeScope(taskNodes, row.scopeType, row.scopeId);
            const canReviewThis =
              status === "succeeded" &&
              !reviewed &&
              hasNodeScope(reviewNodes, row.scopeType, row.scopeId);
            const review =
              typeof row.review === "object" && row.review !== null
                ? (row.review as Record<string, unknown>)
                : null;
            const parameters =
              typeof row.parameters === "object" && row.parameters !== null
                ? (row.parameters as Record<string, unknown>)
                : {};
            return (
              <li
                key={id}
                data-testid="task-run-item"
                className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--bomi-ink)]">
                      {taskKeyLabel(row.taskKey)}
                      <span className="font-normal text-[var(--bomi-text-muted)]">
                        {" "}
                        · {scopeLabel(scopeNodes, row.scopeType, row.scopeId)}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">
                      {String(row.modelDisplayName ?? row.modelKey ?? "Model not visible")}
                      {row.connectionName ? ` · ${String(row.connectionName)}` : ""}
                      {row.providerKey ? ` · ${providerKeyLabel(row.providerKey)}` : ""} · queued{" "}
                      {formatDateTimeWithDisplay(row.createdAt, timeDisplay)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <StatusPill tone={statusTone(status)}>{taskRunStatusLabel(status)}</StatusPill>
                    <StatusPill tone={reviewed ? "good" : "muted"}>
                      {provenanceLabel(provenance)}
                    </StatusPill>
                  </div>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
                  {provenanceExplanation(provenance)}
                </p>

                <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-4">
                  <div>
                    <dt className="font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                      Attempt
                    </dt>
                    <dd className="mt-0.5 text-sm text-[var(--bomi-ink)]">
                      {Number(row.attempt ?? 0)} of {Number(row.maxAttempts ?? 3)}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                      Tokens
                    </dt>
                    <dd className="mt-0.5 text-sm text-[var(--bomi-ink)]">
                      {formatTokenCount(row.inputTokens)} input ·{" "}
                      {formatTokenCount(row.outputTokens)} output
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                      Estimated cost
                    </dt>
                    <dd className="mt-0.5 text-sm text-[var(--bomi-ink)]">
                      {formatUsd(row.estimatedCostUsd)}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                      Provider-reported cost
                    </dt>
                    <dd className="mt-0.5 text-sm text-[var(--bomi-ink)]">
                      {formatUsd(row.providerReportedCostUsd)}
                    </dd>
                  </div>
                </dl>

                <p className="mt-2 text-xs text-[var(--bomi-text-muted)]">
                  Parameters: period {String(parameters.periodDays ?? 30)} days · max{" "}
                  {String(parameters.maxRecords ?? 25)} records
                  {typeof parameters.focus === "string" && parameters.focus
                    ? ` · focus “${String(parameters.focus)}”`
                    : ""}
                </p>

                {row.errorCode ? (
                  <p className="mt-2 rounded-[var(--bomi-radius-md)] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-950">
                    Recorded error: <span className="font-mono">{String(row.errorCode)}</span>
                    {row.errorRetryable === true
                      ? " — marked retryable; the worker may retry while attempts remain."
                      : ""}
                  </p>
                ) : null}

                {actionError?.runId === id ? (
                  <div
                    role="alert"
                    className="mt-2 rounded-[var(--bomi-radius-md)] border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-950"
                  >
                    {actionError.message}
                  </div>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="bomi-btn-secondary bomi-focus-ring text-xs font-semibold"
                    aria-expanded={expandedId === id}
                    onClick={() => {
                      const next = expandedId === id ? "" : id;
                      setExpandedId(next);
                      setHandoffError("");
                      if (next && !detailById[id]) void loadRunDetail(id);
                    }}
                    data-testid="toggle-task-run-output"
                  >
                    {expandedId === id
                      ? "Hide AI output and citations"
                      : "View AI output and citations"}
                  </button>
                  {canCancelThis ? (
                    <button
                      type="button"
                      className="bomi-btn-secondary bomi-focus-ring text-xs font-semibold disabled:opacity-60"
                      disabled={cancellingId === id}
                      onClick={() => void cancelRun(id)}
                      data-testid="cancel-task-run"
                    >
                      {cancellingId === id ? "Cancelling…" : "Cancel task run"}
                    </button>
                  ) : null}
                  {canReviewThis ? (
                    <button
                      type="button"
                      className="bomi-btn-secondary bomi-focus-ring text-xs font-semibold"
                      aria-expanded={reviewId === id}
                      onClick={() => {
                        setReviewId((current) => (current === id ? "" : id));
                        setActionError(null);
                      }}
                      data-testid="open-task-review"
                    >
                      {reviewId === id ? "Close review form" : "Record human review"}
                    </button>
                  ) : null}
                </div>

                {expandedId === id ? (
                  <div data-testid="task-run-detail">
                    <OutputBlock
                      output={
                        detailById[id] && !detailById[id].__error && detailById[id].output
                          ? detailById[id].output
                          : row.output
                      }
                    />
                    <p className="mt-2 text-xs text-[var(--bomi-text-muted)]">
                      {Number(row.citationCount ?? 0)} supplied record citation
                      {Number(row.citationCount ?? 0) === 1 ? "" : "s"} stored.{" "}
                      {row.providerRequestId
                        ? "A provider request reference was recorded; raw provider content is not displayed."
                        : "No provider request reference is recorded."}
                    </p>
                    {detailLoadingId === id && !detailById[id] ? (
                      <p className="mt-2 text-xs text-[var(--bomi-text-muted)]">
                        Loading run details and workflow links…
                      </p>
                    ) : null}
                    {detailById[id]?.__error ? (
                      <p className="mt-2 text-xs text-[var(--bomi-text-muted)]">
                        Run details could not be loaded. Close and reopen the output to try again.
                      </p>
                    ) : null}
                    {detailById[id] && !detailById[id].__error ? (
                      <WorkflowHandoff
                        runId={id}
                        run={row}
                        detail={detailById[id]}
                        canSubmit={hasNodeScope(submitWorkflowNodes, row.scopeType, row.scopeId)}
                        busyKey={handoffBusy}
                        error={handoffError}
                        onSend={(findingIndex) => void sendFindingToWorkflow(id, findingIndex)}
                      />
                    ) : null}
                  </div>
                ) : null}

                {review ? (
                  <div
                    className="mt-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-3 text-sm"
                    data-testid="task-run-review"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]">
                      Human-reviewed AI · {reviewDecisionLabel(review.decision)}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap leading-relaxed text-[var(--bomi-text)]">
                      {String(review.conclusion ?? "")}
                    </p>
                    <p className="mt-1 text-xs text-[var(--bomi-text-muted)]">
                      Reviewed {formatDateTimeWithDisplay(review.createdAt, timeDisplay)}. This
                      review does not change the AI output or operational records.
                    </p>
                  </div>
                ) : null}

                {reviewId === id && canReviewThis ? (
                  <TaskReviewForm
                    runId={id}
                    onCancel={() => setReviewId("")}
                    onSuccess={(message) => {
                      setReviewId("");
                      onSuccess(message);
                    }}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </WorkspaceCard>
  );
}

function UsageCard({
  result,
  nodes,
}: {
  result: ApiResult<JsonRecord[]>;
  nodes: readonly NodeChoice[];
}) {
  const usage = rowsOf(result);
  return (
    <WorkspaceCard
      id="ai-usage"
      title="Token usage and cost"
      description="Aggregated provider attempts for completed, failed and cancelled runs. Estimated cost uses the configured unit prices; provider-reported cost is shown separately when the provider returns it. Attempts that never reached a provider have no token cost."
      count={result.ok ? `${usage.length} ${usage.length === 1 ? "group" : "groups"}` : undefined}
      action={<ReadOnlyBadge>Read-only</ReadOnlyBadge>}
    >
      {!result.ok ? (
        <Unavailable result={result} label="ai-usage" />
      ) : usage.length === 0 ? (
        <div
          className="mt-4 rounded-[var(--bomi-radius-md)] border border-dashed border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-4 py-6 text-center"
          data-testid="ai-usage-empty"
        >
          <p className="text-sm leading-relaxed text-[var(--bomi-text-muted)]">
            No provider usage has been recorded at the levels you can view yet. Usage appears after
            the server worker has attempted a queued task run.
          </p>
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto" data-testid="ai-usage-list">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="sr-only">
              AI provider usage and estimated cost by task and model
            </caption>
            <thead>
              <tr className="bg-[color-mix(in_srgb,var(--bomi-paper)_50%,var(--bomi-surface-raised))]">
                {[
                  "Task",
                  "Model",
                  "Where",
                  "Attempts",
                  "Input tokens",
                  "Output tokens",
                  "Cached input",
                  "Estimated cost",
                  "Provider-reported cost",
                ].map((label) => (
                  <th
                    key={label}
                    scope="col"
                    className="border-b border-[var(--bomi-border)] px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]"
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {usage.map((row, index) => (
                <tr
                  key={`${String(row.taskKey ?? "task")}-${String(row.modelId ?? index)}`}
                  className="border-b border-[var(--bomi-border)] last:border-0 even:bg-[color-mix(in_srgb,var(--bomi-paper)_35%,transparent)]"
                >
                  <td className="px-3 py-2.5 align-top text-[var(--bomi-text)]">
                    {taskKeyLabel(row.taskKey)}
                  </td>
                  <td className="px-3 py-2.5 align-top text-[var(--bomi-text)]">
                    {String(row.modelDisplayName ?? row.modelKey ?? "Model not visible")}
                  </td>
                  <td className="px-3 py-2.5 align-top text-[var(--bomi-text)]">
                    {scopeLabel(nodes, row.scopeType, row.scopeId)}
                  </td>
                  <td className="px-3 py-2.5 align-top text-[var(--bomi-text)]">
                    {formatTokenCount(row.providerAttempts)}
                  </td>
                  <td className="px-3 py-2.5 align-top text-[var(--bomi-text)]">
                    {formatTokenCount(row.inputTokens)}
                  </td>
                  <td className="px-3 py-2.5 align-top text-[var(--bomi-text)]">
                    {formatTokenCount(row.outputTokens)}
                  </td>
                  <td className="px-3 py-2.5 align-top text-[var(--bomi-text)]">
                    {formatTokenCount(row.cachedInputTokens)}
                  </td>
                  <td className="px-3 py-2.5 align-top text-[var(--bomi-text)]">
                    {formatUsd(row.estimatedCostUsd)}
                  </td>
                  <td className="px-3 py-2.5 align-top text-[var(--bomi-text)]">
                    {formatUsd(row.providerReportedCostUsd)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </WorkspaceCard>
  );
}

export interface ProviderInfrastructureProps {
  nodes: readonly NodeChoice[];
  permissions: readonly EffectivePermission[];
  providerNodes: readonly NodeChoice[];
  taskNodes: readonly NodeChoice[];
  reviewNodes: readonly NodeChoice[];
  testProviderNodes?: readonly NodeChoice[];
  budgetNodes?: readonly NodeChoice[];
  scheduleNodes?: readonly NodeChoice[];
  submitWorkflowNodes?: readonly NodeChoice[];
  providerConnectionsResult: ApiResult<JsonRecord[]>;
  executableModelsResult: ApiResult<JsonRecord[]>;
  taskCatalogueResult: ApiResult<JsonRecord[]>;
  taskRunsResult: ApiResult<JsonRecord[]>;
  usageResult: ApiResult<JsonRecord[]>;
  providerTestsResult?: ApiResult<JsonRecord[]>;
  defaultModelsResult?: ApiResult<JsonRecord[]>;
  usageBudgetsResult?: ApiResult<JsonRecord[]>;
  schedulesResult?: ApiResult<JsonRecord[]>;
  initialTaskKey?: string;
  initialScopeType?: string;
  initialScopeId?: string;
  onSuccess: (message: string) => void;
  /** When set, show only AI task runs or only administration cards (providers, limits). */
  section?: "tasks" | "admin";
}

export function ProviderInfrastructureWorkspace({
  nodes,
  permissions,
  providerNodes,
  taskNodes,
  reviewNodes,
  testProviderNodes = [],
  budgetNodes = [],
  scheduleNodes = [],
  submitWorkflowNodes = [],
  providerConnectionsResult,
  executableModelsResult,
  taskCatalogueResult,
  taskRunsResult,
  usageResult,
  providerTestsResult = {
    ok: false,
    status: 403,
    code: "permission_denied",
    message: "Permission is not granted.",
  },
  defaultModelsResult = {
    ok: false,
    status: 403,
    code: "permission_denied",
    message: "Permission is not granted.",
  },
  usageBudgetsResult = {
    ok: false,
    status: 403,
    code: "permission_denied",
    message: "Permission is not granted.",
  },
  schedulesResult = {
    ok: false,
    status: 403,
    code: "permission_denied",
    message: "Permission is not granted.",
  },
  initialTaskKey,
  initialScopeType,
  initialScopeId,
  onSuccess,
  section,
}: ProviderInfrastructureProps) {
  const displayNodes = nodes.length > 0 ? nodes : taskNodes;
  const providerCheckNodes = useMemo(
    () => mergeNodeChoices(testProviderNodes, providerNodes),
    [testProviderNodes, providerNodes],
  );
  const showTasks = section !== "admin";
  const showAdmin = section !== "tasks";

  return (
    <div className="flex flex-col gap-5" data-testid="provider-infrastructure">
      {showTasks ? (
        <div className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-5 text-sm leading-relaxed text-[var(--bomi-text-muted)] shadow-[var(--bomi-shadow-sm)] sm:p-6">
          <h2 className="text-base font-semibold text-[var(--bomi-ink)]">AI analysis tasks</h2>
          <p className="mt-1 max-w-4xl">
            Queue a reusable analysis at your business or location. Output is generated by AI, cites
            only the records you allow, stays advisory until you review it, and never changes stock,
            finance or orders. An operator must enable the background worker before runs complete.
          </p>
        </div>
      ) : null}

      {showAdmin ? (
        <div className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-5 text-sm leading-relaxed text-[var(--bomi-text-muted)] shadow-[var(--bomi-shadow-sm)] sm:p-6">
          <h2 className="text-base font-semibold text-[var(--bomi-ink)]">Administration</h2>
          <p className="mt-1 max-w-4xl">
            Connect business-owned AI providers, confirm they respond, register models, set optional
            defaults, and control estimated monthly spend and recurring runs. Everyday analysis work
            happens on the <strong className="font-semibold text-[var(--bomi-ink)]">AI analysis</strong>{" "}
            tab.
          </p>
        </div>
      ) : null}

      {showAdmin ? (
        <>
          <ProviderConnectionsCard
            allowedNodes={providerNodes}
            result={providerConnectionsResult}
            onSuccess={onSuccess}
          />
          <ProviderChecksCard
            allowedNodes={providerCheckNodes}
            connectionsResult={providerConnectionsResult}
            result={providerTestsResult}
            modelsResult={executableModelsResult}
            onSuccess={onSuccess}
          />
          <ExecutableModelsCard
            allowedNodes={providerNodes}
            connectionsResult={providerConnectionsResult}
            modelsResult={executableModelsResult}
            onSuccess={onSuccess}
          />
          <DefaultModelsCard
            allowedNodes={providerNodes}
            connectionsResult={providerConnectionsResult}
            result={defaultModelsResult}
            modelsResult={executableModelsResult}
            onSuccess={onSuccess}
          />
          <UsageCard result={usageResult} nodes={displayNodes} />
          <UsageBudgetsCard
            allowedNodes={budgetNodes}
            result={usageBudgetsResult}
            nodes={displayNodes}
            onSuccess={onSuccess}
          />
          <SchedulesCard
            manageNodes={scheduleNodes}
            runNodes={taskNodes}
            permissions={permissions}
            nodes={displayNodes}
            result={schedulesResult}
            catalogueResult={taskCatalogueResult}
            modelsResult={executableModelsResult}
            onSuccess={onSuccess}
          />
        </>
      ) : null}

      {showTasks ? (
        <TaskRunsCard
          scopeNodes={displayNodes}
          taskNodes={taskNodes}
          reviewNodes={reviewNodes}
          submitWorkflowNodes={submitWorkflowNodes}
          permissions={permissions}
          modelsResult={executableModelsResult}
          catalogueResult={taskCatalogueResult}
          runsResult={taskRunsResult}
          defaultModelsResult={defaultModelsResult}
          initialTaskKey={initialTaskKey}
          initialScopeType={initialScopeType}
          initialScopeId={initialScopeId}
          onSuccess={onSuccess}
        />
      ) : null}
    </div>
  );
}
