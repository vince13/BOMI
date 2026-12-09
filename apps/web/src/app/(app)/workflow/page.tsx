import { apiGet } from "../../../lib/api.server";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { WorkflowTaskActionForm } from "../../../components/WorkflowTaskActionForm";
import { membersToOptions, permissionsToOptions } from "../../../lib/entity-options";
import { WorkflowDelegationForm } from "../../../components/WorkflowDelegationForm";
import { enrichRowLabels, labelMap } from "../../../lib/display-rows";
import { PageHeader } from "../../../components/PageHeader";
import type { JsonRecord } from "../../../lib/records";
export const dynamic = "force-dynamic";
export default async function WorkflowWorkspace() {
  const [nodes, ps, tasks, decisions, delegations, session, members, permCatalogue] =
    await Promise.all([
      listNodes(),
      listPermissions(),
      apiGet<JsonRecord[]>("/api/v1/workflow/tasks"),
      apiGet<JsonRecord[]>("/api/v1/operational/workflow/decisions"),
      apiGet<JsonRecord[]>("/api/v1/workflow/delegations"),
      apiGet<{ userAccountId: string; tenantId: string }>("/api/v1/auth/session"),
      apiGet<JsonRecord[]>("/api/v1/workforce/members"),
      apiGet<JsonRecord[]>("/api/v1/operational/permissions/workflow-catalogue"),
    ]);
  const memberOptions = members.ok ? membersToOptions(members.data) : [];
  const permissionOptions = permCatalogue.ok ? permissionsToOptions(permCatalogue.data) : [];
  const p = ps.ok ? ps.data : [];
  const submit = canAny(p, "workflow.submit", nodes);
  const approve = canAny(p, "workflow.approve", nodes);
  const escalate = canAny(p, "workflow.escalate", nodes);
  const delegate = canAny(p, "workflow.delegate", nodes);
  const submitted = tasks.ok ? tasks.data.filter((task) => task.status === "submitted") : [];
  const own = session.ok ? session.data.userAccountId : "";
  const decidable = submitted.filter((task) => task.submitted_by !== own);
  const actorLabels = members.ok ? labelMap(members.data, "id", ["legal_name", "name"]) : new Map();
  const taskLabels = tasks.ok ? labelMap(tasks.data, "id", ["title"]) : new Map();
  const permLabels = permCatalogue.ok ? labelMap(permCatalogue.data, "id", ["code"]) : new Map();
  const withActors = (rows: JsonRecord[]) =>
    enrichRowLabels(rows, [
      { sourceKey: "submitted_by", targetKey: "submitted_by_label", lookup: actorLabels },
      {
        sourceKey: "assignee_user_account_id",
        targetKey: "assignee_label",
        lookup: actorLabels,
      },
    ]);
  const decisionsDisplay = decisions.ok
    ? enrichRowLabels(withActors(decisions.data), [
        { sourceKey: "task_id", targetKey: "task_label", lookup: taskLabels },
        { sourceKey: "owner_user_account_id", targetKey: "decider_label", lookup: actorLabels },
      ])
    : [];
  const delegationsDisplay = delegations.ok
    ? enrichRowLabels(delegations.data, [
        { sourceKey: "delegate_user_account_id", targetKey: "delegate_label", lookup: actorLabels },
        { sourceKey: "principal_user_account_id", targetKey: "principal_label", lookup: actorLabels },
        { sourceKey: "permission_id", targetKey: "permission_label", lookup: permLabels },
      ])
    : [];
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
        result={decisions.ok ? { ok: true as const, data: decisionsDisplay } : decisions}
        columns={["task_label", "decision", "decider_label", "scope_type", "created_at"]}
      />
      <DataPanel
        title="Delegations"
        result={delegations.ok ? { ok: true as const, data: delegationsDisplay } : delegations}
        columns={["delegate_label", "principal_label", "permission_label", "status", "scope_type"]}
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
      {delegate && (
        <WorkflowDelegationForm
          endpoint="/api/bomi/workflow/delegations"
          nodes={nodes}
          memberOptions={memberOptions}
          permissionOptions={permissionOptions}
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
