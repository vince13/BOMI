"use client";

import { useState } from "react";
import type { JsonRecord } from "../../lib/records";
import type { EntityOption } from "../../lib/entity-options";
import type { NodeChoice } from "../../lib/organisation.server";
import { formatDateTimeWithDisplay } from "../../lib/format";
import { useBusinessTimeDisplay } from "../TimeZoneProvider";
import { formatValue, Unavailable } from "../DataPanel";
import type { ApiResult } from "../../lib/api.server";
import { ApiForm } from "../ApiForm";
import { OperationalExceptionRecordForm } from "./OperationalExceptionRecordForm";

export function OperationalExceptionsPanel({
  result,
  nodes,
  canRecord,
  canReview,
  exceptionOptions,
  defaultScopeType,
  defaultScopeId,
}: {
  result: ApiResult<JsonRecord[]>;
  nodes: readonly NodeChoice[];
  canRecord: boolean;
  canReview: boolean;
  exceptionOptions: readonly EntityOption[];
  defaultScopeType: string;
  defaultScopeId: string;
}) {
  const timeDisplay = useBusinessTimeDisplay();
  const [recordOpen, setRecordOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const rows = result.ok ? result.data : [];

  return (
    <section
      className="rounded-[var(--bomi-radius-lg)] border border-[var(--bomi-border)] bg-[var(--bomi-surface-raised)] p-4 shadow-[var(--bomi-shadow-sm)] sm:p-5"
      aria-label="Operational exceptions"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--bomi-ink)]">Operational exceptions</h2>
          <p className="mt-1 text-xs text-[var(--bomi-text-muted)]">
            Concerns logged against real records; reviews do not edit the source row.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canRecord ? (
            <button
              type="button"
              className="bomi-btn-secondary bomi-focus-ring text-sm font-semibold"
              aria-expanded={recordOpen}
              onClick={() => {
                setRecordOpen((open) => !open);
                if (!recordOpen) setReviewOpen(false);
              }}
            >
              {recordOpen ? "Close" : "Add exception"}
            </button>
          ) : null}
          {canReview && exceptionOptions.length > 0 ? (
            <button
              type="button"
              className="bomi-btn-secondary bomi-focus-ring text-sm font-semibold"
              aria-expanded={reviewOpen}
              onClick={() => {
                setReviewOpen((open) => !open);
                if (!reviewOpen) setRecordOpen(false);
              }}
            >
              {reviewOpen ? "Close review" : "Review exception"}
            </button>
          ) : null}
        </div>
      </div>

      {recordOpen && canRecord ? (
        <OperationalExceptionRecordForm
          nodes={nodes}
          defaultScopeType={defaultScopeType}
          defaultScopeId={defaultScopeId}
          onDone={() => setRecordOpen(false)}
        />
      ) : null}

      {reviewOpen && canReview && exceptionOptions.length > 0 ? (
        <div className="mt-3 rounded-[var(--bomi-radius-md)] border border-[var(--bomi-border)] bg-[var(--bomi-surface)] p-4">
          <ApiForm
            title="Review exception"
            description="Use a different login than the person who recorded it. This records a finding only."
            endpoint="/api/bomi/operational/reporting/exceptions/{taskId}/reviews"
            endpointField="exceptionId"
            endpointToken="{taskId}"
            scope={false}
            fields={[
              {
                name: "exceptionId",
                label: "Exception",
                required: true,
                type: "entity",
                entityOptions: exceptionOptions,
                help: "The open exception you are assessing.",
              },
              {
                name: "finding",
                label: "Review finding",
                required: true,
                type: "textarea",
                help: "Outcome for assurance: valid, resolved elsewhere, or needs follow-up.",
              },
            ]}
            submitLabel="Record review"
            testId="form-review-exception"
          />
        </div>
      ) : null}

      {!result.ok ? (
        <div className="mt-3">
          <Unavailable result={result} />
        </div>
      ) : rows.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--bomi-text-muted)]">No exceptions recorded.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="bg-[color-mix(in_srgb,var(--bomi-paper)_50%,transparent)]">
                {["created_at", "source_module", "source_kind", "description", "scope_type"].map(
                  (column) => (
                    <th
                      key={column}
                      className="border-b border-[var(--bomi-border)] px-3 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--bomi-text-muted)]"
                    >
                      {column.replace(/_/g, " ")}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr
                  key={String(row.id ?? index)}
                  className="border-b border-[var(--bomi-border)] even:bg-[color-mix(in_srgb,var(--bomi-paper)_35%,transparent)]"
                >
                  {["created_at", "source_module", "source_kind", "description", "scope_type"].map(
                    (column) => (
                      <td key={column} className="px-3 py-2 align-top">
                        {column === "created_at"
                          ? formatDateTimeWithDisplay(row[column], timeDisplay)
                          : formatValue(row[column])}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}