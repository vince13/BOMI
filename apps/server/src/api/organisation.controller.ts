import { Body, Controller, Get, HttpCode, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import {
  accessGrantCreateSchema,
  accessGrantStatusSchema,
  branchCreateSchema,
  businessCreateSchema,
  brandCreateSchema,
  legalEntityCreateSchema,
  locationCreateSchema,
  moduleActivationCreateSchema,
  moduleAccessGrantCreateSchema,
} from "@bomi/validation";
import type { z } from "zod";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import type { SessionQueryClient } from "../infrastructure/database/authorised-session";
import {
  requireAccessManageGrants,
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

  @Get("legal-entities")
  @ApiOkResponse({ description: "Legal entities in the selected tenant." })
  async listLegalEntities(@Req() request: RequestLike) {
    return this.runner.withSession(
      request,
      async ({ client }) =>
        (
          await client.query(
            "SELECT id, tenant_id, name, status, owner_user_account_id, created_at FROM legal_entities ORDER BY created_at, id",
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

  @Get("businesses")
  async listBusinesses(@Req() request: RequestLike) {
    return this.runner.withSession(
      request,
      async ({ client }) =>
        (
          await client.query(
            "SELECT id, tenant_id, legal_entity_id, name, status, owner_user_account_id FROM businesses ORDER BY created_at, id",
          )
        ).rows,
    );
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

  @Get("brands")
  async listBrands(@Req() request: RequestLike) {
    return this.runner.withSession(
      request,
      async ({ client }) =>
        (
          await client.query(
            "SELECT id, tenant_id, business_id, name, status, owner_user_account_id FROM brands ORDER BY created_at, id",
          )
        ).rows,
    );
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

  @Get("branches")
  async listBranches(@Req() request: RequestLike) {
    return this.runner.withSession(
      request,
      async ({ client }) =>
        (
          await client.query(
            "SELECT id, tenant_id, business_id, brand_id, name, status, owner_user_account_id FROM branches ORDER BY created_at, id",
          )
        ).rows,
    );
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

  @Get("locations")
  async listLocations(@Req() request: RequestLike) {
    return this.runner.withSession(
      request,
      async ({ client }) =>
        (
          await client.query(
            "SELECT id, tenant_id, branch_id, name, status, owner_user_account_id FROM locations ORDER BY created_at, id",
          )
        ).rows,
    );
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

  @Get("module-activations")
  async listModuleActivations(@Req() request: RequestLike) {
    return this.runner.withSession(
      request,
      async ({ client }) =>
        (
          await client.query(
            "SELECT id, tenant_id, module_code, scope_type, scope_id, status, owner_user_account_id FROM industry_module_activations ORDER BY created_at, id",
          )
        ).rows,
    );
  }

  @Post("module-activations")
  @HttpCode(201)
  async createModuleActivation(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(moduleActivationCreateSchema))
    body: z.infer<typeof moduleActivationCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        permissionCode: "access.manage_grants",
        scopeType: "tenant",
        scopeId: null,
      });
      return insertReturningId(
        client,
        `INSERT INTO industry_module_activations (tenant_id, module_code, scope_type, scope_id, status, owner_user_account_id)
        VALUES (bomi.current_tenant_id(), $1, $2, $3::uuid, 'active', bomi.current_user_account_id())`,
        [body.moduleCode, body.scopeType, body.scopeId],
      );
    });
  }

  @Get("permissions")
  @ApiOkResponse({ description: "Permission catalogue (grant administration)." })
  async listPermissionsCatalogue(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        permissionCode: "access.manage_grants",
        scopeType: "tenant",
        scopeId: null,
      });
      return (
        await client.query(`SELECT id, code FROM permissions ORDER BY code`)
      ).rows;
    });
  }

  @Get("directory/user-accounts")
  @ApiOkResponse({ description: "Active tenant members for grant assignment." })
  async listDirectoryUserAccounts(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        permissionCode: "access.manage_grants",
        scopeType: "tenant",
        scopeId: null,
      });
      return (
        await client.query(
          `SELECT ua.id,
                  ua.status,
                  COALESCE(NULLIF(btrim(wm.legal_name), ''), ua.id::text) AS display_label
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
            ORDER BY display_label, ua.id`,
        )
      ).rows;
    });
  }

  @Get("access-grants")
  async listAccessGrants(@Req() request: RequestLike) {
    return this.runner.withSession(
      request,
      async ({ client }) =>
        (
          await client.query(
            "SELECT id, tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id FROM access_permission_grants ORDER BY created_at, id",
          )
        ).rows,
    );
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
      return insertReturningId(
        client,
        `INSERT INTO access_permission_grants (tenant_id, actor_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
        VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4::uuid, 'active', bomi.current_user_account_id())`,
        [body.actorUserAccountId, body.permissionId, body.scopeType, body.scopeId],
      );
    });
  }

  @Patch("access-grants/:id")
  @HttpCode(200)
  async revokeAccessGrant(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(accessGrantStatusSchema))
    body: z.infer<typeof accessGrantStatusSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const existing = await client.query<{
        scope_type: string;
        scope_id: string | null;
      }>(
        `SELECT scope_type, scope_id FROM access_permission_grants WHERE id = $1::uuid`,
        [id],
      );
      const row = existing.rows[0];
      if (!row) {
        throw new ApiException(404, "not_found", "Grant not found.");
      }
      await requireAccessManageGrants(
        client,
        row.scope_type as "tenant" | "legal_entity" | "business" | "brand" | "branch" | "location",
        row.scope_id,
      );
      await client.query(
        `UPDATE access_permission_grants
            SET status = $2, updated_at = now()
          WHERE id = $1::uuid AND status = 'active'`,
        [id, body.status],
      );
      return { ok: true, id, status: body.status };
    });
  }

  @Get("module-access-grants")
  async listModuleAccessGrants(@Req() request: RequestLike) {
    return this.runner.withSession(
      request,
      async ({ client }) =>
        (
          await client.query(
            "SELECT id, tenant_id, actor_user_account_id, source_module, target_module, action, scope_type, scope_id, status, owner_user_account_id FROM module_access_grants ORDER BY created_at, id",
          )
        ).rows,
    );
  }

  @Post("module-access-grants")
  @HttpCode(201)
  async createModuleAccessGrant(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(moduleAccessGrantCreateSchema))
    body: z.infer<typeof moduleAccessGrantCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        permissionCode: "access.manage_grants",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insertReturningId(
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
    });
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
