import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { ApiException } from "../../../api/api-exception";
import { applyRoleTemplate } from "../../organisation/application/apply-role-template";
import {
  inviteTenantMemberByEmail,
  requireManageEmploymentAtScope,
} from "../../organisation/application/provision-tenant-member";
import { getRoleTemplate } from "../../organisation/application/role-templates";
import { recordEmployment } from "./record-employment";
import type { OrganisationNodeType } from "@bomi/contracts";

export interface StaffOnboardingInput {
  email: string;
  legalName: string;
  scopeType: OrganisationNodeType;
  scopeId: string;
  roleTemplateId?: string;
}

export async function onboardStaffMember(
  client: SessionQueryClient,
  input: StaffOnboardingInput,
): Promise<{
  userAccountId: string;
  workforceMemberId: string;
  employmentId: string;
  invited: boolean;
  roleTemplateApplied?: { inserted: number; skipped: number };
}> {
  await requireManageEmploymentAtScope(client, input.scopeType, input.scopeId);
  const invite = await inviteTenantMemberByEmail(client, input.email);
  const ownerRes = await client.query<{ actor: string }>(
    `SELECT bomi.current_user_account_id()::text AS actor`,
  );
  const ownerId = ownerRes.rows[0]?.actor;
  if (!ownerId) throw new ApiException(403, "permission_denied", "Permission is not granted.");

  const member = await client.query<{ id: string }>(
    `INSERT INTO workforce_members (
       tenant_id, legal_name, user_account_id, status, scope_type, scope_id, owner_user_account_id
     )
     VALUES (bomi.current_tenant_id(), $1, $2::uuid, 'active', $3, $4::uuid, $5::uuid)
     RETURNING id`,
    [input.legalName, invite.userAccountId, input.scopeType, input.scopeId, ownerId],
  );
  const workforceMemberId = member.rows[0]?.id;
  if (!workforceMemberId) {
    throw new ApiException(400, "workforce_member_create_failed", "Staff record could not be created.");
  }

  const employment = await recordEmployment(client, {
    workforceMemberId,
    status: "active",
    scopeType: input.scopeType,
    scopeId: input.scopeId,
  });
  if (!employment.ok) {
    throw new ApiException(403, "workforce_access_not_granted", "Permission is not granted.");
  }

  let roleTemplateApplied: { inserted: number; skipped: number } | undefined;
  if (input.roleTemplateId) {
    const template = getRoleTemplate(input.roleTemplateId);
    if (!template) {
      throw new ApiException(400, "role_template_not_found", "Role template was not found.");
    }
    const scopeType = template.scopeKind === "tenant" ? "tenant" : "business";
    const scopeId = template.scopeKind === "tenant" ? null : input.scopeId;
    const applied = await applyRoleTemplate(client, {
      templateId: input.roleTemplateId,
      actorUserAccountId: invite.userAccountId,
      scopeType,
      scopeId,
    });
    roleTemplateApplied = { inserted: applied.inserted, skipped: applied.skipped };
  }

  return {
    userAccountId: invite.userAccountId,
    workforceMemberId,
    employmentId: employment.id,
    invited: invite.invited,
    roleTemplateApplied,
  };
}