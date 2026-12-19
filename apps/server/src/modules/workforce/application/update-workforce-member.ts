import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { ApiException } from "../../../api/api-exception";
import type { PermissionScopeType } from "../../organisation/application/require-permission";
import { requirePermission } from "../../organisation/application/require-permission";
import { recordWorkforceAudit } from "./record-workforce-audit";
import { linkWorkforceMemberLogin } from "./link-workforce-member";

export type WorkforceMemberPatch = {
  userAccountId?: string;
  legalName?: string;
  status?: "active" | "archived";
};

export async function updateWorkforceMember(
  client: SessionQueryClient,
  memberId: string,
  patch: WorkforceMemberPatch,
): Promise<{ ok: true; id: string }> {
  const keys = Object.keys(patch).filter(
    (key) => patch[key as keyof WorkforceMemberPatch] !== undefined,
  );
  if (keys.length === 0) {
    throw new ApiException(400, "validation_failed", "No changes were provided.");
  }

  if (patch.userAccountId !== undefined && patch.legalName === undefined && patch.status === undefined) {
    await linkWorkforceMemberLogin(client, memberId, patch.userAccountId);
    return { ok: true, id: memberId };
  }

  const existing = await client.query<{
    legal_name: string;
    status: string;
    scope_type: PermissionScopeType;
    scope_id: string;
    user_account_id: string | null;
  }>(
    `SELECT legal_name, status, scope_type, scope_id, user_account_id
       FROM workforce_members
      WHERE id = $1::uuid`,
    [memberId],
  );
  const row = existing.rows[0];
  if (!row) {
    throw new ApiException(400, "workforce_member_not_found", "Staff member was not found.");
  }

  await requirePermission(client, {
    table: "workforce_permission_grants",
    permissionCode: "workforce.manage_employment",
    scopeType: row.scope_type,
    scopeId: row.scope_id,
  });

  if (patch.userAccountId !== undefined) {
    await linkWorkforceMemberLogin(client, memberId, patch.userAccountId);
  }

  const nextLegalName = patch.legalName?.trim() ?? row.legal_name;
  const nextStatus = patch.status ?? row.status;

  const updated = await client.query<{ id: string }>(
    `UPDATE workforce_members
        SET legal_name = $2,
            status = $3,
            updated_at = now()
      WHERE id = $1::uuid
      RETURNING id`,
    [memberId, nextLegalName, nextStatus],
  );
  if (!updated.rows[0]) {
    throw new ApiException(400, "workforce_member_update_failed", "Staff record could not be updated.");
  }

  const changes: Record<string, unknown> = {};
  if (patch.legalName !== undefined && patch.legalName.trim() !== row.legal_name) {
    changes.legalName = { from: row.legal_name, to: nextLegalName };
  }
  if (patch.status !== undefined && patch.status !== row.status) {
    changes.status = { from: row.status, to: nextStatus };
  }

  if (Object.keys(changes).length > 0) {
    await recordWorkforceAudit(client, {
      action: "workforce.member.updated",
      objectType: "workforce_member",
      objectId: memberId,
      scopeType: row.scope_type,
      scopeId: row.scope_id,
      payload: changes,
    });
  }

  return { ok: true, id: memberId };
}