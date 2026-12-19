import { apiGet } from "../../../lib/api.server";
import { canAny, listNodes, listPermissions } from "../../../lib/organisation.server";
import { DataPanel } from "../../../components/DataPanel";
import { ApiForm } from "../../../components/ApiForm";
import { WorkflowTaskActionForm } from "../../../components/WorkflowTaskActionForm";
import {
  membersToUserAccountOptions,
  mergeUserAccountOptions,
} from "../../../lib/entity-options";
import { WorkflowDelegationForm } from "../../../components/WorkflowDelegationForm";
import type { PermissionOption } from "../../../components/PermissionPicker";
import { enrichRowLabels, labelMap } from "../../../lib/display-rows";
import { PageHeader } from "../../../components/PageHeader";
import { ContentSection } from "../../../components/ContentSection";
import { Callout } from "../../../components/Callout";
import type { JsonRecord } from "../../../lib/records";
import {
  buildUserAccountLabelMap,
  workflowActorLabel,
} from "../../../lib/workflow-directory-labels";
import {
  workflowActionAccessSummary,
  workflowSubmittedCardHint,
} from "../../../lib/workflow-access-copy";
import { hasManageGrantsAtTenant } from "../../../lib/onboarding-permissions";

export const dynamic = "force-dynamic";

function enrichTasks(
  rows: JsonRecord[],
  userLabels: Map<string, string>,
): JsonRecord[] {
  return rows.map((row) => ({
    ...row,
    submitted_by_label: workflowActorLabel(row.submitted_by, userLabels),
    assignee_label: workflowActorLabel(row.assignee_user_account_id, userLabels),
  }));
}

export default async function WorkflowWorkspace() {
  const [
    nodes,
    ps,
    tasks,
    decisions,
    delegations,
    escalations,
    session,
    members,
    permCatalogue,
    workflowGrants,
  ] = await Promise.all([
      listNodes(),
      listPermissions(),
      apiGet<JsonRecord[]>("/api/v1/workflow/tasks"),
      apiGet<JsonRecord[]>("/api/v1/operational/workflow/decisions"),
      apiGet<JsonRecord[]>("/api/v1/workflow/delegations"),
      apiGet<JsonRecord[]>("/api/v1/workflow/escalations"),
      apiGet<{ userAccountId: string; tenantId: string }>("/api/v1/auth/session"),
      apiGet<JsonRecord[]>("/api/v1/workforce/members"),
      apiGet<JsonRecord[]>("/api/v1/operational/permissions/workflow-catalogue"),
      apiGet<
        {
          actor_user_account_id: string;
          code: string;
          scope_type: string;
          scope_id: string | null;
        }[]
      >("/api/v1/operational/workflow/active-grants"),
    ]);

  const perms = ps.ok ? ps.data : [];
  const canSubmit = canAny(perms, "workflow.submit", nodes);
  const canApprove = canAny(perms, "workflow.approve", nodes);
  const canEscalate = canAny(perms, "workflow.escalate", nodes);
  const canDelegate = canAny(perms, "workflow.delegate", nodes);

  const directoryResult = hasManageGrantsAtTenant(perms)
    ? await apiGet<JsonRecord[]>("/api/v1/organisation/directory/user-accounts")
    : null;
  const directoryRows = directoryResult?.ok ? directoryResult.data : [];

  const userLabels = buildUserAccountLabelMap(
    members.ok ? members.data : [],
    directoryRows,
  );

  const userAccountOptions = mergeUserAccountOptions(
    members.ok ? membersToUserAccountOptions(members.data) : [],
    directoryRows.map((row) => ({
      id: String(row.id),
      label: String(row.display_label ?? row.id),
      detail: row.email ? String(row.email) : undefined,
    })),
  );
  const workflowPermissionOptions: PermissionOption[] = permCatalogue.ok
    ? permCatalogue.data.map((row) => ({
        id: String(row.id),
        code: String(row.code ?? row.id),
        name: String(row.name ?? row.code ?? row.id),
        description: typeof row.description === "string" ? row.description : "",
      }))
    : [];
  const workflowGrantRows = workflowGrants.ok ? workflowGrants.data : [];
  const priorEscalationRows = escalations.ok
    ? escalations.data.map((row) => ({
        task_id: String(row.task_id),
        assignee_user_account_id: String(row.assignee_user_account_id),
      }))
    : [];

  const submitted = tasks.ok ? tasks.data.filter((task) => task.status === "submitted") : [];
  const own = session.ok ? session.data.userAccountId : "";
  const decidable = submitted.filter((task) => task.submitted_by !== own);

  const taskLabels = tasks.ok ? labelMap(tasks.data, "id", ["title"]) : new Map();
  const permLabels = permCatalogue.ok ? labelMap(permCatalogue.data, "id", ["code"]) : new Map();

  const decisionsDisplay = decisions.ok
    ? enrichRowLabels(
        enrichTasks(decisions.data, userLabels).map((row) => ({
          ...row,
          decider_label: workflowActorLabel(row.owner_user_account_id, userLabels),
        })),
        [{ sourceKey: "task_id", targetKey: "task_label", lookup: taskLabels }],
      )
    : [];

  const delegationsDisplay = delegations.ok
    ? delegations.data.map((row) => ({
        ...row,
        delegate_label: workflowActorLabel(row.delegate_user_account_id, userLabels),
        principal_label: workflowActorLabel(row.principal_user_account_id, userLabels),
        permission_label:
          permLabels.get(String(row.permission_id ?? "")) ?? String(row.permission_id ?? "–"),
      }))
    : [];

  const tasksDisplay = tasks.ok ? enrichTasks(tasks.data, userLabels) : [];
  const submittedDisplay = enrichTasks(submitted, userLabels);

  const accessSummary = workflowActionAccessSummary({
    canSubmit,
    canApprove,
    canEscalate,
    canDelegate,
  });
  const submittedHint = workflowSubmittedCardHint({
    canApprove,
    canEscalate,
    decidableCount: decidable.length,
  });

  const submitForm = (
    <ApiForm
      title="Submit task"
      endpoint="/api/bomi/workflow/tasks"
      nodes={nodes}
      fields={[{ name: "title", label: "Task title", required: true }]}
      submitLabel="Submit task"
    />
  );

  return (
    <main>
      <PageHeader
        title="Workforce and workflow"
        description="Tasks, explicit decisions, escalations and delegations. Submitted is not approved; you cannot decide your own submissions."
      />

      {accessSummary ? (
        <Callout tone={accessSummary.tone} title={accessSummary.title}>
          {accessSummary.body}
        </Callout>
      ) : null}

      <ContentSection title="Tasks & approvals">
        <DataPanel
          title="All tasks"
          className="mt-0"
          result={tasks.ok ? { ok: true as const, data: tasksDisplay } : tasks}
          columns={[
            "title",
            "status",
            "submitted_by_label",
            "assignee_label",
            "scope_type",
            "updated_at",
          ]}
          create={
            canSubmit ? { label: "Submit task", form: submitForm } : undefined
          }
        />
        <DataPanel
          title="Submitted / needs action"
          className="mt-0"
          result={
            tasks.ok ? { ok: true as const, data: submittedDisplay } : tasks
          }
          columns={["title", "submitted_by_label", "assignee_label", "scope_type", "created_at"]}
          empty="No submitted tasks are visible."
          create={
            (canApprove && decidable.length > 0) || (canEscalate && submitted.length > 0)
              ? {
                  label: "Take action",
                  form: (
                    <div className="flex flex-col gap-6">
                      {canApprove && decidable.length > 0 ? (
                        <WorkflowTaskActionForm
                          title="Record decision"
                          endpointTemplate="/api/bomi/workflow/tasks/{taskId}/decisions"
                          tasks={decidable}
                          memberOptions={userAccountOptions}
                          workflowGrants={workflowGrantRows}
                          priorEscalations={priorEscalationRows}
                          mode="decision"
                        />
                      ) : null}
                      {canEscalate && submitted.length > 0 ? (
                        <WorkflowTaskActionForm
                          title="Escalate task"
                          endpointTemplate="/api/bomi/workflow/tasks/{taskId}/escalations"
                          tasks={submitted}
                          memberOptions={userAccountOptions}
                          workflowGrants={workflowGrantRows}
                          priorEscalations={priorEscalationRows}
                          mode="escalate"
                        />
                      ) : null}
                    </div>
                  ),
                }
              : undefined
          }
        />
        {submittedHint ? (
          <p className="text-sm leading-relaxed text-[var(--bomi-text-muted)]">{submittedHint}</p>
        ) : null}
      </ContentSection>

      <ContentSection title="History">
        <DataPanel
          title="Decisions"
          className="mt-0"
          result={decisions.ok ? { ok: true as const, data: decisionsDisplay } : decisions}
          columns={["task_label", "decision", "decider_label", "scope_type", "created_at"]}
        />
        <DataPanel
          title="Delegations"
          className="mt-0"
          result={delegations.ok ? { ok: true as const, data: delegationsDisplay } : delegations}
          columns={["delegate_label", "principal_label", "permission_label", "status", "scope_type"]}
          create={
            canDelegate
              ? {
                  label: "Add delegation",
                  form: (
                    <WorkflowDelegationForm
                      endpoint="/api/bomi/workflow/delegations"
                      nodes={nodes}
                      memberOptions={userAccountOptions}
                      workflowPermissions={workflowPermissionOptions}
                    />
                  ),
                }
              : undefined
          }
        />
      </ContentSection>
    </main>
  );
}