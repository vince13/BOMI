"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  buildScopedRequestFields,
  SCOPE_LEVEL_GUIDE,
  type FormScopeType,
} from "../lib/api-form-scope";
import {
  computeApiFormCanSubmit,
  duplicateNameMessage,
  fieldValuesFromDefaults,
  type UniqueNameRule,
} from "../lib/api-form-validation";
import { EntityPicker } from "./EntityPicker";
import { ScopeLevelGuideDetails } from "./ScopeLevelGuideDetails";
import { RemoteEntityPicker } from "./RemoteEntityPicker";
import type { EntityOption } from "../lib/entity-options";
import type { NodeChoice } from "../lib/organisation.server";
import { useToast } from "./ToastProvider";
export type FieldType =
  "text" | "number" | "uuid" | "select" | "textarea" | "email" | "entity" | "remoteEntity";
export type RemoteEntityListKind =
  | "procurement-suppliers"
  | "inventory-items"
  | "inventory-locations"
  | "finance-ledger-accounts"
  | "fb-products"
  | "fb-menus"
  | "fb-service-orders"
  | "hosp-room-categories"
  | "hosp-rooms"
  | "hosp-guests"
  | "hosp-reservations"
  | "hosp-stays"
  | "cons-projects"
  | "cons-wbs-nodes"
  | "cons-work-packages"
  | "cons-activities"
  | "cons-boq-versions"
  | "cons-project-budgets"
  | "procurement-orders"
  | "procurement-receipts"
  | "workflow-tasks"
  | "finance-invoices";
export interface Field {
  name: string;
  label: string;
  type?: FieldType;
  required?: boolean;
  placeholder?: string;
  options?: readonly string[];
  /** Value/label pairs for selects (preferred over `options` when labels differ from values). */
  selectOptions?: readonly { value: string; label: string }[];
  entityOptions?: readonly EntityOption[];
  remoteListKind?: RemoteEntityListKind;
  help?: string;
  defaultValue?: string;
  min?: string;
  max?: string;
  step?: string;
}
interface Props {
  title: string;
  description?: string;
  endpoint: string;
  permission?: string;
  nodes?: readonly NodeChoice[];
  scope?: boolean;
  fields: readonly Field[];
  submitLabel?: string;
  hidden?: Record<string, string>;
  method?: "POST" | "PATCH";
  testId?: string;
  endpointField?: string;
  endpointToken?: string;
  /** When true, POST may use approved tenant-wide onboarding scope (scopeType tenant, no scopeId). */
  allowTenantScope?: boolean;
  /** Browser confirm dialog before submitting (stock-changing actions). */
  confirmBeforeSubmit?: string;
  uniqueNames?: readonly UniqueNameRule[];
  /** When false, primary button stays disabled even if fields validate. */
  submitGateEnabled?: boolean;
  submitGateReason?: string;
}
export function ApiForm({
  title,
  description,
  endpoint,
  nodes = [],
  scope = true,
  allowTenantScope = false,
  fields,
  submitLabel = "Save",
  hidden = {},
  method = "POST",
  testId,
  endpointField,
  endpointToken = "{taskId}",
  confirmBeforeSubmit,
  uniqueNames,
  submitGateEnabled = true,
  submitGateReason,
}: Props) {
  const router = useRouter();
  const toast = useToast();
  const initialScopeType: FormScopeType =
    nodes.length === 0 && allowTenantScope ? "tenant" : (nodes[0]?.scopeType ?? "business");
  const [scopeType, setScopeType] = useState<FormScopeType>(initialScopeType);
  const [scopeId, setScopeId] = useState(nodes[0]?.id ?? "");
  const [fieldValues, setFieldValues] = useState<Record<string, string>>(() =>
    fieldValuesFromDefaults(fields),
  );
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const setFieldValue = (name: string, value: string) => {
    setFieldValues((current) => ({ ...current, [name]: value }));
  };

  const duplicateHint = useMemo(() => {
    for (const rule of uniqueNames ?? []) {
      const field = fields.find((item) => item.name === rule.field);
      const value = fieldValues[rule.field] ?? "";
      const message = duplicateNameMessage(
        field?.label ?? rule.field,
        scopeType,
        scopeId,
        rule.existing,
        value,
      );
      if (message) return message;
    }
    return null;
  }, [uniqueNames, fields, fieldValues, scopeType, scopeId]);

  const canSubmit =
    submitGateEnabled &&
    computeApiFormCanSubmit({
      loading,
      scope,
      scopeType,
      scopeId,
      nodeCount: nodes.length,
      allowTenantScope,
      fields,
      fieldValues,
      uniqueNames,
    });
  const selectedNode =
    scopeType === "tenant"
      ? undefined
      : nodes.find((node) => node.scopeType === scopeType && node.id === scopeId);
  const scopedNodes =
    scopeType === "tenant" ? [] : nodes.filter((node) => node.scopeType === scopeType);
  const scopeTypeOptions: FormScopeType[] = [
    ...(allowTenantScope ? (["tenant"] as const) : []),
    ...[...new Set(nodes.map((node) => node.scopeType))],
  ];
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirmBeforeSubmit && typeof window !== "undefined" && !window.confirm(confirmBeforeSubmit)) {
      return;
    }
    setLoading(true);
    setError("");
    setMessage("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const body: Record<string, string> = { ...hidden };
    for (const field of fields) {
      const value = data.get(field.name);
      if (endpointField === field.name) {
        if (typeof value !== "string" || !value.trim()) {
          setError(`${field.label} is required.`);
          setLoading(false);
          return;
        }
        continue;
      }
      if (typeof value === "string" && value.trim() !== "") body[field.name] = value.trim();
      else if (field.required) {
        setError(`${field.label} is required.`);
        setLoading(false);
        return;
      }
    }
    if (scope) {
      const scoped = buildScopedRequestFields(scope, scopeType, scopeId, allowTenantScope);
      if (!scoped.ok) {
        setError(scoped.message);
        setLoading(false);
        return;
      }
      Object.assign(body, scoped.fields);
    }
    let target = endpoint;
    if (endpointField && typeof data.get(endpointField) === "string")
      target = endpoint.replace(
        endpointToken,
        encodeURIComponent(String(data.get(endpointField)).trim()),
      );
    try {
      const payload: Record<string, unknown> = { ...body };
      if (payload.scopeType === "tenant") payload.scopeId = null;
      const response = await fetch(target, {
        method,
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify(payload),
        credentials: "same-origin",
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        const refused =
          response.status === 409
            ? (result.message ??
              "A record with this name already exists at this scope.")
            : (result.message ?? "The request was refused.");
        setError(refused);
        return;
      }
      setMessage("Saved. The list has been refreshed.");
      toast.success("Saved. The list has been refreshed.");
      form.reset();
      setFieldValues(fieldValuesFromDefaults(fields));
      router.refresh();
    } catch {
      setError("The operation could not be completed. No success is claimed.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <section
      className="mt-6 rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 shadow-[var(--bomi-shadow-sm)] sm:p-5"
      data-testid={testId ?? `form-${title}`}
    >
      <h2 className="text-base font-semibold text-[var(--bomi-ink)]">{title}</h2>
      {description ? <p className="mt-1 text-sm text-[var(--bomi-muted)]">{description}</p> : null}
      <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
        {scope && (
          <fieldset className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4">
            <legend className="px-1 text-sm font-semibold text-[var(--bomi-ink)]">
              Where does this belong?
            </legend>
            <p className="mb-1 text-xs leading-relaxed text-[var(--bomi-muted)]">
              Scope is the exact part of the business this record belongs to. A permission at{" "}
              <strong>Business</strong> does not automatically apply to its{" "}
              <strong>Branches</strong> or <strong>Locations</strong>. Only levels where you hold
              the required permission are offered.
            </p>
            {nodes.length === 0 && !allowTenantScope ? (
              <p className="text-sm text-[var(--bomi-muted)]">
                No organisational node is available. Ask an administrator; no tenant-wide substitute
                is assumed.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor={`${title}-scope-type`} className="block text-sm font-medium">
                    Level
                  </label>
                  <select
                    id={`${title}-scope-type`}
                    value={scopeType}
                    onChange={(event) => {
                      const next = event.target.value as FormScopeType;
                      setScopeType(next);
                      if (next === "tenant") setScopeId("");
                      else setScopeId(nodes.find((node) => node.scopeType === next)?.id ?? "");
                    }}
                    className="bomi-input bomi-focus-ring"
                  >
                    {scopeTypeOptions.map((type) => (
                      <option key={type} value={type}>
                        {SCOPE_LEVEL_GUIDE[type].label}
                      </option>
                    ))}
                  </select>
                </div>
                {scopeType !== "tenant" ? (
                  <div>
                    <label htmlFor={`${title}-scope-id`} className="block text-sm font-medium">
                      Specific place
                    </label>
                    <select
                      id={`${title}-scope-id`}
                      value={scopeId}
                      onChange={(event) => setScopeId(event.target.value)}
                      className="bomi-input bomi-focus-ring"
                    >
                      <option value="">Choose node</option>
                      {scopedNodes.map((node) => (
                        <option key={`${node.scopeType}-${node.id}`} value={node.id}>
                          {node.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <p className="self-end text-sm text-[var(--bomi-muted)]">
                    Tenant-wide draft; no organisational node is required. Permissions are rechecked
                    on the server.
                  </p>
                )}
              </div>
            )}
            <p className="mt-2 text-xs leading-relaxed text-[var(--bomi-muted)]">
              {SCOPE_LEVEL_GUIDE[scopeType].summary}
            </p>
            <ScopeLevelGuideDetails activeScopeType={scopeType} className="mt-2" />
            {scopeType !== "tenant" ? (
              <p className="mt-2 text-xs text-[var(--bomi-muted)]">
                Saved at this level only. A grant at the business does not cover a branch.
              </p>
            ) : null}
          </fieldset>
        )}
        {fields.map((field) => (
          <div key={field.name}>
            {field.type === "entity" ? (
              <EntityPicker
                id={`${title}-${field.name}`}
                name={field.name}
                label={field.label + (field.required ? " *" : "")}
                required={field.required}
                options={field.entityOptions ?? []}
                help={field.help}
                defaultValue={field.defaultValue}
                onValueChange={(value) => setFieldValue(field.name, value)}
              />
            ) : null}
            {field.type === "remoteEntity" && field.remoteListKind ? (
              scopeType !== "tenant" && scopeId ? (
                <RemoteEntityPicker
                  id={`${title}-${field.name}`}
                  name={field.name}
                  label={field.label}
                  required={field.required}
                  listKind={field.remoteListKind}
                  scopeType={scopeType}
                  scopeId={scopeId}
                  help={field.help}
                />
              ) : (
                <p className="text-sm text-[var(--bomi-muted)]">
                  Choose organisational scope above to search catalogue records.
                </p>
              )
            ) : null}
            {field.type !== "entity" && field.type !== "remoteEntity" ? (
              <label htmlFor={`${title}-${field.name}`} className="block text-sm font-medium">
                {field.label}
                {field.required && " *"}
              </label>
            ) : null}
            {field.type === "select" ? (
              <select
                id={`${title}-${field.name}`}
                name={field.name}
                required={field.required}
                value={
                  fieldValues[field.name] ??
                  field.defaultValue ??
                  field.selectOptions?.[0]?.value ??
                  field.options?.[0] ??
                  ""
                }
                onChange={(event) => setFieldValue(field.name, event.target.value)}
                className="bomi-input bomi-focus-ring"
              >
                {(field.selectOptions?.length
                  ? field.selectOptions
                  : (field.options ?? []).length > 0
                    ? (field.options ?? []).map((option) => ({ value: option, label: option }))
                    : [{ value: "", label: "No options available" }]
                ).map((option) => (
                  <option key={option.value || option.label} value={option.value} disabled={!option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : field.type === "textarea" ? (
              <textarea
                id={`${title}-${field.name}`}
                name={field.name}
                required={field.required}
                placeholder={field.placeholder}
                value={fieldValues[field.name] ?? field.defaultValue ?? ""}
                onChange={(event) => setFieldValue(field.name, event.target.value)}
                className="bomi-input bomi-focus-ring min-h-20"
              />
            ) : field.type === "entity" ? null : (
              <input
                id={`${title}-${field.name}`}
                name={field.name}
                type={
                  field.type === "number" ? "number" : field.type === "email" ? "email" : "text"
                }
                required={field.required}
                placeholder={field.placeholder}
                value={fieldValues[field.name] ?? field.defaultValue ?? ""}
                onChange={(event) => setFieldValue(field.name, event.target.value)}
                pattern={
                  field.type === "uuid"
                    ? "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
                    : undefined
                }
                inputMode={field.type === "number" ? "decimal" : undefined}
                min={field.min}
                max={field.max}
                step={field.step ?? (field.type === "number" ? "any" : undefined)}
                className="bomi-input bomi-focus-ring"
              />
            )}
            {field.help && field.type !== "entity" && field.type !== "remoteEntity" ? (
              <p className="mt-1 text-xs text-[var(--bomi-muted)]">{field.help}</p>
            ) : null}
          </div>
        ))}
        {duplicateHint ? (
          <p className="text-sm text-[var(--bomi-warn)]" role="status">
            {duplicateHint}
          </p>
        ) : null}
        {error && (
          <p
            role="alert"
            className="rounded bg-red-50 p-3 text-sm text-red-900"
            data-testid="form-error"
          >
            {error}
          </p>
        )}
        {message && (
          <p
            role="status"
            className="rounded bg-green-50 p-3 text-sm text-green-900"
            data-testid="form-success"
          >
            {message}
          </p>
        )}
        {!submitGateEnabled && submitGateReason ? (
          <p
            className="rounded border border-amber-200 bg-amber-50/90 p-3 text-sm text-[var(--bomi-ink)]"
            role="status"
          >
            {submitGateReason}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={!canSubmit}
          className="bomi-btn-primary bomi-focus-ring disabled:cursor-not-allowed disabled:opacity-45"
        >
          {loading ? "Saving…" : submitLabel}
        </button>
      </form>
      {selectedNode && (
        <p className="mt-2 text-xs text-[var(--bomi-muted)]">
          Saves at <strong>{selectedNode.name}</strong> ({selectedNode.scopeType.replace(/_/g, " ")}
          ). The server rechecks your permission at that exact level.
        </p>
      )}
    </section>
  );
}
