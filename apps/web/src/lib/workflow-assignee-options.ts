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
): EntityOption[] {
  const anyGrant = userIdsWithAnyWorkflowGrant(grants);
  const atScope = taskScope
    ? userIdsWithWorkflowAtScope(grants, taskScope.scopeType, taskScope.scopeId)
    : null;

  return options.map((opt) => {
    if (!anyGrant.has(opt.id)) {
      return { ...opt, disabled: true, detail: NO_WORKFLOW_ANYWHERE };
    }
    if (atScope && !atScope.has(opt.id)) {
      return { ...opt, disabled: true, detail: NO_WORKFLOW_AT_SCOPE };
    }
    return opt;
  });
}