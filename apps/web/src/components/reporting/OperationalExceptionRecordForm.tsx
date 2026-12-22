"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { SCOPE_LEVEL_GUIDE, type FormScopeType } from "../../lib/api-form-scope";
import { OPERATIONAL_EXCEPTION_SOURCE_TYPES } from "../../lib/operational-exception-sources";
import type { NodeChoice } from "../../lib/organisation.server";
import { RemoteEntityPicker } from "../RemoteEntityPicker";
import type { RemoteEntityListKind } from "../ApiForm";
import { useToast } from "../ToastProvider";

export function OperationalExceptionRecordForm({
  nodes,
  defaultScopeType,
  defaultScopeId,
  onDone,
}: {
  nodes: readonly NodeChoice[];
  defaultScopeType: string;
  defaultScopeId: string;
  onDone?: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const initialType =
    OPERATIONAL_EXCEPTION_SOURCE_TYPES.find((t) => t.remoteListKind)?.id ??
    OPERATIONAL_EXCEPTION_SOURCE_TYPES[0]?.id ??
    "";
  const [scopeType, setScopeType] = useState<FormScopeType>(
    (defaultScopeType as FormScopeType) || nodes[0]?.scopeType || "business",
  );
  const [scopeId, setScopeId] = useState(defaultScopeId || nodes[0]?.id || "");
  const [sourceTypeId, setSourceTypeId] = useState(initialType);
  const [sourceId, setSourceId] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const sourceType = useMemo(
    () => OPERATIONAL_EXCEPTION_SOURCE_TYPES.find((t) => t.id === sourceTypeId),
    [sourceTypeId],
  );
  const scopedNodes = nodes.filter((node) => node.scopeType === scopeType);
  const scopeTypeOptions = useMemo(
    () =>
      (["legal_entity", "business", "brand", "branch", "location"] as const).filter((type) =>
        nodes.some((node) => node.scopeType === type),
      ),
    [nodes],
  );

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (!sourceType?.remoteListKind) {
      setError("Choose a record type that supports search.");
      return;
    }
    if (!sourceId.trim()) {
      setError("Choose the record this exception refers to.");
      return;
    }
    if (!description.trim()) {
      setError("Describe what is wrong or missing.");
      return;
    }
    if (!scopeId) {
      setError("Choose where this exception applies.");
      return;
    }
    setLoading(true);
    try {
      const body = {
        sourceModule: sourceType.sourceModule,
        sourceKind: sourceType.sourceKind,
        sourceId,
        description: description.trim(),
        scopeType,
        scopeId,
      };
      const response = await fetch("/api/bomi/operational/reporting/exceptions", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
          "x-bomi-request": "1",
        },
        body: JSON.stringify(body),
      });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        throw new Error(payload?.message ?? "The exception could not be recorded.");
      }
      toast.success("Exception recorded. The source record was not changed.");
      setDescription("");
      setSourceId("");
      router.refresh();
      onDone?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The exception could not be recorded.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="mt-3 space-y-4 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4"
      data-testid="form-record-exception"
      noValidate
    >
      <p className="text-sm text-[var(--bomi-text-muted)]">
        Log a concern about an existing record. Nothing is corrected automatically — a different
        person should review it.
      </p>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="exception-scope-type" className="block text-sm font-medium">
            Organisational level *
          </label>
          <p className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">
            Must match the scope of the record you cite.
          </p>
          <select
            id="exception-scope-type"
            value={scopeType}
            onChange={(event) => {
              const next = event.target.value as FormScopeType;
              setScopeType(next);
              setScopeId(nodes.find((node) => node.scopeType === next)?.id ?? "");
              setSourceId("");
            }}
            className="bomi-input bomi-focus-ring mt-1 w-full"
          >
            {scopeTypeOptions.map((type) => (
              <option key={type} value={type}>
                {SCOPE_LEVEL_GUIDE[type].label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="exception-scope-id" className="block text-sm font-medium">
            Place *
          </label>
          <p className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">
            The branch, business, or location that owns the record.
          </p>
          <select
            id="exception-scope-id"
            value={scopeId}
            onChange={(event) => {
              setScopeId(event.target.value);
              setSourceId("");
            }}
            className="bomi-input bomi-focus-ring mt-1 w-full"
          >
            <option value="">Choose…</option>
            {scopedNodes.map((node) => (
              <option key={node.id} value={node.id}>
                {node.name}
              </option>
            ))}
          </select>
        </div>
      </fieldset>
      <div>
        <label htmlFor="exception-source-type" className="block text-sm font-medium">
          Record type *
        </label>
        <p className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">
          Which area of BOMI the flagged record lives in.
        </p>
        <select
          id="exception-source-type"
          value={sourceTypeId}
          onChange={(event) => {
            setSourceTypeId(event.target.value);
            setSourceId("");
          }}
          className="bomi-input bomi-focus-ring mt-1 w-full"
        >
          {OPERATIONAL_EXCEPTION_SOURCE_TYPES.map((type) => (
            <option key={type.id} value={type.id} disabled={!type.remoteListKind}>
              {type.label}
              {!type.remoteListKind ? " (search not available)" : ""}
            </option>
          ))}
        </select>
      </div>
      {sourceType?.remoteListKind && scopeId ? (
        <RemoteEntityPicker
          id="exception-source-id"
          name="sourceId"
          label={`${sourceType.recordLabel} *`}
          required
          listKind={sourceType.remoteListKind as RemoteEntityListKind}
          scopeType={scopeType}
          scopeId={scopeId}
          help={sourceType.recordHelp}
          onValueChange={setSourceId}
        />
      ) : (
        <p className="text-sm text-[var(--bomi-text-muted)]">
          Choose scope above, then search for the record.
        </p>
      )}
      <div>
        <label htmlFor="exception-description" className="block text-sm font-medium">
          What is the issue? *
        </label>
        <p className="mt-0.5 text-xs text-[var(--bomi-text-muted)]">
          Plain language for reviewers — mismatch, missing approval, damaged goods, etc.
        </p>
        <textarea
          id="exception-description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          className="bomi-input bomi-focus-ring mt-1 min-h-24 w-full"
          required
        />
      </div>
      {error ? (
        <p className="text-sm text-red-900" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={loading}
          className="bomi-btn-primary bomi-focus-ring disabled:opacity-60"
        >
          {loading ? "Saving…" : "Record exception"}
        </button>
        {onDone ? (
          <button type="button" className="bomi-btn-secondary bomi-focus-ring" onClick={onDone}>
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}