import { apiGet } from "../../../lib/api.server";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { PageHeader } from "../../../components/PageHeader";
import type { JsonRecord } from "../../../lib/records";
export const dynamic = "force-dynamic";
export default async function WorkflowWorkspace() {
  const [nodes, ps, tasks, decisions, delegations, session] = await Promise.all([
    listNodes(),
    listPermissions(),
    apiGet<JsonRecord[]>("/api/v1/workflow/tasks"),
    apiGet<JsonRecord[]>("/api/v1/operational/workflow/decisions"),
    apiGet<JsonRecord[]>("/api/v1/workflow/delegations"),
    apiGet<{ userAccountId: string; tenantId: string }>("/api/v1/auth/session"),
  ]);
  const p = ps.ok ? ps.data : [];
  const submit = canAny(p, "workflow.submit", nodes);
  const approve = canAny(p, "workflow.approve", nodes);
  const escalate = canAny(p, "workflow.escalate", nodes);
  const submitted = tasks.ok ? tasks.data.filter((task) => task.status === "submitted") : [];
  const own = session.ok ? session.data.userAccountId : "";
  const decidable = submitted.filter((task) => task.submitted_by !== own);
  return (
    <main>
      <PageHeader
        title="Workforce and workflow"
        description="Tasks, explicit decisions, escalations and delegations. Submitted is not approved; self-decision remains forbidden. No authority limit is activated."
      />
      <DataPanel
        title="Tasks"
        result={tasks}
        columns={[
          "title",
          "status",
          "submitted_by",
          "assignee_user_account_id",
          "scope_type",
          "scope_id",
          "updated_at",
        ]}
      />
      <DataPanel
        title="Submitted / outstanding actions"
        result={tasks.ok ? { ok: true, data: submitted } : tasks}
        columns={[
          "title",
          "submitted_by",
          "assignee_user_account_id",
          "scope_type",
          "scope_id",
          "created_at",
        ]}
        empty="No submitted tasks are visible."
      />
      <DataPanel
        title="Decision history"
        result={decisions}
        columns={[
          "task_id",
          "decision",
          "owner_user_account_id",
          "scope_type",
          "scope_id",
          "created_at",
        ]}
      />
      <DataPanel
        title="Delegations"
        result={delegations}
        columns={[
          "delegate_user_account_id",
          "principal_user_account_id",
          "permission_id",
          "status",
          "scope_type",
          "scope_id",
        ]}
      />
      {submit && (
        <ApiForm
          title="Submit task"
          endpoint="/api/bomi/workflow/tasks"
          nodes={nodes}
          fields={[{ name: "title", label: "Task title", required: true }]}
          submitLabel="Submit task"
        />
      )}
      {approve && (
        <ApiForm
          title="Record explicit decision"
          endpoint="/api/bomi/workflow/tasks/{taskId}/decisions"
          endpointField="taskId"
          nodes={nodes}
          scope={false}
          fields={[
            { name: "taskId", label: "Task UUID", required: true, type: "uuid" },
            {
              name: "decision",
              label: "Decision",
              type: "select",
              options: ["approved", "rejected"],
            },
            { name: "scopeType", label: "Task scope type", required: true },
            { name: "scopeId", label: "Task scope UUID", required: true, type: "uuid" },
          ]}
          submitLabel="Record decision"
        />
      )}
      {escalate && (
        <ApiForm
          title="Escalate task"
          endpoint="/api/bomi/workflow/tasks/{taskId}/escalations"
          endpointField="taskId"
          endpointToken="{taskId}"
          nodes={nodes}
          scope={false}
          fields={[
            { name: "taskId", label: "Task UUID", required: true, type: "uuid" },
            {
              name: "assigneeUserAccountId",
              label: "Escalation recipient UUID",
              required: true,
              type: "uuid",
            },
            { name: "scopeType", label: "Task scope type", required: true },
            { name: "scopeId", label: "Task scope UUID", required: true, type: "uuid" },
          ]}
          submitLabel="Escalate"
        />
      )}
      <section className="mt-6 rounded-xl border p-4">
        <h2 className="font-semibold">Permission notes</h2>
        <p className="mt-2 text-sm">
          Decision requires `workflow.approve`; escalation requires `workflow.escalate`; submitted
          tasks owned by {own || "you"} are not shown as self-decidable. {decidable.length} non-self
          submitted task(s) are listed above. `workflow.read` is still required for history.
        </p>
      </section>
    </main>
  );
}
