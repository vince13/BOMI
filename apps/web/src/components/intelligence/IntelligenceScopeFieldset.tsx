"use client";

import { useMemo } from "react";
import { SCOPE_LEVEL_GUIDE, type FormScopeType } from "../../lib/api-form-scope";
import type { NodeChoice, NodeType } from "../../lib/organisation.server";
import { scopeLevelLabel } from "../../lib/intelligence";
import { ScopeLevelGuideDetails } from "../ScopeLevelGuideDetails";
import { describedBy, FieldError, FieldHelp, FieldLabel } from "./FormSupport";

const SCOPE_ORDER: readonly NodeType[] = [
  "legal_entity",
  "business",
  "brand",
  "branch",
  "location",
];

export function IntelligenceScopeFieldset({
  idPrefix,
  nodes,
  scopeType,
  scopeId,
  onChange,
  error,
}: {
  idPrefix: string;
  nodes: readonly NodeChoice[];
  scopeType: string;
  scopeId: string;
  onChange: (next: { scopeType: NodeType | ""; scopeId: string }) => void;
  error?: string;
}) {
  const availableTypes = useMemo(
    () => SCOPE_ORDER.filter((type) => nodes.some((node) => node.scopeType === type)),
    [nodes],
  );
  const scopedNodes = useMemo(
    () => nodes.filter((node) => node.scopeType === scopeType),
    [nodes, scopeType],
  );
  const levelId = `${idPrefix}-scope-level`;
  const placeId = `${idPrefix}-scope-place`;
  const helpId = `${idPrefix}-scope-help`;
  const errorId = `${idPrefix}-scope-error`;
  const activeGuideType = (
    SCOPE_LEVEL_GUIDE[scopeType as FormScopeType] ? scopeType : "business"
  ) as FormScopeType;

  return (
    <fieldset
      className="rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4"
      aria-describedby={describedBy(helpId, error && errorId)}
    >
      <legend className="px-1 text-sm font-semibold text-[var(--bomi-ink)]">
        Where does this belong?
        <span aria-hidden="true" className="ml-1 text-red-700">
          *
        </span>
        <span className="sr-only"> (required)</span>
      </legend>
      <FieldHelp id={helpId}>
        Choose the exact part of the business that owns this record. Permissions are checked at that
        exact level, so a business grant does not automatically cover its branches or locations.
      </FieldHelp>
      {nodes.length === 0 ? (
        <p
          role="alert"
          className="mt-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] px-3 py-2.5 text-sm leading-relaxed text-[var(--bomi-text-muted)]"
        >
          No organisational level is available where you hold the required permission. Ask an
          administrator to grant it at the level where this record belongs.
        </p>
      ) : (
        <>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor={levelId}>Organisational level</FieldLabel>
              <select
                id={levelId}
                value={scopeType}
                onChange={(event) => {
                  const nextType = event.target.value as NodeType;
                  const nextNode = nodes.find((node) => node.scopeType === nextType);
                  onChange({ scopeType: nextType, scopeId: nextNode?.id ?? "" });
                }}
                aria-invalid={error ? true : undefined}
                aria-describedby={describedBy(helpId, error && errorId)}
                className={`bomi-input bomi-focus-ring mt-1 ${error ? "border-red-600" : ""}`}
              >
                {availableTypes.map((type) => (
                  <option key={type} value={type}>
                    {scopeLevelLabel(type)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel htmlFor={placeId}>Specific place</FieldLabel>
              <select
                id={placeId}
                value={scopeId}
                onChange={(event) =>
                  onChange({ scopeType: scopeType as NodeType, scopeId: event.target.value })
                }
                aria-invalid={error ? true : undefined}
                aria-describedby={describedBy(helpId, error && errorId)}
                className={`bomi-input bomi-focus-ring mt-1 ${error ? "border-red-600" : ""}`}
              >
                <option value="">Choose place…</option>
                {scopedNodes.map((node) => (
                  <option key={node.id} value={node.id}>
                    {node.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {scopeType && SCOPE_LEVEL_GUIDE[activeGuideType] ? (
            <p className="mt-2 text-xs leading-relaxed text-[var(--bomi-text-muted)]">
              {SCOPE_LEVEL_GUIDE[activeGuideType].summary}
            </p>
          ) : null}
          <ScopeLevelGuideDetails activeScopeType={activeGuideType} className="mt-2" />
        </>
      )}
      <FieldError id={errorId} message={error} />
    </fieldset>
  );
}
