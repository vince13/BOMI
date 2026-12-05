import { apiGet } from "./../lib/api.server";
import { listNodesDetailed, listPermissions } from "./../lib/organisation.server";
import { DataPanel, Unavailable } from "./../components/DataPanel";
import { AppShell } from "./../components/AppShell";
import { PageHeader } from "./../components/PageHeader";
import type { JsonRecord } from "./../lib/records";
export const dynamic = "force-dynamic";
export default async function OwnerWorkspace() {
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
  const nodesInfo = nodes;
  const pending = tasks.ok ? tasks.data.filter((task) => task.status === "submitted") : [];
  return (
    <AppShell>
      <main>
        <PageHeader
          title="Owner workspace"
          description="Connected business status from authorised records. Unavailable access is never converted into zero, and no operating figure is fabricated."
        />
        {!session.ok && <Unavailable result={session} />}
        <section className="mb-4 rounded-xl border border-[var(--bomi-line)] bg-white/60 p-4">
          <p className="text-lg">
            You own the business. BOMI provides the management infrastructure to operate it.
          </p>
          <p className="mt-1 text-sm text-[var(--bomi-muted)]">
            No live client environment or production rollout is implied.
          </p>
        </section>
        <section
          aria-label="Business overview"
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <Metric
            label="Organisational nodes"
            value={String(nodesInfo.nodes.length)}
            available={!nodesInfo.unavailable}
            note={
              nodesInfo.unavailable
                ? "One or more organisation reads are unavailable; no count inferred."
                : "Visible active/inactive nodes; permissions still apply."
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
            note={modules.ok ? "Recorded industry activations." : "No count inferred."}
          />
          <Metric
            label="Pending approvals"
            value={tasks.ok ? String(pending.length) : "Unavailable"}
            available={tasks.ok}
            note={
              tasks.ok
                ? "Submitted workflow tasks; not a claim of full clearance."
                : "workflow.read required."
            }
          />
          <Metric
            label="Recorded exceptions"
            value={exceptions.ok ? String(exceptions.data.length) : "Unavailable"}
            available={exceptions.ok}
            note={
              exceptions.ok
                ? "Existing operational exceptions."
                : "reporting.read required; not zero."
            }
          />
        </section>
        {session.ok && (
          <section className="mt-6 rounded-xl border border-[var(--bomi-line)] bg-white/60 p-4 text-sm">
            <h2 className="font-semibold">Authorised session</h2>
            <p>
              User {session.data.userAccountId}; tenant {session.data.tenantId}. Token is never
              rendered.
            </p>
          </section>
        )}
        <DataPanel
          title="Pending approvals and decisions"
          result={tasks.ok ? { ok: true, data: pending } : tasks}
          columns={[
            "title",
            "status",
            "submitted_by",
            "assignee_user_account_id",
            "scope_type",
            "scope_id",
            "created_at",
          ]}
          empty="No submitted tasks are visible; this does not mean access is granted."
          testId="pending-approvals"
        />
        <DataPanel
          title="Exceptions requiring attention"
          result={exceptions}
          columns={[
            "source_module",
            "source_kind",
            "source_id",
            "description",
            "owner_user_account_id",
            "scope_type",
            "scope_id",
            "created_at",
          ]}
          empty="No recorded exception is visible; unavailable access is shown separately."
          testId="exceptions"
        />
        <DataPanel
          title="What has happened"
          result={audit}
          columns={["occurred_at", "actor_user_account_id", "action", "object_type", "object_id"]}
          empty="No audit event is visible; audit.read may be required."
          testId="audit-summary"
        />
        <DataPanel
          title="Evidence and transaction references"
          result={evidence}
          columns={["created_at", "object_key", "checksum_sha256", "scope_type", "scope_id"]}
          empty="No evidence metadata is visible; evidence bytes are not shown."
        />
        <section className="mt-6 rounded-xl border border-[var(--bomi-line)] bg-white/60 p-4">
          <h2 className="text-lg font-semibold">Effective permissions</h2>
          {permissions.ok ? (
            <p className="mt-2 text-sm">
              {permissions.data.length} active grants visible. Every action is rechecked by BOMI;
              hiding a control is not a security boundary.
            </p>
          ) : (
            <Unavailable result={permissions} />
          )}
        </section>
      </main>
    </AppShell>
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
    <article className="rounded-xl border border-[var(--bomi-line)] bg-white/70 p-4">
      <h2 className="text-sm font-semibold">{label}</h2>
      <p className={`mt-2 text-2xl font-semibold ${available ? "" : "text-amber-800"}`}>{value}</p>
      <p className="mt-1 text-xs text-[var(--bomi-muted)]">{note}</p>
    </article>
  );
}
