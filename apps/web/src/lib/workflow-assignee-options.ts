import type { EntityOption } from "./entity-options";

export type WorkflowActiveGrantRow = {
  actor_user_account_id: string;
  code: string;
  scope_type: string;
  scope_id: string | null;
};

const NO_WORKFLOW_ANYWHERE = "No workflow access — grant permissions under Access management.";
const NO_WORKFLOW_AT_SCOPE =
  "No workflow access at this task scope — grant workflow permissions at this node.";
const ALREADY_ESCALATED = "Already escalated to this person for this task.";

export type PriorEscalationRow = {
  task_id: string;
  assignee_user_account_id: string;
};

export function assigneeIdsAlreadyEscalatedForTask(
  taskId: string,
  prior: readonly PriorEscalationRow[],
): Set<string> {
  const ids = new Set<string>();
  for (const row of prior) {
    if (String(row.task_id) === taskId) ids.add(String(row.assignee_user_account_id));
  }
  return ids;
}

function scopeKey(scopeType: string, scopeId: string | null): string {
  return `${scopeType}\0${scopeId ?? ""}`;
}

/** Users with any active workflow.* grant in the tenant. */
export function userIdsWithAnyWorkflowGrant(grants: readonly WorkflowActiveGrantRow[]): Set<string> {
  const ids = new Set<string>();
  for (const row of grants) {
    if (row.code.startsWith("workflow.")) ids.add(row.actor_user_account_id);
  }
  return ids;
}

/** Users with any workflow.* grant at an exact organisational node. */
export function userIdsWithWorkflowAtScope(
  grants: readonly WorkflowActiveGrantRow[],
  scopeType: string,
  scopeId: string,
): Set<string> {
  const key = scopeKey(scopeType, scopeId);
  const ids = new Set<string>();
  for (const row of grants) {
    if (!row.code.startsWith("workflow.")) continue;
    if (scopeKey(row.scope_type, row.scope_id) === key) ids.add(row.actor_user_account_id);
  }
  return ids;
}

export function userHasWorkflowAtScope(
  grants: readonly WorkflowActiveGrantRow[],
  userAccountId: string,
  scopeType: string,
  scopeId: string,
): boolean {
  return userIdsWithWorkflowAtScope(grants, scopeType, scopeId).has(userAccountId);
}

/**
 * Escalation recipients need workflow access at the task node so they can see the task in /workflow.
 */
export function annotateEscalationRecipientOptions(
  options: readonly EntityOption[],
  grants: readonly WorkflowActiveGrantRow[],
  taskScope?: { scopeType: string; scopeId: string },
  priorEscalations?: { taskId: string; rows: readonly PriorEscalationRow[] },
): EntityOption[] {
  const anyGrant = userIdsWithAnyWorkflowGrant(grants);
  const atScope = taskScope
    ? userIdsWithWorkflowAtScope(grants, taskScope.scopeType, taskScope.scopeId)
    : null;
  const alreadyEscalated =
    priorEscalations != null
      ? assigneeIdsAlreadyEscalatedForTask(priorEscalations.taskId, priorEscalations.rows)
      : null;

  return options.map((opt) => {
    if (alreadyEscalated?.has(opt.id)) {
      return { ...opt, disabled: true, detail: ALREADY_ESCALATED };
    }
    if (!anyGrant.has(opt.id)) {
      return { ...opt, disabled: true, detail: NO_WORKFLOW_ANYWHERE };
    }
    if (atScope && !atScope.has(opt.id)) {
      return { ...opt, disabled: true, detail: NO_WORKFLOW_AT_SCOPE };
    }
    return opt;
  });
}

export function escalationRecipientIsAllowed(
  grants: readonly WorkflowActiveGrantRow[],
  priorEscalations: readonly PriorEscalationRow[],
  taskId: string,
  scopeType: string,
  scopeId: string,
  assigneeUserAccountId: string,
): boolean {
  if (assigneeIdsAlreadyEscalatedForTask(taskId, priorEscalations).has(assigneeUserAccountId)) {
    return false;
  }
  return userHasWorkflowAtScope(grants, assigneeUserAccountId, scopeType, scopeId);
}