import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { ApiException } from "../../../api/api-exception";
import { inviteOrResolveSupabaseUser } from "../../../infrastructure/auth/supabase-admin-invite";
import {
  requirePermission,
  type PermissionScopeType,
} from "./require-permission";

export async function requireMayProvisionTenantMembership(
  client: SessionQueryClient,
): Promise<void> {
  const allowed = await client.query<{ ok: boolean }>(
    `SELECT bomi.actor_may_provision_tenant_membership() AS ok`,
  );
  if (allowed.rows[0]?.ok !== true) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
}

export async function provisionTenantLoginMembership(
  client: SessionQueryClient,
  supabaseUserId: string,
): Promise<string> {
  await requireMayProvisionTenantMembership(client);
  try {
    const result = await client.query<{ account_id: string }>(
      `SELECT bomi.provision_tenant_login_membership($1::uuid) AS account_id`,
      [supabaseUserId],
    );
    const accountId = result.rows[0]?.account_id;
    if (!accountId) {
      throw new ApiException(503, "provisioning_failed", "Membership provisioning failed.");
    }
    return accountId;
  } catch (error) {
    if (error instanceof ApiException) throw error;
    const message = error instanceof Error ? error.message : "";
    if (message.includes("provision_tenant_login_membership")) {
      throw new ApiException(
        503,
        "provisioning_not_available",
        "Tenant membership provisioning is not available until migration 0020 is applied.",
      );
    }
    throw error;
  }
}

export async function inviteTenantMemberByEmail(
  client: SessionQueryClient,
  email: string,
): Promise<{ userAccountId: string; authUserId: string; invited: boolean; email: string }> {
  await requireMayProvisionTenantMembership(client);
  const { authUserId, invited } = await inviteOrResolveSupabaseUser(email);
  const userAccountId = await provisionTenantLoginMembership(client, authUserId);
  return { userAccountId, authUserId, invited, email: email.trim().toLowerCase() };
}

export async function requireManageEmploymentAtScope(
  client: SessionQueryClient,
  scopeType: PermissionScopeType,
  scopeId: string,
): Promise<void> {
  await requirePermission(client, {
    table: "workforce_permission_grants",
    permissionCode: "workforce.manage_employment",
    scopeType,
    scopeId,
  });
}