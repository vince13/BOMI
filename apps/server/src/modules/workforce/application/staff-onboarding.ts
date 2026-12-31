import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { ApiException } from "../../../api/api-exception";
import { applyRoleTemplate } from "../../organisation/application/apply-role-template";
import {
  inviteTenantMemberByEmail,
  requireManageEmploymentAtScope,
} from "../../organisation/application/provision-tenant-member";
import { getRoleTemplate } from "../../organisation/application/role-templates";
import {
  grantCustomPermissions,
  planCustomGrants,
} from "../../organisation/application/custom-grants";
import { assertScopeWithinOperatingBusiness } from "../../organisation/application/operating-context-enforcement";
import {
  requireAccessManageGrants,
  requirePermission,
} from "../../organisation/application/require-permission";
import { recordEmployment } from "./record-employment";
import { assertNodeInScope } from "./assignment-targets";
import type { OrganisationNodeType } from "@bomi/contracts";

export interface StaffOnboardingInput {
  email: string;
  legalName: string;
  scopeType: OrganisationNodeType;
  scopeId: string;
  roleTemplateId?: string;
  positionId?: string;
  positionTitle?: string;
  positionResponsibility?: string;
  departmentId?: string;
  teamId?: string;
  permissionCodes?: readonly string[];
}

export async function onboardStaffMember(
  client: SessionQueryClient,
  input: StaffOnboardingInput,
): Promise<{
  userAccountId: string;
  workforceMemberId: string;
  employmentId: string;
  assignmentId?: string;
  positionId?: string;
  invited: boolean;
  reusedMember: boolean;
  reusedEmployment: boolean;
  assignmentReused: boolean;
  roleTemplateApplied?: { inserted: number; skipped: number };
  permissionsApplied?: { inserted: number; skipped: number };
}> {
  await requireManageEmploymentAtScope(client, input.scopeType, input.scopeId);
  await assertScopeWithinOperatingBusiness(client, input.scopeType, input.scopeId);

  // Validate everything that can fail before sending the external invitation.
  if (input.positionId) {
    await assertNodeInScope(client, "positions", input.positionId, input.scopeType, input.scopeId);
  }
  if (input.departmentId) {
    await assertNodeInScope(
      client,
      "departments",
      input.departmentId,
      input.scopeType,
      input.scopeId,
    );
  }
  if (input.teamId) {
    await assertNodeInScope(client, "teams", input.teamId, input.scopeType, input.scopeId);
  }
  let template = undefined;
  if (input.roleTemplateId) {
    template = getRoleTemplate(input.roleTemplateId);
    if (!template) {
      throw new ApiException(400, "role_template_not_found", "Role template was not found.");
    }
    if (template.scopeKind !== "business") {
      throw new ApiException(
        400,
        "role_template_scope",
        "Tenant-wide templates are applied after invitation from Access & permissions.",
      );
    }
    if (input.scopeType !== "business") {
      throw new ApiException(
        400,
        "role_template_scope",
        "Business role templates need a business scope.",
      );
    }
    await requireAccessManageGrants(client, "business", input.scopeId);
  }
  const codes = [...new Set(input.permissionCodes ?? [])];
  if (codes.length > 0) {
    planCustomGrants({
      actorUserAccountId: "pending-invite",
      permissionCodes: codes,
      scopeType: input.scopeType,
      scopeId: input.scopeId,
    });
    await requireAccessManageGrants(client, input.scopeType, input.scopeId);
    if (codes.includes("audit.read")) {
      await requireAccessManageGrants(client, "tenant", null);
    }
  }
  if (input.positionTitle && !input.positionId) {
    await requirePermission(client, {
      table: "workforce_permission_grants",
      permissionCode: "workforce.manage_structure",
      scopeType: input.scopeType,
      scopeId: input.scopeId,
    });
  }

  const invite = await inviteTenantMemberByEmail(client, input.email);
  const ownerRes = await client.query<{ actor: string }>(
    `SELECT bomi.current_user_account_id()::text AS actor`,
  );
  const ownerId = ownerRes.rows[0]?.actor;
  if (!ownerId) throw new ApiException(403, "permission_denied", "Permission is not granted.");

  const existingMember = await client.query<{ id: string; status: string }>(
    `SELECT id, status FROM workforce_members
      WHERE tenant_id = bomi.current_tenant_id()
        AND user_account_id = $1::uuid
      ORDER BY created_at
      LIMIT 1`,
    [invite.userAccountId],
  );
  let workforceMemberId = existingMember.rows[0]?.id;
  const reusedMember = Boolean(workforceMemberId);
  if (workforceMemberId) {
    if (existingMember.rows[0]?.status !== "active") {
      throw new ApiException(
        400,
        "workforce_member_archived",
        "This login is linked to an archived staff record. Reactivate it from People before inviting again.",
      );
    }
  } else {
    const member = await client.query<{ id: string }>(
      `INSERT INTO workforce_members (
         tenant_id, legal_name, user_account_id, status, scope_type, scope_id, owner_user_account_id
       )
       VALUES (bomi.current_tenant_id(), $1, $2::uuid, 'active', $3, $4::uuid, $5::uuid)
       RETURNING id`,
      [input.legalName, invite.userAccountId, input.scopeType, input.scopeId, ownerId],
    );
    workforceMemberId = member.rows[0]?.id;
    if (!workforceMemberId) {
      throw new ApiException(
        400,
        "workforce_member_create_failed",
        "Staff record could not be created.",
      );
    }
  }

  let employmentId: string;
  let reusedEmployment = false;
  const existingEmployment = await client.query<{ id: string }>(
    `SELECT id FROM employments
      WHERE tenant_id = bomi.current_tenant_id()
        AND workforce_member_id = $1::uuid
        AND scope_type = $2
        AND scope_id = $3::uuid
        AND status = 'active'
      ORDER BY created_at DESC
      LIMIT 1`,
    [workforceMemberId, input.scopeType, input.scopeId],
  );
  if (existingEmployment.rows[0]) {
    employmentId = existingEmployment.rows[0].id;
    reusedEmployment = true;
  } else {
    const employment = await recordEmployment(client, {
      workforceMemberId,
      status: "active",
      scopeType: input.scopeType,
      scopeId: input.scopeId,
      roleTemplateId: input.roleTemplateId ?? null,
    });
    if (!employment.ok) {
      throw new ApiException(403, "workforce_access_not_granted", "Permission is not granted.");
    }
    employmentId = employment.id;
  }

  let positionId = input.positionId;
  if (!positionId && input.positionTitle) {
    const existing = await client.query<{ id: string }>(
      `SELECT id FROM positions
        WHERE tenant_id = bomi.current_tenant_id()
          AND name = $1 AND scope_type = $2 AND scope_id = $3::uuid
        LIMIT 1`,
      [input.positionTitle, input.scopeType, input.scopeId],
    );
    positionId = existing.rows[0]?.id;
    if (!positionId) {
      const created = await client.query<{ id: string }>(
        `INSERT INTO positions (tenant_id, department_id, name, responsibility, status, scope_type, scope_id, owner_user_account_id)
         VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3, 'active', $4, $5::uuid, bomi.current_user_account_id())
         RETURNING id`,
        [
          input.departmentId ?? null,
          input.positionTitle,
          input.positionResponsibility ?? "Role defined when the person was invited.",
          input.scopeType,
          input.scopeId,
        ],
      );
      positionId = created.rows[0]?.id;
    }
  }

  let assignmentId: string | undefined;
  let assignmentReused = false;
  if (input.departmentId || input.teamId || positionId) {
    const existingAssignment = await client.query<{ id: string }>(
      `SELECT id FROM assignments
        WHERE tenant_id = bomi.current_tenant_id()
          AND employment_id = $1::uuid
          AND scope_type = $2
          AND scope_id = $3::uuid
          AND status = 'active'
          AND department_id IS NOT DISTINCT FROM $4::uuid
          AND team_id IS NOT DISTINCT FROM $5::uuid
          AND position_id IS NOT DISTINCT FROM $6::uuid
        LIMIT 1`,
      [
        employmentId,
        input.scopeType,
        input.scopeId,
        input.departmentId ?? null,
        input.teamId ?? null,
        positionId ?? null,
      ],
    );
    if (existingAssignment.rows[0]) {
      assignmentId = existingAssignment.rows[0].id;
      assignmentReused = true;
    } else {
      const assignment = await client.query<{ id: string }>(
        `INSERT INTO assignments (tenant_id, employment_id, scope_type, scope_id, department_id, team_id, position_id, status, owner_user_account_id)
         VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, $6::uuid, 'active', bomi.current_user_account_id())
         RETURNING id`,
        [
          employmentId,
          input.scopeType,
          input.scopeId,
          input.departmentId ?? null,
          input.teamId ?? null,
          positionId ?? null,
        ],
      );
      assignmentId = assignment.rows[0]?.id;
    }
  }

  let roleTemplateApplied: { inserted: number; skipped: number } | undefined;
  if (template && input.roleTemplateId) {
    await client.query(`UPDATE employments SET role_template_id = $2 WHERE id = $1::uuid`, [
      employmentId,
      input.roleTemplateId,
    ]);
    const applied = await applyRoleTemplate(client, {
      templateId: input.roleTemplateId,
      actorUserAccountId: invite.userAccountId,
      scopeType: "business",
      scopeId: input.scopeId,
    });
    roleTemplateApplied = { inserted: applied.inserted, skipped: applied.skipped };
  }

  let permissionsApplied: { inserted: number; skipped: number } | undefined;
  if (codes.length > 0) {
    const ownerRes = await client.query<{ actor: string }>(
      `SELECT bomi.current_user_account_id()::text AS actor`,
    );
    const ownerId = ownerRes.rows[0]?.actor;
    if (!ownerId) throw new ApiException(403, "permission_denied", "Permission is not granted.");
    const applied = await grantCustomPermissions(
      client,
      {
        actorUserAccountId: invite.userAccountId,
        permissionCodes: codes,
        scopeType: input.scopeType,
        scopeId: input.scopeId,
      },
      ownerId,
    );
    permissionsApplied = { inserted: applied.inserted, skipped: applied.skipped };
  }

  return {
    userAccountId: invite.userAccountId,
    workforceMemberId,
    employmentId,
    assignmentId,
    positionId,
    invited: invite.invited,
    reusedMember,
    reusedEmployment,
    assignmentReused,
    roleTemplateApplied,
    permissionsApplied,
  };
}
