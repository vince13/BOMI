import Link from "next/link";
import { apiGet, type ApiResult } from "../../lib/api.server";
import { readLocalSession } from "../../lib/session.server";
import { listNodesDetailed, listPermissions } from "../../lib/organisation.server";
import { DataTable } from "../../components/DataTable";
import { Unavailable } from "../../components/DataPanel";
import { PageHeader } from "../../components/PageHeader";
import { QuickActionLink } from "../../components/QuickActionLink";
import { SurfaceCard } from "../../components/SurfaceCard";
import type { JsonRecord } from "../../lib/records";
import { canAccessPath } from "../../lib/nav-access";

export const dynamic = "force-dynamic";

type SummaryMetric =
  { status: "ok"; value: number | string } | { status: "unavailable"; reason: string };
interface OperationalSummary {
  metrics: Record<string, SummaryMetric>;
}

const QUICK_LINKS = [
  {
    href: "/management",
    label: "Management",
    description: "People, access and organisation structure.",
  },
  { href: "/workflow", label: "Workflow", description: "Approvals and tasks that need action." },
  { href: "/finance", label: "Finance", description: "Invoices, payments and financial records." },
  { href: "/inventory", label: "Inventory", description: "Stock, movements and balances." },
  {
    href: "/procurement",
    label: "Procurement",
    description: "Requests, orders and goods received.",
  },
  { href: "/reporting", label: "Reporting", description: "Performance, exceptions and assurance." },
  { href: "/forms", label: "Forms & documents", description: "Controlled business documents." },
  {
    href: "/food-and-beverage",
    label: "Food & beverage",
    description: "Kitchen and service operations.",
  },
  { href: "/hospitality", label: "Hospitality", description: "Rooms, guests and stays." },
  { href: "/construction", label: "Construction", description: "Projects, sites and progress." },
  { href: "/intelligence", label: "Intelligence", description: "Analysis and proposals." },
  {
    href: "/storefront",
    label: "Storefront",
    description: "Customer-facing shop, catalogue and delivery.",
  },
  { href: "/orders", label: "Orders", description: "Order status, fulfilment and tracking." },
] as const;

export default async function DashboardPage() {
  const localSession = await readLocalSession();
  const [session, nodes, permissions, modules] = await Promise.all([
    apiGet<{ userAccountId: string; tenantId: string }>("/api/v1/auth/session"),
    listNodesDetailed(),
    listPermissions(),
    apiGet<JsonRecord[]>("/api/v1/organisation/module-activations"),
  ]);
  const p = permissions.ok ? permissions.data : [];
  const canWorkflow = canAccessPath("/workflow", p, permissions.ok);
  const canReporting = canAccessPath("/reporting", p, permissions.ok);
  const canEvidence = canAccessPath("/evidence", p, permissions.ok);
  const quickLinks = QUICK_LINKS.filter((link) => canAccessPath(link.href, p, permissions.ok));

  const [tasks, exceptions, audit, evidence] = await Promise.all([
    canWorkflow ? apiGet<JsonRecord[]>("/api/v1/workflow/tasks") : Promise.resolve(null),
    canReporting ? apiGet<JsonRecord[]>("/api/v1/operational/exceptions") : Promise.resolve(null),
    canEvidence ? apiGet<JsonRecord[]>("/api/v1/audit/events") : Promise.resolve(null),
    canEvidence ? apiGet<JsonRecord[]>("/api/v1/evidence/objects") : Promise.resolve(null),
  ]);
  const preferredBusinessId = localSession?.operatingBusinessId;
  const business =
    (preferredBusinessId
      ? nodes.nodes.find(
          (node) => node.scopeType === "business" && node.id === preferredBusinessId,
        )
      : undefined) ?? nodes.nodes.find((node) => node.scopeType === "business");
  const periodEnd = new Date().toISOString().slice(0, 10);
  const periodStart = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const summary =
    canReporting && business
      ? await apiGet<OperationalSummary>(
          `/api/v1/operational/reporting/operational-summary?${new URLSearchParams({
            scopeType: "business",
            scopeId: business.id,
            periodStart,
            periodEnd,
          }).toString()}`,
        )
      : null;
  const pending = tasks?.ok ? tasks.data.filter((task) => task.status === "submitted") : [];
  const readGrants = p.filter(
    (permission) => permission.code === "audit.read" || permission.code.endsWith(".read"),
  ).length;
  const actionGrants = p.length - readGrants;

  return (
    <>
      <PageHeader
        eyebrow="Home"
        title="Dashboard"
        description="Start here for approvals, stock, finance and customer orders. Only modules you can access are shown."
      />
      {!session.ok && <Unavailable result={session} />}
      {!permissions.ok ? <Unavailable result={permissions} /> : null}
      {quickLinks.length > 0 ? (
        <section aria-label="Quick links" className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {quickLinks.map((link) => (
            <QuickActionLink
              key={link.href}
              href={link.href}
              label={link.label}
              description={link.description}
            />
          ))}
        </section>
      ) : null}
      <section aria-label="Business overview" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          label="Organisational nodes"
          value={String(nodes.nodes.length)}
          available={!nodes.unavailable}
          note={
            nodes.unavailable
              ? "Organisation reads partially unavailable."
              : "Nodes visible to your permissions."
          }
        />
        <Metric
          label="Active modules"
          value={
            modules.ok
              ? String(modules.data.filter((row) => row.status === "active").length)
              : "Unavailable"
          }
          available={modules.ok}
          note={modules.ok ? "Industry activations on record." : "Not inferred as zero."}
        />
        {canWorkflow ? (
          <Metric
            label="Pending approvals"
            value={tasks?.ok ? String(pending.length) : "Unavailable"}
            available={Boolean(tasks?.ok)}
            note={tasks?.ok ? "Submitted workflow tasks." : "workflow.read may be required."}
          />
        ) : null}
        {canReporting ? (
          <Metric
            label="Open exceptions"
            value={exceptions?.ok ? String(exceptions.data.length) : "Unavailable"}
            available={Boolean(exceptions?.ok)}
            note={
              exceptions?.ok
                ? "Recorded operational exceptions."
                : "reporting.read may be required."
            }
          />
        ) : null}
      </section>
      {summary?.ok ? (
        <section aria-label="Financial overview" className="mb-8">
          <h2 className="mb-3 text-lg font-semibold">Financial overview</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Metric
              label="Invoiced (30 days)"
              value={summaryMetric(summary.data.metrics.invoiceAmountTotal)}
              available={summary.data.metrics.invoiceAmountTotal?.status === "ok"}
              note="Read-only total from finance records you can access."
            />
            <Metric
              label="Payments (30 days)"
              value={summaryMetric(summary.data.metrics.paymentAmountTotal)}
              available={summary.data.metrics.paymentAmountTotal?.status === "ok"}
              note="Read-only total from finance records you can access."
            />
            <Metric
              label="Invoices recorded"
              value={summaryMetric(summary.data.metrics.invoiceCount)}
              available={summary.data.metrics.invoiceCount?.status === "ok"}
              note="Count for the selected business and period."
            />
          </div>
        </section>
      ) : null}
      {canWorkflow ? (
        <DataTable
          title="Pending approvals"
          result={tasks ?? unavailable("Workflow is not enabled for your access.")}
          columns={["title", "status", "scope_type", "created_at"]}
          empty="No submitted tasks are visible."
          testId="pending-approvals"
        />
      ) : null}
      {canReporting ? (
        <>
          <DataTable
            title="Exceptions"
            result={exceptions ?? unavailable("Reporting is not enabled for your access.")}
            columns={["source_module", "description", "scope_type", "created_at"]}
            empty="No exceptions visible."
            testId="exceptions"
          />
          <p className="mt-2 text-sm text-[var(--bomi-text-muted)]">
            Record or review an exception, including its description, in{" "}
            <Link href="/reporting" className="font-medium text-[var(--bomi-copper)]">
              Reporting
            </Link>
            .
          </p>
        </>
      ) : null}
      {canEvidence ? (
        <>
          <DataTable
            title="Recent audit events"
            result={audit ?? unavailable("Audit history is not enabled for your access.")}
            columns={["occurred_at", "action", "object_type", "object_id"]}
            empty="No audit events visible."
            testId="audit-summary"
          />
          <DataTable
            title="Evidence references"
            result={evidence ?? unavailable("Evidence is not enabled for your access.")}
            columns={["created_at", "object_key", "scope_type"]}
            empty="No evidence metadata visible."
          />
        </>
      ) : null}
      <SurfaceCard as="section" className="mt-8">
        <h2 className="text-lg font-semibold">Your access</h2>
        {permissions.ok ? (
          <>
            <p className="mt-2 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
              {p.length} effective grant{p.length === 1 ? "" : "s"}: {readGrants} read-only and{" "}
              {actionGrants} action or approval. Every action is checked again on the server.
            </p>
            {quickLinks.length > 0 ? (
              <p className="mt-2 text-sm leading-relaxed">
                Modules: {quickLinks.map((link) => link.label).join(", ")}.
              </p>
            ) : (
              <p className="mt-2 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
                No operational modules are assigned yet. Ask your administrator for access.
              </p>
            )}
          </>
        ) : (
          <Unavailable result={permissions} />
        )}
      </SurfaceCard>
    </>
  );
}

function summaryMetric(metric: SummaryMetric | undefined): string {
  return metric?.status === "ok" ? String(metric.value) : "Unavailable";
}

function unavailable(message: string): ApiResult<JsonRecord[]> {
  return { ok: false, status: 503, code: "not_available", message };
}

function Metric({
  label,
  value,
  note,
  available,
}: {
  label: string;
  value: string;
  note: string;
  available: boolean;
}) {
  return (
    <SurfaceCard>
      <h2 className="text-sm font-medium text-[var(--bomi-text-muted)]">{label}</h2>
      <p
        className={`mt-2 text-3xl font-semibold tracking-tight ${available ? "text-[var(--bomi-ink)]" : "text-[var(--bomi-warn)]"}`}
      >
        {value}
      </p>
      <p className="mt-2 text-xs leading-relaxed text-[var(--bomi-text-muted)]">{note}</p>
    </SurfaceCard>
  );
}
