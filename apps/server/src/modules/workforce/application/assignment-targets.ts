import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { ApiException } from "../../../api/api-exception";

export interface AssignmentTarget {
  departmentId?: string | null;
  teamId?: string | null;
  positionId?: string | null;
}

export function hasAssignmentTarget(target: AssignmentTarget): boolean {
  return Boolean(target.departmentId || target.teamId || target.positionId);
}

export async function assertNodeInScope(
  client: SessionQueryClient,
  table: "positions" | "departments" | "teams",
  id: string,
  scopeType: string,
  scopeId: string,
): Promise<void> {
  const result = await client.query<{ scope_type: string; scope_id: string }>(
    `SELECT scope_type, scope_id FROM ${table} WHERE id = $1::uuid`,
    [id],
  );
  const row = result.rows[0];
  if (!row || row.scope_type !== scopeType || row.scope_id !== scopeId) {
    throw new ApiException(400, "scope_mismatch", "The selected record is not at this scope.");
  }
}

export async function validateAssignmentTargets(
  client: SessionQueryClient,
  scopeType: string,
  scopeId: string,
  target: AssignmentTarget,
): Promise<void> {
  if (!hasAssignmentTarget(target)) {
    throw new ApiException(
      400,
      "assignment_target_required",
      "Choose a department, team or position for the assignment.",
    );
  }
  if (target.positionId) {
    await assertNodeInScope(client, "positions", target.positionId, scopeType, scopeId);
  }
  if (target.departmentId) {
    await assertNodeInScope(client, "departments", target.departmentId, scopeType, scopeId);
  }
  if (target.teamId) {
    await assertNodeInScope(client, "teams", target.teamId, scopeType, scopeId);
  }
  if (target.teamId && target.departmentId) {
    const team = await client.query<{ department_id: string }>(
      "SELECT department_id FROM teams WHERE id = $1::uuid",
      [target.teamId],
    );
    if (team.rows[0]?.department_id !== target.departmentId) {
      throw new ApiException(
        400,
        "team_department_mismatch",
        "The team does not belong to the selected department.",
      );
    }
  }
}
