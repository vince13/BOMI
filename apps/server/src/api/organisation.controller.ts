import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import {
  accessGrantCreateSchema,
  accessGrantStatusSchema,
  directoryEffectivePermissionsQuerySchema,
  branchCreateSchema,
  businessCreateSchema,
  businessLifecyclePreviewQuerySchema,
  businessLifecycleStatusSchema,
  businessProfileUpdateSchema,
  brandCreateSchema,
  legalEntityCreateSchema,
  legalEntityProfileUpdateSchema,
  locationCreateSchema,
  moduleActivationCreateSchema,
  moduleActivationImpactPreviewQuerySchema,
  moduleActivationStatusSchema,
  moduleAccessGrantCreateSchema,
  membershipStatusSchema,
  modulePermissionGrantRevokeSchema,
  organisationNodeNameUpdateSchema,
  permissionGrantBatchSchema,
  roleTemplateApplySchema,
  tenantLifecyclePreviewQuerySchema,
  tenantLifecycleStatusSchema,
  tenantMemberInviteSchema,
  tenantProfileUpdateSchema,
  uuidSchema,
} from "@bomi/validation";
import type { z } from "zod";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import {
  getSupabaseUserById,
  supabaseDirectoryUsers,
} from "../infrastructure/auth/supabase-admin-directory";
import { resendSupabaseInvite } from "../infrastructure/auth/supabase-admin-invite";
import type { SessionQueryClient } from "../infrastructure/database/authorised-session";
import { applyRoleTemplate } from "../modules/organisation/application/apply-role-template";
import {
  buildDirectoryRows,
  type DirectoryAccountRow,
} from "../modules/organisation/application/directory-rows";
import { grantCustomPermissions } from "../modules/organisation/application/custom-grants";
import {
  listModulePermissionGrantsForSession,
  revokeModulePermissionGrant,
} from "../modules/organisation/application/revoke-module-permission-grant";
import { previewModuleActivationImpact } from "../modules/organisation/application/module-activation-impact-preview";
import { createModuleActivation } from "../modules/organisation/application/create-module-activation";
import {
  getTenantProfile,
  listOrganisationProfileHistory,
  updateBusinessProfile,
  updateLegalEntityProfile,
  updateOrganisationSubNodeName,
  updateTenantProfile,
} from "../modules/organisation/application/organisation-profile";
import {
  actorMayManageLifecycle,
  previewBusinessLifecycle,
  previewTenantLifecycle,
  updateBusinessLifecycleStatus,
  updateTenantLifecycleStatus,
} from "../modules/organisation/application/organisation-lifecycle";
import { updateModuleActivationStatus } from "../modules/organisation/application/update-module-activation-status";
import { resendEligibility } from "../modules/organisation/application/invitation-resend";
import { isGrantablePermissionCode } from "../modules/organisation/application/permission-grant-table";
import {
  inviteTenantMemberByEmail,
  requireMayProvisionTenantMembership,
} from "../modules/organisation/application/provision-tenant-member";
import { listEffectivePermissionGrants } from "../modules/organisation/application/list-effective-permission-grants";
import { listRoleTemplateSummaries } from "../modules/organisation/application/role-templates";
import {
  operatingBusinessDirectoryFilterSql,
  operatingBusinessGrantAuditFilterSql,
  operatingBusinessGrantScopeFilterSql,
  operatingBusinessRowFilter,
} from "../modules/organisation/application/operating-hierarchy-list-filter";
import { assertScopeWithinOperatingBusiness } from "../modules/organisation/application/operating-context-enforcement";
import {
  actorHasManageGrantsAnywhere,
  requireAccessManageGrants,
  requireAccessManageGrantsAnywhere,
  requirePermission,
} from "../modules/organisation/application/require-permission";
import { ApiException } from "./api-exception";
import { ZodValidationPipe } from "./zod-validation.pipe";

type IdRow = { id: string };

@ApiTags("organisation")
@ApiBearerAuth()
@Controller("api/v1/organisation")
@UseGuards(AuthGuard)
export class OrganisationController {
  constructor(private readonly runner: AuthorisedRequestRunner) {}

  @Get("tenant")
  @ApiOkResponse({ description: "Current tenant organisation profile." })
  async getTenant(@Req() request: RequestLike) {
    return this.runner.withSession(
      request,
      async ({ client, tenantStatus }) => {
        if (tenantStatus === "suspended" && !(await actorMayManageLifecycle(client))) {
          throw new ApiException(
            403,
            "tenant_suspended",
            "This organisation is currently suspended. Contact your organisation administrator.",
          );
        }
        return getTenantProfile(client);
      },
      { allowSuspendedTenant: true },
    );
  }

  @Patch("tenant")
  @HttpCode(200)
  @ApiOkResponse({ description: "Tenant organisation profile updated." })
  async patchTenant(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(tenantProfileUpdateSchema))
    body: z.infer<typeof tenantProfileUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      updateTenantProfile(client, body),
    );
  }

  @Get("tenant/lifecycle-preview")
  @ApiOkResponse({
    description:
      "Tenant-root administrator impact preview for suspending or reactivating the organisation.",
  })
  async getTenantLifecyclePreview(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(tenantLifecyclePreviewQuerySchema))
    query: z.infer<typeof tenantLifecyclePreviewQuerySchema>,
  ) {
    return this.runner.withSession(
      request,
      async ({ client }) => previewTenantLifecycle(client, query.targetStatus),
      { allowSuspendedTenant: true },
    );
  }

  @Patch("tenant/status")
  @HttpCode(200)
  @ApiOkResponse({ description: "Organisation lifecycle status updated." })
  async patchTenantLifecycleStatus(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(tenantLifecycleStatusSchema))
    body: z.infer<typeof tenantLifecycleStatusSchema>,
  ) {
    return this.runner.withSession(
      request,
      async ({ client }) => updateTenantLifecycleStatus(client, body),
      { allowSuspendedTenant: true },
    );
  }

  @Get("profile-history")
  @ApiOkResponse({
    description: "Scoped organisation profile update audit history.",
  })
  async listProfileHistory(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) =>
      listOrganisationProfileHistory(client),
    );
  }

  @Get("legal-entities")
  @ApiOkResponse({ description: "Legal entities in the selected tenant." })
  async listLegalEntities(@Req() request: RequestLike) {
    return this.runner.withSession(
      request,
      async ({ client }) =>
        (
          await client.query(
            `SELECT id, tenant_id, name, registration_number, jurisdiction, status,
                    owner_user_account_id, created_at, updated_at
               FROM legal_entities
              ORDER BY created_at, id`,
          )
        ).rows,
    );
  }

  @Post("legal-entities")
  @HttpCode(201)
  @ApiCreatedResponse({ description: "A legal entity was created." })
  async createLegalEntity(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(legalEntityCreateSchema))
    body: z.infer<typeof legalEntityCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        permissionCode: "access.manage_grants",
        scopeType: "tenant",
        scopeId: null,
      });
      return insertReturningId(
        client,
        `INSERT INTO legal_entities (tenant_id, name, status, owner_user_account_id)
        VALUES (bomi.current_tenant_id(), $1, 'active', bomi.current_user_account_id())`,
        [body.name],
      );
    });
  }

  @Patch("legal-entities/:id")
  @HttpCode(200)
  @ApiOkResponse({ description: "Legal entity profile updated." })
  async patchLegalEntity(
    @Req() request: RequestLike,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(legalEntityProfileUpdateSchema))
    body: z.infer<typeof legalEntityProfileUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      updateLegalEntityProfile(client, id, body),
    );
  }

  @Get("businesses")
  async listBusinesses(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => {
      const params: unknown[] = [];
      const filter = await operatingBusinessRowFilter(client, params, {
        kind: "business_id",
        column: "id",
      });
      return (
        await client.query(
          `SELECT id, tenant_id, legal_entity_id, name, profile_summary,
                  contact_email, contact_phone, status, owner_user_account_id,
                  created_at, updated_at
             FROM businesses
            WHERE tenant_id = bomi.current_tenant_id()${filter}
            ORDER BY created_at, id`,
          params,
        )
      ).rows;
    });
  }

  @Post("businesses")
  @HttpCode(201)
  async createBusiness(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(businessCreateSchema)) body: z.infer<typeof businessCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        permissionCode: "access.manage_grants",
        scopeType: "tenant",
        scopeId: null,
      });
      return insertReturningId(
        client,
        `INSERT INTO businesses (tenant_id, legal_entity_id, name, status, owner_user_account_id)
        VALUES (bomi.current_tenant_id(), $1::uuid, $2, 'active', bomi.current_user_account_id())`,
        [body.legalEntityId, body.name],
      );
    });
  }

  @Patch("businesses/:id")
  @HttpCode(200)
  @ApiOkResponse({ description: "Operating business profile updated." })
  async patchBusiness(
    @Req() request: RequestLike,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(businessProfileUpdateSchema))
    body: z.infer<typeof businessProfileUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      updateBusinessProfile(client, id, body),
    );
  }

  @Get("businesses/:id/lifecycle-preview")
  @ApiOkResponse({
    description:
      "Tenant-root administrator impact preview for suspending, reactivating, or archiving an operating business.",
  })
  async getBusinessLifecyclePreview(
    @Req() request: RequestLike,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
    @Query(new ZodValidationPipe(businessLifecyclePreviewQuerySchema))
    query: z.infer<typeof businessLifecyclePreviewQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      previewBusinessLifecycle(client, id, query.targetStatus),
    );
  }

  @Patch("businesses/:id/status")
  @HttpCode(200)
  @ApiOkResponse({ description: "Operating business lifecycle status updated." })
  async patchBusinessLifecycleStatus(
    @Req() request: RequestLike,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(businessLifecycleStatusSchema))
    body: z.infer<typeof businessLifecycleStatusSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      updateBusinessLifecycleStatus(client, id, body),
    );
  }

  @Get("brands")
  async listBrands(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => {
      const params: unknown[] = [];
      const filter = await operatingBusinessRowFilter(client, params, {
        kind: "business_id",
        column: "business_id",
      });
      return (
        await client.query(
          `SELECT id, tenant_id, business_id, name, status, owner_user_account_id
             FROM brands
            WHERE tenant_id = bomi.current_tenant_id()${filter}
            ORDER BY created_at, id`,
          params,
        )
      ).rows;
    });
  }

  @Post("brands")
  @HttpCode(201)
  async createBrand(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(brandCreateSchema)) body: z.infer<typeof brandCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        permissionCode: "access.manage_grants",
        scopeType: "tenant",
        scopeId: null,
      });
      return insertReturningId(
        client,
        `INSERT INTO brands (tenant_id, business_id, name, status, owner_user_account_id)
        VALUES (bomi.current_tenant_id(), $1::uuid, $2, 'active', bomi.current_user_account_id())`,
        [body.businessId, body.name],
      );
    });
  }

  @Patch("brands/:id")
  @HttpCode(200)
  @ApiOkResponse({ description: "Brand profile updated." })
  async patchBrand(
    @Req() request: RequestLike,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(organisationNodeNameUpdateSchema))
    body: z.infer<typeof organisationNodeNameUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      updateOrganisationSubNodeName(client, "brand", id, body),
    );
  }

  @Get("branches")
  async listBranches(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => {
      const params: unknown[] = [];
      const filter = await operatingBusinessRowFilter(client, params, {
        kind: "business_id",
        column: "business_id",
      });
      return (
        await client.query(
          `SELECT id, tenant_id, business_id, brand_id, name, status, owner_user_account_id
             FROM branches
            WHERE tenant_id = bomi.current_tenant_id()${filter}
            ORDER BY created_at, id`,
          params,
        )
      ).rows;
    });
  }

  @Post("branches")
  @HttpCode(201)
  async createBranch(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(branchCreateSchema)) body: z.infer<typeof branchCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        permissionCode: "access.manage_grants",
        scopeType: "tenant",
        scopeId: null,
      });
      return insertReturningId(
        client,
        `INSERT INTO branches (tenant_id, business_id, brand_id, name, status, owner_user_account_id)
        VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, 'active', bomi.current_user_account_id())`,
        [body.businessId, body.brandId ?? null, body.name],
      );
    });
  }

  @Patch("branches/:id")
  @HttpCode(200)
  @ApiOkResponse({ description: "Branch profile updated." })
  async patchBranch(
    @Req() request: RequestLike,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(organisationNodeNameUpdateSchema))
    body: z.infer<typeof organisationNodeNameUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      updateOrganisationSubNodeName(client, "branch", id, body),
    );
  }

  @Get("locations")
  async listLocations(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => {
      const params: unknown[] = [];
      const filter = await operatingBusinessRowFilter(client, params, {
        kind: "business_id",
        column: "branches.business_id",
      });
      return (
        await client.query(
          `SELECT locations.id, locations.tenant_id, locations.branch_id, locations.name, locations.status, locations.owner_user_account_id
             FROM locations
             JOIN branches ON branches.id = locations.branch_id
            WHERE locations.tenant_id = bomi.current_tenant_id()${filter}
            ORDER BY locations.created_at, locations.id`,
          params,
        )
      ).rows;
    });
  }

  @Post("locations")
  @HttpCode(201)
  async createLocation(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(locationCreateSchema)) body: z.infer<typeof locationCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        permissionCode: "access.manage_grants",
        scopeType: "tenant",
        scopeId: null,
      });
      return insertReturningId(
        client,
        `INSERT INTO locations (tenant_id, branch_id, name, status, owner_user_account_id)
        VALUES (bomi.current_tenant_id(), $1::uuid, $2, 'active', bomi.current_user_account_id())`,
        [body.branchId, body.name],
      );
    });
  }

  @Patch("locations/:id")
  @HttpCode(200)
  @ApiOkResponse({ description: "Location profile updated." })
  async patchLocation(
    @Req() request: RequestLike,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(organisationNodeNameUpdateSchema))
    body: z.infer<typeof organisationNodeNameUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      updateOrganisationSubNodeName(client, "location", id, body),
    );
  }

  @Get("module-activations/impact-preview")
  @ApiOkResponse({
    description:
      "Read-only preview of grant impact when withdrawing a registered activity at a scope.",
  })
  async moduleActivationImpactPreview(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(moduleActivationImpactPreviewQuerySchema))
    query: z.infer<typeof moduleActivationImpactPreviewQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      previewModuleActivationImpact(client, {
        scopeType: query.scopeType,
        scopeId: query.scopeId ?? null,
        withdrawModuleCode: query.withdrawModuleCode,
      }),
    );
  }

  @Get("module-activations/history")
  @ApiOkResponse({
    description: "Registered activity audit history visible to grant administrators.",
  })
  async listModuleActivationHistory(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => {
      await requireAccessManageGrantsAnywhere(client);
      const auditScopeFilter = await operatingBusinessGrantAuditFilterSql(client);
      return (
        await client.query(
          `SELECT id, tenant_id, actor_user_account_id, action, object_type, object_id, payload, occurred_at
             FROM audit_events
            WHERE tenant_id = bomi.current_tenant_id()
              AND object_type = 'industry_module_activations'${auditScopeFilter}
            ORDER BY occurred_at DESC, id DESC
            LIMIT 200`,
        )
      ).rows;
    });
  }

  @Get("module-activations")
  async listModuleActivations(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => {
      const scopeFilter = await operatingBusinessGrantScopeFilterSql(
        client,
        "scope_type",
        "scope_id",
      );
      return (
        await client.query(
          `SELECT id, tenant_id, module_code, scope_type, scope_id, status,
                  owner_user_account_id, created_at, updated_at
             FROM industry_module_activations
            WHERE tenant_id = bomi.current_tenant_id()${scopeFilter}
            ORDER BY created_at, id`,
        )
      ).rows;
    });
  }

  @Post("module-activations")
  @HttpCode(201)
  async createModuleActivation(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(moduleActivationCreateSchema))
    body: z.infer<typeof moduleActivationCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => ({
      ok: true,
      ...(await createModuleActivation(client, {
        moduleCode: body.moduleCode,
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      })),
    }));
  }

  @Patch("module-activations/:id")
  @HttpCode(200)
  async patchModuleActivation(
    @Req() request: RequestLike,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(moduleActivationStatusSchema))
    body: z.infer<typeof moduleActivationStatusSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      updateModuleActivationStatus(client, id, body.status),
    );
  }

  @Get("permissions")
  @ApiOkResponse({ description: "Permission catalogue (grant administration)." })
  async listPermissionsCatalogue(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => {
      await requireAccessManageGrantsAnywhere(client);
      const rows = (
        await client.query<{
          id: string;
          code: string;
          name: string;
          description: string;
          duty_scope: string;
        }>(`SELECT id, code, name, description, duty_scope FROM permissions ORDER BY code`)
      ).rows;
      return rows.map((row) => ({
        ...row,
        grantable: isGrantablePermissionCode(row.code),
      }));
    });
  }

  @Get("directory/memberships")
  @ApiOkResponse({
    description: "Tenant memberships with their current status (access administration).",
  })
  async listTenantMemberships(@Req() request: RequestLike) {
    const authUsers = await supabaseDirectoryUsers();
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        permissionCode: "access.manage_grants",
        scopeType: "tenant",
        scopeId: null,
      });
      const rows = (
        await client.query<DirectoryAccountRow>(
          `SELECT tm.user_account_id AS id,
                  tm.status,
                  ua.supabase_user_id,
                  NULLIF(btrim(wm.legal_name), '') AS legal_name
             FROM tenant_memberships AS tm
             JOIN user_accounts AS ua ON ua.id = tm.user_account_id
             LEFT JOIN LATERAL (
               SELECT legal_name
                 FROM workforce_members AS member
                WHERE member.tenant_id = tm.tenant_id
                  AND member.user_account_id = tm.user_account_id
                  AND member.status = 'active'
                ORDER BY member.created_at
                LIMIT 1
             ) AS wm ON true
            WHERE tm.tenant_id = bomi.current_tenant_id()
            ORDER BY tm.created_at, tm.user_account_id`,
        )
      ).rows;
      return buildDirectoryRows(rows, authUsers);
    });
  }

  @Post("directory/memberships/:userAccountId/resend-invite")
  @HttpCode(201)
  async resendMembershipInvitation(
    @Req() request: RequestLike,
    @Param("userAccountId", new ZodValidationPipe(uuidSchema)) userAccountId: string,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        permissionCode: "access.manage_grants",
        scopeType: "tenant",
        scopeId: null,
      });
      const row = await client.query<{
        supabase_user_id: string | null;
        membership_status: string;
      }>(
        `SELECT ua.supabase_user_id, tm.status AS membership_status
           FROM tenant_memberships AS tm
           JOIN user_accounts AS ua ON ua.id = tm.user_account_id
          WHERE tm.tenant_id = bomi.current_tenant_id()
            AND tm.user_account_id = $1::uuid`,
        [userAccountId],
      );
      const membership = row.rows[0];
      if (!membership) {
        throw new ApiException(400, "membership_not_found", "Membership was not found.");
      }
      const authUser = membership.supabase_user_id
        ? await getSupabaseUserById(membership.supabase_user_id)
        : null;
      const eligibility = resendEligibility({
        membershipStatus: membership.membership_status,
        authUser,
      });
      if (!eligibility.ok) {
        throw new ApiException(
          eligibility.code === "invitation_already_accepted" ? 409 : 400,
          eligibility.code,
          eligibility.message,
        );
      }
      await client.query(`SELECT bomi.record_invitation_resend($1::uuid, $2)`, [
        userAccountId,
        eligibility.email,
      ]);
      const sent = await resendSupabaseInvite(eligibility.email);
      return {
        resent: true,
        email: sent.email,
        mechanism: sent.mechanism,
        invitedAt: eligibility.invitedAt,
        message:
          sent.mechanism === "invite"
            ? "Invitation resent. No membership, permission or assignment was changed."
            : "Confirmation email resent through Supabase. No membership, permission or assignment was changed.",
      };
    });
  }

  @Patch("directory/memberships/:userAccountId")
  @HttpCode(200)
  async setTenantMembershipStatus(
    @Req() request: RequestLike,
    @Param("userAccountId", new ZodValidationPipe(uuidSchema)) userAccountId: string,
    @Body(new ZodValidationPipe(membershipStatusSchema))
    body: z.infer<typeof membershipStatusSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        permissionCode: "access.manage_grants",
        scopeType: "tenant",
        scopeId: null,
      });
      const actor = await client.query<{ actor: string | null }>(
        "SELECT bomi.current_user_account_id()::text AS actor",
      );
      if (actor.rows[0]?.actor === userAccountId) {
        throw new ApiException(
          400,
          "membership_self_change",
          "You cannot change your own membership.",
        );
      }
      try {
        const result = await client.query<{ status: string }>(
          `SELECT bomi.set_tenant_membership_status($1::uuid, $2) AS status`,
          [userAccountId, body.status],
        );
        return { userId: userAccountId, status: result.rows[0]?.status ?? body.status };
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (message.includes("last active tenant access administrator")) {
          throw new ApiException(
            400,
            "membership_last_admin",
            "The last active tenant access administrator cannot be removed.",
          );
        }
        if (message.includes("membership not found")) {
          throw new ApiException(400, "membership_not_found", "Membership was not found.");
        }
        throw error;
      }
    });
  }

  @Post("directory/tenant-invites")
  @HttpCode(201)
  @ApiCreatedResponse({
    description: "Invite email via Supabase and attach active tenant membership.",
  })
  async inviteTenantMember(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(tenantMemberInviteSchema))
    body: z.infer<typeof tenantMemberInviteSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      inviteTenantMemberByEmail(client, body.email),
    );
  }

  @Get("directory/user-accounts")
  @ApiOkResponse({ description: "Active tenant members for grant assignment." })
  async listDirectoryUserAccounts(@Req() request: RequestLike) {
    // Auth lookup is outside the DB transaction; it is cached and fails open.
    const authUsers = await supabaseDirectoryUsers();
    return this.runner.withSession(request, async ({ client }) => {
      if (!(await actorHasManageGrantsAnywhere(client))) {
        await requireMayProvisionTenantMembership(client);
      }
      const directoryScopeFilter = await operatingBusinessDirectoryFilterSql(client, []);
      const rows = (
        await client.query<DirectoryAccountRow>(
          `SELECT ua.id,
                  ua.status,
                  ua.supabase_user_id,
                  NULLIF(btrim(wm.legal_name), '') AS legal_name
             FROM user_accounts AS ua
             JOIN tenant_memberships AS tm
               ON tm.user_account_id = ua.id
              AND tm.tenant_id = bomi.current_tenant_id()
              AND tm.status = 'active'
             LEFT JOIN LATERAL (
               SELECT legal_name
                 FROM workforce_members AS wm
                WHERE wm.tenant_id = bomi.current_tenant_id()
                  AND wm.user_account_id = ua.id
                  AND wm.status = 'active'
                ORDER BY wm.created_at
                LIMIT 1
             ) AS wm ON true
            WHERE ua.status = 'active'${directoryScopeFilter}
            ORDER BY ua.id`,
        )
      ).rows;
      return buildDirectoryRows(rows, authUsers);
    });
  }

  @Get("directory/effective-permissions")
  @ApiOkResponse({
    description:
      "Active permission grants for a tenant member at an exact scope (grant administrators only).",
  })
  async directoryEffectivePermissions(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(directoryEffectivePermissionsQuerySchema))
    query: z.infer<typeof directoryEffectivePermissionsQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requireAccessManageGrants(client, query.scopeType, query.scopeId ?? null);
      const member = await client.query<{ ok: boolean }>(
        `SELECT bomi.account_is_active_member(bomi.current_tenant_id(), $1::uuid) AS ok`,
        [query.actorUserAccountId],
      );
      if (member.rows[0]?.ok !== true) {
        throw new ApiException(
          400,
          "directory_user_not_found",
          "User is not an active member of this tenant.",
        );
      }
      const scopeOk = await client.query(
        `SELECT bomi.organisation_scope_exists(bomi.current_tenant_id(), $1, $2::uuid) AS ok`,
        [query.scopeType, query.scopeId ?? null],
      );
      if (!scopeOk.rows[0]?.ok) {
        throw new ApiException(400, "scope_not_found", "Organisational scope was not found.");
      }
      if (query.scopeType !== "tenant" && query.scopeId) {
        await assertScopeWithinOperatingBusiness(client, query.scopeType, query.scopeId);
      }
      return listEffectivePermissionGrants(client, {
        actorUserAccountId: query.actorUserAccountId,
        scopeType: query.scopeType,
        scopeId: query.scopeId ?? undefined,
      });
    });
  }

  @Get("access-grants")
  async listAccessGrants(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => {
      const scopeFilter = await operatingBusinessGrantScopeFilterSql(
        client,
        "scope_type",
        "scope_id",
      );
      return (
        await client.query(
          `SELECT id, tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id
             FROM access_permission_grants
            WHERE tenant_id = bomi.current_tenant_id()${scopeFilter}
            ORDER BY created_at, id`,
        )
      ).rows;
    });
  }

  @Post("access-grants")
  @HttpCode(201)
  async createAccessGrant(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(accessGrantCreateSchema))
    body: z.infer<typeof accessGrantCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requireAccessManageGrants(client, body.scopeType, body.scopeId);
      const scopeOk = await client.query<{ ok: boolean }>(
        `SELECT bomi.organisation_scope_exists(bomi.current_tenant_id(), $1, $2::uuid) AS ok`,
        [body.scopeType, body.scopeId],
      );
      if (scopeOk.rows[0]?.ok !== true) {
        throw new ApiException(400, "scope_not_found", "Organisation scope was not found.");
      }
      const permission = await client.query<{ code: string }>(
        "SELECT code FROM permissions WHERE id = $1::uuid",
        [body.permissionId],
      );
      if (permission.rows[0]?.code !== "access.manage_grants") {
        throw new ApiException(
          400,
          "permission_not_assignable",
          "Only access.manage_grants can be granted through this endpoint. Use Grant permissions for module permissions.",
        );
      }
      return insertReturningId(
        client,
        `INSERT INTO access_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
        VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4::uuid, 'active', bomi.current_user_account_id())`,
        [body.actorUserAccountId, body.permissionId, body.scopeType, body.scopeId],
      );
    });
  }

  @Post("permission-grants")
  @HttpCode(201)
  async createPermissionGrants(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(permissionGrantBatchSchema))
    body: z.infer<typeof permissionGrantBatchSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const actor = await client.query<{ actor: string | null }>(
        "SELECT bomi.current_user_account_id()::text AS actor",
      );
      const owner = actor.rows[0]?.actor;
      if (!owner) {
        throw new ApiException(403, "permission_denied", "Permission is not granted.");
      }
      return grantCustomPermissions(
        client,
        {
          actorUserAccountId: body.actorUserAccountId,
          permissionCodes: body.permissionCodes,
          scopeType: body.scopeType,
          scopeId: body.scopeId,
          anchorBusinessScopeId: body.anchorBusinessScopeId ?? null,
        },
        owner,
      );
    });
  }

  @Get("module-permission-grants")
  @ApiOkResponse({ description: "Industry module permission grants (F&B, hospitality, construction)." })
  async listModulePermissionGrants(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => {
      const scopeFilter = await operatingBusinessGrantScopeFilterSql(
        client,
        "g.scope_type",
        "g.scope_id",
      );
      return listModulePermissionGrantsForSession(client, scopeFilter);
    });
  }

  @Patch("module-permission-grants/:id")
  @HttpCode(200)
  async revokeModulePermissionGrantEndpoint(
    @Req() request: RequestLike,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(modulePermissionGrantRevokeSchema))
    body: z.infer<typeof modulePermissionGrantRevokeSchema>,
  ) {
    void body;
    return this.runner.withSession(request, async ({ client }) => revokeModulePermissionGrant(client, id));
  }

  @Patch("access-grants/:id")
  @HttpCode(200)
  async revokeAccessGrant(
    @Req() request: RequestLike,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(accessGrantStatusSchema))
    body: z.infer<typeof accessGrantStatusSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const existing = await client.query<{
        scope_type: string;
        scope_id: string | null;
        status: string;
      }>(
        `SELECT scope_type, scope_id, status
           FROM access_permission_grants
          WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
        [id],
      );
      const row = existing.rows[0];
      if (!row) {
        throw new ApiException(400, "grant_not_found", "Grant not found.");
      }
      await requireAccessManageGrants(
        client,
        row.scope_type as "tenant" | "legal_entity" | "business" | "brand" | "branch" | "location",
        row.scope_id,
      );
      if (row.status !== "active") {
        return { ok: true, id, status: body.status, alreadyRevoked: true };
      }
      await client.query(
        `UPDATE access_permission_grants
            SET status = $2, updated_at = now()
          WHERE id = $1::uuid
            AND tenant_id = bomi.current_tenant_id()
            AND status = 'active'`,
        [id, body.status],
      );
      return { ok: true, id, status: body.status, alreadyRevoked: false };
    });
  }

  @Get("module-access-grants")
  async listModuleAccessGrants(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => {
      const scopeFilter = await operatingBusinessGrantScopeFilterSql(
        client,
        "scope_type",
        "scope_id",
      );
      return (
        await client.query(
          `SELECT id, tenant_id, actor_user_account_id, source_module, target_module, action, scope_type, scope_id, status, owner_user_account_id
             FROM module_access_grants
            WHERE tenant_id = bomi.current_tenant_id()${scopeFilter}
            ORDER BY created_at, id`,
        )
      ).rows;
    });
  }

  @Post("module-access-grants")
  @HttpCode(201)
  async createModuleAccessGrant(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(moduleAccessGrantCreateSchema))
    body: z.infer<typeof moduleAccessGrantCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requireAccessManageGrants(client, body.scopeType, body.scopeId);
      const scopeOk = await client.query<{ ok: boolean }>(
        `SELECT bomi.organisation_scope_exists(bomi.current_tenant_id(), $1, $2::uuid) AS ok`,
        [body.scopeType, body.scopeId],
      );
      if (scopeOk.rows[0]?.ok !== true) {
        throw new ApiException(400, "scope_not_found", "Organisation scope was not found.");
      }
      if (body.sourceModule === body.targetModule) {
        throw new ApiException(
          400,
          "module_same",
          "Choose a target module different from the source module.",
        );
      }
      const actor = await client.query<{ actor: string | null }>(
        "SELECT bomi.current_user_account_id()::text AS actor",
      );
      if (actor.rows[0]?.actor === body.actorUserAccountId) {
        throw new ApiException(
          400,
          "grant_self_refused",
          "Grants cannot be applied to your own account.",
        );
      }
      const member = await client.query<{ ok: boolean }>(
        "SELECT bomi.account_is_active_member(bomi.current_tenant_id(), $1::uuid) AS ok",
        [body.actorUserAccountId],
      );
      if (member.rows[0]?.ok !== true) {
        throw new ApiException(
          400,
          "directory_user_not_found",
          "User is not an active member of this tenant.",
        );
      }
      const modules = await client.query<{ source_active: boolean; target_active: boolean }>(
        `SELECT bomi.module_active_for_grant_scope($1, $3, $4::uuid) AS source_active,
                bomi.module_active_for_grant_scope($2, $3, $4::uuid) AS target_active`,
        [body.sourceModule, body.targetModule, body.scopeType, body.scopeId],
      );
      if (!modules.rows[0]?.source_active || !modules.rows[0]?.target_active) {
        throw new ApiException(
          400,
          "module_not_active",
          "Activate both modules at this scope before granting module access.",
        );
      }
      const duplicate = await client.query(
        `SELECT 1 FROM module_access_grants
          WHERE tenant_id = bomi.current_tenant_id()
            AND actor_user_account_id = $1::uuid
            AND source_module = $2 AND target_module = $3 AND action = $4
            AND scope_type = $5 AND scope_id = $6::uuid
            AND status = 'active'
          LIMIT 1`,
        [
          body.actorUserAccountId,
          body.sourceModule,
          body.targetModule,
          body.action,
          body.scopeType,
          body.scopeId,
        ],
      );
      if (duplicate.rows[0]) {
        throw new ApiException(409, "module_grant_exists", "This module access is already active.");
      }
      try {
        return await insertReturningId(
          client,
          `INSERT INTO module_access_grants (tenant_id, actor_user_account_id, source_module, target_module, action, scope_type, scope_id, status, owner_user_account_id)
          VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3, $4, $5, $6::uuid, 'active', bomi.current_user_account_id())`,
          [
            body.actorUserAccountId,
            body.sourceModule,
            body.targetModule,
            body.action,
            body.scopeType,
            body.scopeId,
          ],
        );
      } catch (error) {
        const code = typeof error === "object" && error && "code" in error ? error.code : undefined;
        if (code === "23505") {
          throw new ApiException(
            409,
            "module_grant_exists",
            "This module access is already active.",
          );
        }
        throw error;
      }
    });
  }

  @Patch("module-access-grants/:id")
  @HttpCode(200)
  async revokeModuleAccessGrant(
    @Req() request: RequestLike,
    @Param("id", new ZodValidationPipe(uuidSchema)) id: string,
    @Body(new ZodValidationPipe(accessGrantStatusSchema))
    body: z.infer<typeof accessGrantStatusSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const existing = await client.query<{
        scope_type: string;
        scope_id: string | null;
        status: string;
      }>(
        `SELECT scope_type, scope_id, status
           FROM module_access_grants
          WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
        [id],
      );
      const row = existing.rows[0];
      if (!row) {
        throw new ApiException(400, "grant_not_found", "Grant not found.");
      }
      await requireAccessManageGrants(
        client,
        row.scope_type as
          "tenant" | "legal_entity" | "business" | "brand" | "branch" | "location",
        row.scope_id,
      );
      if (row.status !== "active") {
        return { ok: true, id, status: body.status, alreadyRevoked: true };
      }
      await client.query(
        `UPDATE module_access_grants
            SET status = $2, updated_at = now()
          WHERE id = $1::uuid
            AND tenant_id = bomi.current_tenant_id()
            AND status = 'active'`,
        [id, body.status],
      );
      return { ok: true, id, status: body.status, alreadyRevoked: false };
    });
  }

  @Get("role-templates")
  @ApiOkResponse({ description: "Named permission bundles for idempotent grant application." })
  async listRoleTemplates(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => {
      await requireAccessManageGrantsAnywhere(client);
      return listRoleTemplateSummaries();
    });
  }

  @Post("role-templates/:templateId/apply")
  @HttpCode(200)
  async applyRoleTemplateRoute(
    @Req() request: RequestLike,
    @Param("templateId") templateId: string,
    @Body(new ZodValidationPipe(roleTemplateApplySchema))
    body: z.infer<typeof roleTemplateApplySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      applyRoleTemplate(client, {
        templateId,
        actorUserAccountId: body.actorUserAccountId,
        scopeType: body.scopeType,
        scopeId: body.scopeId,
        anchorBusinessScopeId: body.anchorBusinessScopeId ?? null,
      }),
    );
  }
}

async function insertReturningId(
  client: SessionQueryClient,
  sql: string,
  params: readonly unknown[],
): Promise<{ ok: true; id: string }> {
  const result = await client.query<IdRow>(`${sql} RETURNING id`, params);
  return { ok: true, id: result.rows[0]?.id ?? "" };
}
