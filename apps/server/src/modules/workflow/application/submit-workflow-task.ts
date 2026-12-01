import type { OrganisationNodeType } from "@bomi/contracts";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

export interface WorkflowTaskRequest {
  title: string;
  scopeType: OrganisationNodeType;
  scopeId: string;
}

export interface WorkflowDecisionRequest {
  taskId: string;
  decision: "approved" | "rejected";
  scopeType: OrganisationNodeType;
  scopeId: string;
}

/**
 * Submits one task. The database checks the session actor's workflow grant.
 * This argument has no actor id. The database records the session as the submitter.
 */
export async function submitWorkflowTask(
  client: SessionQueryClient,
  request: WorkflowTaskRequest,
): Promise<{ ok: true } | { ok: false; reason: "workflow_access_not_granted" }> {
  try {
    await client.query(
      `INSERT INTO workflow_tasks (tenant_id, title, status, scope_type, scope_id)
       SELECT bomi.current_tenant_id(), $1, 'submitted', $2, $3::uuid`,
      [request.title, request.scopeType, request.scopeId],
    );
    return { ok: true };
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? error.code : undefined;
    if (code === "42501" || code === "23514") {
      return { ok: false, reason: "workflow_access_not_granted" };
    }
    throw error;
  }
}

/**
 * Records an explicit decision. The database rejects the submitter and does not read an actor argument.
 */
export async function recordWorkflowDecision(
  client: SessionQueryClient,
  request: WorkflowDecisionRequest,
): Promise<{ ok: true } | { ok: false; reason: "workflow_access_not_granted" }> {
  try {
    await client.query(
      `INSERT INTO workflow_decisions (tenant_id, task_id, decision, scope_type, scope_id)
       SELECT bomi.current_tenant_id(), $1::uuid, $2, $3, $4::uuid`,
      [request.taskId, request.decision, request.scopeType, request.scopeId],
    );
    return { ok: true };
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? error.code : undefined;
    if (code === "42501" || code === "23514") {
      return { ok: false, reason: "workflow_access_not_granted" };
    }
    throw error;
  }
}
