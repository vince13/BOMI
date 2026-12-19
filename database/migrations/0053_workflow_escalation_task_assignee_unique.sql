-- One escalation row per (task, assignee): re-escalating to the same person adds audit noise
-- without changing who is named on the task.

CREATE UNIQUE INDEX workflow_escalations_task_assignee_unique
  ON workflow_escalations (tenant_id, task_id, assignee_user_account_id);