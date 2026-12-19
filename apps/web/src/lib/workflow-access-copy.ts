export function workflowActionAccessSummary(options: {
  canSubmit: boolean;
  canApprove: boolean;
  canEscalate: boolean;
  canDelegate: boolean;
}): { tone: "info" | "warn"; title: string; body: string } | null {
  const { canSubmit, canApprove, canEscalate, canDelegate } = options;
  const anyAction = canSubmit || canApprove || canEscalate || canDelegate;
  if (anyAction) return null;
  return {
    tone: "info",
    title: "View-only for you right now",
    body: "You can see tasks and history on this page. To submit tasks, record decisions, escalate work, or set up delegations, ask your organisation administrator to give you the appropriate workflow access at your business or branch.",
  };
}

export function workflowSubmittedCardHint(options: {
  canApprove: boolean;
  canEscalate: boolean;
  decidableCount: number;
}): string | null {
  const { canApprove, canEscalate, decidableCount } = options;
  if (!canApprove && !canEscalate) {
    return "You cannot approve or escalate tasks with your current access. An approver or administrator will need to act on submitted items.";
  }
  if (canApprove && decidableCount === 0) {
    return "There are no submitted tasks from other people that you can decide right now. You cannot approve your own submissions.";
  }
  return null;
}