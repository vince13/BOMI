import { apiGet } from "../../../lib/api.server";
import { listNodes, listPermissions, canAny } from "../../../lib/organisation.server";
import { exceptionsToOptions } from "../../../lib/entity-options";
import { ApiForm } from "../../../components/ApiForm";
import { Callout } from "../../../components/Callout";
import { ContentSection } from "../../../components/ContentSection";
import { DataPanel } from "../../../components/DataPanel";
import { PageBreadcrumbs } from "../../../components/PageBreadcrumbs";
import { PageHeader } from "../../../components/PageHeader";
import { RecordPanel } from "../../../components/RecordPanel";
import { ReportingScopePanel } from "../../../components/ReportingScopePanel";
import { SurfaceCard } from "../../../components/SurfaceCard";
import { Unavailable } from "../../../components/DataPanel";
import type { JsonRecord } from "../../../lib/records";

export const dynamic = "force-dynamic";

type MetricResult = { status: "ok"; value: number | string } | { status: "unavailable"; reason: string };

type Summary = {
  scope: { type: string; id: string };
  period: { start: string; end: string };
  metrics: Record<string, MetricResult>;
};

function metricLabel(key: string): string {
  const labels: Record<string, string> = {
    workflowSubmittedTasks: "Submitted workflow tasks",
    workflowTotalTasks: "Workflow tasks (period)",
    openExceptions: "Operational exceptions",
    invoiceCount: "Invoices recorded",
    invoiceAmountTotal: "Invoice amount total",
    paymentAmountTotal: "Payment amount total",
    postedJournalCount: "Posted journals",
    procurementOrderCount: "Purchase orders",
    procurementRequisitionCount: "Requisitions",
    inventoryMovementCount: "Inventory movements",
    fbSettlementCount: "F&B settlements",
  };
  return labels[key] ?? key;
}

export default async function ReportingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const nodes = await listNodes();
  const permissions = await listPermissions();
  const p = permissions.ok ? permissions.data : [];
  const canReport = permissions.ok && canAny(p, "reporting.read", nodes);
  const canRecordException = canAny(p, "reporting.record_exception", nodes);
  const canReviewException = canAny(p, "reporting.review_exception", nodes);
  const exceptions = await apiGet<JsonRecord[]>("/api/v1/operational/exceptions");
  const exceptionOpts = exceptions.ok ? exceptionsToOptions(exceptions.data) : [];
  const business = nodes.find((n) => n.scopeType === "business") ?? nodes[0];
  const scopeType = typeof sp.scopeType === "string" ? sp.scopeType : business?.scopeType ?? "business";
  const scopeId = typeof sp.scopeId === "string" ? sp.scopeId : business?.id ?? "";
  const today = new Date().toISOString().slice(0, 10);
  const periodStart =
    typeof sp.periodStart === "string"
      ? sp.periodStart
      : new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const periodEnd = typeof sp.periodEnd === "string" ? sp.periodEnd : today;

  let summary: Summary | null = null;
  if (canReport && scopeId) {
    const qs = new URLSearchParams({ scopeType, scopeId, periodStart, periodEnd });
    const res = await apiGet<Summary>(`/api/v1/operational/reporting/operational-summary?${qs.toString()}`);
    if (res.ok) summary = res.data;
  }

  return (
    <main>
      <PageBreadcrumbs
        items={[
          { href: "/reporting", label: "Reporting" },
          { href: "/finance/reconciliation", label: "Finance reconciliation" },
        ]}
      />
      <PageHeader
        title="Reporting"
        description="Read-only operational dashboards. Unavailable metrics are labelled — never shown as zero."
      />
      {!canReport ? (
        <Callout tone="warn" title="Permission required">
          <code className="text-xs">reporting.read</code> at an organisational node is required.
        </Callout>
      ) : (
        <>
          <ReportingScopePanel
            nodes={nodes}
            defaultScopeType={scopeType}
            defaultScopeId={scopeId}
            defaultPeriodStart={periodStart}
            defaultPeriodEnd={periodEnd}
            basePath="/reporting"
          />
          {!summary ? (
            <Unavailable
              result={{
                ok: false,
                status: 403,
                code: "permission_denied",
                message: "Summary unavailable for this scope.",
              }}
            />
          ) : (
            <section aria-label="KPI summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(summary.metrics).map(([key, metric]) => (
                <SurfaceCard key={key} as="article">
                  <h2 className="text-sm font-medium text-[var(--bomi-text-muted)]">
                    {metricLabel(key)}
                  </h2>
                  {metric.status === "ok" ? (
                    <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-[var(--bomi-ink)]">
                      {String(metric.value)}
                    </p>
                  ) : (
                    <p className="mt-2 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
                      Unavailable ({metric.reason})
                    </p>
                  )}
                </SurfaceCard>
              ))}
            </section>
          )}
          <ContentSection title="Exceptions (read)">
            <DataPanel
              title="Operational exceptions"
              className="mt-0"
              result={exceptions}
              columns={["created_at", "source_module", "source_kind", "description", "scope_type"]}
              empty="No exceptions recorded."
            />
          </ContentSection>
          {(canRecordException || canReviewException) && (
            <RecordPanel
              title="Exception actions"
              description="Recording an exception does not change the cited record. Reviews must be by a different actor."
              className="mt-10"
            >
              {canRecordException && (
                <ApiForm
                  title="Record operational exception"
                  endpoint="/api/bomi/operational/reporting/exceptions"
                  nodes={nodes}
                  fields={[
                    { name: "sourceModule", label: "Source module", required: true, placeholder: "inventory" },
                    { name: "sourceKind", label: "Source kind", required: true, placeholder: "inventory_item" },
                    { name: "sourceId", label: "Source record id (UUID)", required: true },
                    { name: "description", label: "Description", required: true, type: "textarea" },
                  ]}
                  submitLabel="Record exception"
                  testId="form-record-exception"
                />
              )}
              {canReviewException && exceptionOpts.length > 0 && (
                <ApiForm
                  title="Review exception"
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
                      entityOptions: exceptionOpts,
                    },
                    { name: "finding", label: "Review finding", required: true, type: "textarea" },
                  ]}
                  submitLabel="Record review"
                  testId="form-review-exception"
                />
              )}
            </RecordPanel>
          )}
        </>
      )}
    </main>
  );
}