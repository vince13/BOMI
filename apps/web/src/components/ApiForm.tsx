"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  buildScopedRequestFields,
  isApiFormSubmitDisabled,
  type FormScopeType,
} from "../lib/api-form-scope";
import { EntityPicker } from "./EntityPicker";
import { RemoteEntityPicker } from "./RemoteEntityPicker";
import type { EntityOption } from "../lib/entity-options";
import type { NodeChoice } from "../lib/organisation.server";
import { useToast } from "./ToastProvider";
export type FieldType =
  | "text"
  | "number"
  | "uuid"
  | "select"
  | "textarea"
  | "email"
  | "entity"
  | "remoteEntity";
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
  | "cons-project-budgets";
export interface Field {
  name: string;
  label: string;
  type?: FieldType;
  required?: boolean;
  placeholder?: string;
  options?: readonly string[];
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
}: Props) {
  const router = useRouter();
  const toast = useToast();
  const initialScopeType: FormScopeType =
    nodes.length === 0 && allowTenantScope ? "tenant" : (nodes[0]?.scopeType ?? "business");
  const [scopeType, setScopeType] = useState<FormScopeType>(initialScopeType);
  const [scopeId, setScopeId] = useState(nodes[0]?.id ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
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
        setError(result.message ?? "The request was refused.");
        return;
      }
      setMessage("Saved. The list has been refreshed.");
      toast.success("Saved. The list has been refreshed.");
      form.reset();
      router.refresh();
    } catch {
      setError("The operation could not be completed. No success is claimed.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <section
      className="mt-6 rounded-xl border border-[var(--bomi-line)] bg-white/70 p-4"
      data-testid={testId ?? `form-${title}`}
    >
      <h2 className="text-lg font-semibold">{title}</h2>
      {description ? (
        <p className="mt-1 text-sm text-[var(--bomi-muted)]">{description}</p>
      ) : null}
      <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
        {scope && (
          <fieldset className="rounded border border-[var(--bomi-line)] p-3">
            <legend>Organisational scope</legend>
            {nodes.length === 0 && !allowTenantScope ? (
              <p className="text-sm text-[var(--bomi-muted)]">
                No organisational node is available. Ask an administrator; no tenant-wide substitute
                is assumed.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor={`${title}-scope-type`} className="block text-sm font-medium">
                    Scope type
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
                    className="mt-1 w-full rounded border border-[var(--bomi-line)] bg-white px-2 py-2"
                  >
                    {scopeTypeOptions.map((type) => (
                      <option key={type} value={type}>
                        {type === "tenant" ? "tenant (tenant-wide draft)" : type}
                      </option>
                    ))}
                  </select>
                </div>
                {scopeType !== "tenant" ? (
                  <div>
                    <label htmlFor={`${title}-scope-id`} className="block text-sm font-medium">
                      Scope node
                    </label>
                    <select
                      id={`${title}-scope-id`}
                      value={scopeId}
                      onChange={(event) => setScopeId(event.target.value)}
                      className="mt-1 w-full rounded border border-[var(--bomi-line)] bg-white px-2 py-2"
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
                defaultValue={field.defaultValue ?? field.options?.[0]}
                className="mt-1 w-full rounded border border-[var(--bomi-line)] bg-white px-2 py-2"
              >
                {field.options?.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            ) : field.type === "textarea" ? (
              <textarea
                id={`${title}-${field.name}`}
                name={field.name}
                required={field.required}
                placeholder={field.placeholder}
                defaultValue={field.defaultValue}
                className="mt-1 min-h-20 w-full rounded border border-[var(--bomi-line)] bg-white px-2 py-2"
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
                defaultValue={field.defaultValue}
                pattern={
                  field.type === "uuid"
                    ? "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
                    : undefined
                }
                inputMode={field.type === "number" ? "decimal" : undefined}
                min={field.min}
                max={field.max}
                step={field.step ?? (field.type === "number" ? "any" : undefined)}
                className="mt-1 w-full rounded border border-[var(--bomi-line)] bg-white px-2 py-2"
              />
            )}
            {field.help && field.type !== "entity" && field.type !== "remoteEntity" ? (
              <p className="mt-1 text-xs text-[var(--bomi-muted)]">{field.help}</p>
            ) : null}
          </div>
        ))}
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
        <button
          type="submit"
          disabled={isApiFormSubmitDisabled({
            loading,
            scope,
            scopeType,
            scopeId,
            nodeCount: nodes.length,
            allowTenantScope,
          })}
          className="rounded bg-[var(--bomi-ink)] px-4 py-2 text-white disabled:opacity-50"
        >
          {loading ? "Saving…" : submitLabel}
        </button>
      </form>
      {selectedNode && (
        <p className="mt-2 text-xs text-[var(--bomi-muted)]">
          Server will recheck permissions at {selectedNode.scopeType}:{selectedNode.id}.
        </p>
      )}
    </section>
  );
}
