import Link from "next/link";
import { apiGet } from "../../lib/api.server";
import { listNodesDetailed, listPermissions } from "../../lib/organisation.server";
import { DataTable } from "../../components/DataTable";
import { Unavailable } from "../../components/DataPanel";
import { PageHeader } from "../../components/PageHeader";
import { QuickActionLink } from "../../components/QuickActionLink";
import { SurfaceCard } from "../../components/SurfaceCard";
import type { JsonRecord } from "../../lib/records";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [session, nodes, permissions, tasks, exceptions, audit, evidence, modules] =
    await Promise.all([
      apiGet<{ userAccountId: string; tenantId: string }>("/api/v1/auth/session"),
      listNodesDetailed(),
      listPermissions(),
      apiGet<JsonRecord[]>("/api/v1/workflow/tasks"),
      apiGet<JsonRecord[]>("/api/v1/operational/exceptions"),
      apiGet<JsonRecord[]>("/api/v1/audit/events"),
      apiGet<JsonRecord[]>("/api/v1/evidence/objects"),
      apiGet<JsonRecord[]>("/api/v1/organisation/module-activations"),
    ]);
  const pending = tasks.ok ? tasks.data.filter((task) => task.status === "submitted") : [];

  return (
    <main>
      <PageHeader
        title="Dashboard"
        description="A clear read of your business. Numbers come from records you can access — if something is missing, we say so instead of showing zero."
      />
      {!session.ok && <Unavailable result={session} />}
      <section aria-label="Quick links" className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <QuickActionLink
          href="/management"
          label="Management"
          description="People, access, and organisation structure."
        />
        <QuickActionLink
          href="/food-and-beverage"
          label="Food & beverage"
          description="Daily kitchen and service operations."
        />
        <QuickActionLink
          href="/workflow"
          label="Workflow"
          description="Approvals and tasks that need action."
        />
        <QuickActionLink
          href="/inventory"
          label="Inventory"
          description="Stock, movements, and balances."
        />
      </section>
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
        <Metric
          label="Pending approvals"
          value={tasks.ok ? String(pending.length) : "Unavailable"}
          available={tasks.ok}
          note={tasks.ok ? "Submitted workflow tasks." : "workflow.read may be required."}
        />
        <Metric
          label="Open exceptions"
          value={exceptions.ok ? String(exceptions.data.length) : "Unavailable"}
          available={exceptions.ok}
          note={
            exceptions.ok ? "Recorded operational exceptions." : "reporting.read may be required."
          }
        />
      </section>
      <DataTable
        title="Pending approvals"
        result={tasks.ok ? { ok: true, data: pending } : tasks}
        columns={["title", "status", "scope_type", "created_at"]}
        empty="No submitted tasks are visible."
        testId="pending-approvals"
      />
      <DataTable
        title="Exceptions"
        result={exceptions}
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
      <DataTable
        title="Recent audit events"
        result={audit}
        columns={["occurred_at", "action", "object_type", "object_id"]}
        empty="No audit events visible."
        testId="audit-summary"
      />
      <DataTable
        title="Evidence references"
        result={evidence}
        columns={["created_at", "object_key", "scope_type"]}
        empty="No evidence metadata visible."
      />
      <SurfaceCard as="section" className="mt-8">
        <h2 className="text-lg font-semibold">Your access</h2>
        {permissions.ok ? (
          <p className="mt-2 text-sm leading-relaxed text-[var(--bomi-text-muted)]">
            {permissions.data.length} effective permission grants are visible. Every action is
            checked again on the server.
          </p>
        ) : (
          <Unavailable result={permissions} />
        )}
      </SurfaceCard>
    </main>
  );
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
