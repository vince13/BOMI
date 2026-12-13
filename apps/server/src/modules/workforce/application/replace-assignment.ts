import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { ApiException } from "../../../api/api-exception";
import {
  requirePermission,
  type PermissionScopeType,
} from "../../organisation/application/require-permission";
import { validateAssignmentTargets, type AssignmentTarget } from "./assignment-targets";

export interface ReplaceAssignmentInput extends AssignmentTarget {
  scopeType: PermissionScopeType;
  scopeId: string;
}

export interface ReplaceAssignmentResult {
  endedAssignmentId: string;
  assignmentId: string;
}

/**
 * End the current assignment and create a new active one. The old row stays in
 * place as history; nothing is overwritten or deleted.
 */
export async function replaceAssignment(
  client: SessionQueryClient,
  assignmentId: string,
  input: ReplaceAssignmentInput,
): Promise<ReplaceAssignmentResult> {
  const existing = await client.query<{
    employment_id: string;
    scope_type: PermissionScopeType;
    scope_id: string;
    status: string;
  }>(
    `SELECT employment_id, scope_type, scope_id, status
       FROM assignments
      WHERE id = $1::uuid`,
    [assignmentId],
  );
  const row = existing.rows[0];
  if (!row || row.status !== "active") {
    throw new ApiException(400, "assignment_not_found", "Active assignment was not found.");
  }

  await requirePermission(client, {
    table: "workforce_permission_grants",
    permissionCode: "workforce.manage_employment",
    scopeType: row.scope_type,
    scopeId: row.scope_id,
  });
  await requirePermission(client, {
    table: "workforce_permission_grants",
    permissionCode: "workforce.manage_employment",
    scopeType: input.scopeType,
    scopeId: input.scopeId,
  });
  await validateAssignmentTargets(client, input.scopeType, input.scopeId, input);

  const ended = await client.query(
    `UPDATE assignments
        SET status = 'ended', updated_at = now()
      WHERE id = $1::uuid AND status = 'active'
      RETURNING id`,
    [assignmentId],
  );
  if (!ended.rows[0]) {
    throw new ApiException(400, "assignment_not_found", "Active assignment was not found.");
  }

  const created = await client.query<{ id: string }>(
    `INSERT INTO assignments (
       tenant_id, employment_id, scope_type, scope_id, department_id, team_id, position_id, status, owner_user_account_id
     )
     VALUES (
       bomi.current_tenant_id(), $1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, $6::uuid, 'active',
       bomi.current_user_account_id()
     )
     RETURNING id`,
    [
      row.employment_id,
      input.scopeType,
      input.scopeId,
      input.departmentId ?? null,
      input.teamId ?? null,
      input.positionId ?? null,
    ],
  );
  return {
    endedAssignmentId: assignmentId,
    assignmentId: created.rows[0]?.id ?? "",
  };
}
