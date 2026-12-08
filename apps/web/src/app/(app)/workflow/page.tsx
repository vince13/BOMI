import { apiGet } from "../../../lib/api.server";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { WorkflowTaskActionForm } from "../../../components/WorkflowTaskActionForm";
import { membersToOptions } from "../../../lib/entity-options";
import { enrichRowLabels, labelMap } from "../../../lib/display-rows";
import { PageHeader } from "../../../components/PageHeader";
import type { JsonRecord } from "../../../lib/records";
export const dynamic = "force-dynamic";
export default async function WorkflowWorkspace() {
  const [nodes, ps, tasks, decisions, delegations, session, members] = await Promise.all([
    listNodes(),
    listPermissions(),
    apiGet<JsonRecord[]>("/api/v1/workflow/tasks"),
    apiGet<JsonRecord[]>("/api/v1/operational/workflow/decisions"),
    apiGet<JsonRecord[]>("/api/v1/workflow/delegations"),
    apiGet<{ userAccountId: string; tenantId: string }>("/api/v1/auth/session"),
    apiGet<JsonRecord[]>("/api/v1/workforce/members"),
  ]);
  const memberOptions = members.ok ? membersToOptions(members.data) : [];
  const p = ps.ok ? ps.data : [];
  const submit = canAny(p, "workflow.submit", nodes);
  const approve = canAny(p, "workflow.approve", nodes);
  const escalate = canAny(p, "workflow.escalate", nodes);
  const submitted = tasks.ok ? tasks.data.filter((task) => task.status === "submitted") : [];
  const own = session.ok ? session.data.userAccountId : "";
  const decidable = submitted.filter((task) => task.submitted_by !== own);
  const actorLabels = members.ok ? labelMap(members.data, "id", ["legal_name", "name"]) : new Map();
  const withActors = (rows: JsonRecord[]) =>
    enrichRowLabels(rows, [
      { sourceKey: "submitted_by", targetKey: "submitted_by_label", lookup: actorLabels },
      {
        sourceKey: "assignee_user_account_id",
        targetKey: "assignee_label",
        lookup: actorLabels,
      },
    ]);
  return (
    <main>
      <PageHeader
        title="Workforce and workflow"
        description="Tasks, explicit decisions, escalations and delegations. Submitted is not approved; self-decision remains forbidden. No authority limit is activated."
      />
      <DataPanel
        title="Tasks"
        result={tasks.ok ? { ok: true as const, data: withActors(tasks.data) } : tasks}
        columns={[
          "title",
          "status",
          "submitted_by_label",
          "assignee_label",
          "scope_type",
          "updated_at",
        ]}
      />
      <DataPanel
        title="Submitted / outstanding actions"
        result={
          tasks.ok ? { ok: true as const, data: withActors(submitted) } : tasks
        }
        columns={["title", "submitted_by_label", "assignee_label", "scope_type", "created_at"]}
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
        <WorkflowTaskActionForm
          title="Record decision"
          endpointTemplate="/api/bomi/workflow/tasks/{taskId}/decisions"
          tasks={decidable}
          memberOptions={memberOptions}
          mode="decision"
        />
      )}
      {escalate && (
        <WorkflowTaskActionForm
          title="Escalate task"
          endpointTemplate="/api/bomi/workflow/tasks/{taskId}/escalations"
          tasks={submitted}
          memberOptions={memberOptions}
          mode="escalate"
        />
      )}
      <section className="mt-6 rounded-xl border p-4">
        <h2 className="font-semibold">Permission notes</h2>
        <p className="mt-2 text-sm">
          Decision requires `workflow.approve`; escalation requires `workflow.escalate`; submitted
          tasks you submitted are not shown as self-decidable. {decidable.length} non-self
          submitted task(s) are listed above. `workflow.read` is still required for history.
        </p>
      </section>
    </main>
  );
}
