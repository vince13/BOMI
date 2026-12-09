import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { ApiException } from "../../../api/api-exception";
import type { PermissionScopeType } from "../../organisation/application/require-permission";
import { requirePermission } from "../../organisation/application/require-permission";

export async function linkWorkforceMemberLogin(
  client: SessionQueryClient,
  memberId: string,
  userAccountId: string,
): Promise<{ ok: true; id: string; userAccountId: string }> {
  const existing = await client.query<{
    scope_type: PermissionScopeType;
    scope_id: string;
    user_account_id: string | null;
  }>(
    `SELECT scope_type, scope_id, user_account_id
       FROM workforce_members
      WHERE id = $1::uuid`,
    [memberId],
  );
  const row = existing.rows[0];
  if (!row) {
    throw new ApiException(400, "workforce_member_not_found", "Staff member was not found.");
  }
  if (row.user_account_id) {
    throw new ApiException(
      400,
      "workforce_member_already_linked",
      "This staff member already has a linked login.",
    );
  }
  await requirePermission(client, {
    table: "workforce_permission_grants",
    permissionCode: "workforce.manage_employment",
    scopeType: row.scope_type,
    scopeId: row.scope_id,
  });
  const memberCheck = await client.query(
    `SELECT 1 AS ok
       FROM tenant_memberships
      WHERE tenant_id = bomi.current_tenant_id()
        AND user_account_id = $1::uuid
        AND status = 'active'`,
    [userAccountId],
  );
  if (!memberCheck.rows[0]) {
    throw new ApiException(
      400,
      "directory_user_not_found",
      "User is not an active member of this tenant.",
    );
  }
  const updated = await client.query<{ id: string }>(
    `UPDATE workforce_members
        SET user_account_id = $2::uuid, updated_at = now()
      WHERE id = $1::uuid AND user_account_id IS NULL
      RETURNING id`,
    [memberId, userAccountId],
  );
  if (!updated.rows[0]) {
    throw new ApiException(400, "workforce_member_link_failed", "Login could not be linked.");
  }
  return { ok: true, id: memberId, userAccountId };
}