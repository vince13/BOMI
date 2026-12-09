import Link from "next/link";
import { apiGet } from "../../../lib/api.server";
import { listNodes, listPermissions, canAny } from "../../../lib/organisation.server";
import { PageHeader } from "../../../components/PageHeader";
import { ReportingScopePanel } from "../../../components/ReportingScopePanel";
import { Unavailable } from "../../../components/DataPanel";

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
  const canReport = permissions.ok && canAny(permissions.data, "reporting.read", nodes);
  const business = nodes.find((n) => n.scopeType === "business") ?? nodes[0];
  const scopeType = typeof sp.scopeType === "string" ? sp.scopeType : business?.scopeType ?? "business";
  const scopeId = typeof sp.scopeId === "string" ? sp.scopeId : business?.id ?? "";
  const today = new Date().toISOString().slice(0, 10);
  const periodStart =
    typeof sp.periodStart === "string" ? sp.periodStart : new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const periodEnd = typeof sp.periodEnd === "string" ? sp.periodEnd : today;

  let summary: Summary | null = null;
  if (canReport && scopeId) {
    const qs = new URLSearchParams({ scopeType, scopeId, periodStart, periodEnd });
    const res = await apiGet<Summary>(`/api/v1/operational/reporting/operational-summary?${qs.toString()}`);
    if (res.ok) summary = res.data;
  }

  return (
    <main>
      <PageHeader
        title="Reporting"
        description="Read-only operational dashboards. Unavailable metrics are labelled explicitly — never shown as zero."
      />
      <p className="mb-4 text-sm">
        <Link href="/finance/reconciliation" className="underline">
          Finance reconciliation
        </Link>
      </p>
      {!canReport ? (
        <p role="status" className="rounded border p-4 text-sm">
          reporting.read is required at an organisational node to view dashboards.
        </p>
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
                <article key={key} className="rounded-xl border border-[var(--bomi-line)] bg-white/70 p-4">
                  <h2 className="text-sm font-medium">{metricLabel(key)}</h2>
                  {metric.status === "ok" ? (
                    <p className="mt-2 text-2xl tabular-nums">{String(metric.value)}</p>
                  ) : (
                    <p className="mt-2 text-sm text-[var(--bomi-text-muted)]">
                      Unavailable ({metric.reason})
                    </p>
                  )}
                </article>
              ))}
            </section>
          )}
        </>
      )}
    </main>
  );
}