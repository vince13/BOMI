import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  assignmentCreateSchema,
  assignmentReplaceSchema,
  departmentCreateSchema,
  departmentUpdateSchema,
  employmentCreateSchema,
  employmentUpdateSchema,
  assignmentUpdateSchema,
  positionCreateSchema,
  positionUpdateSchema,
  teamCreateSchema,
  teamUpdateSchema,
  staffOnboardingSchema,
  workforceMemberCreateSchema,
  workforceMemberPatchSchema,
} from "@bomi/validation";
import type { z } from "zod";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import type { SessionQueryClient } from "../infrastructure/database/authorised-session";
import { operatingBusinessListSql } from "../modules/organisation/application/operating-business-list-filter";
import { updateWorkforceMember } from "../modules/workforce/application/update-workforce-member";
import { recordWorkforceAudit } from "../modules/workforce/application/record-workforce-audit";
import { rethrowWorkforceDbError } from "../modules/workforce/application/workforce-db-error";
import { onboardStaffMember } from "../modules/workforce/application/staff-onboarding";
import { recordEmployment } from "../modules/workforce/application/record-employment";
import { replaceAssignment } from "../modules/workforce/application/replace-assignment";
import {
  requireAllPermissions,
  requirePermission,
  type PermissionScopeType,
} from "../modules/organisation/application/require-permission";
import { ZodValidationPipe } from "./zod-validation.pipe";
import { ApiException } from "./api-exception";

@ApiTags("workforce")
@ApiBearerAuth()
@Controller("api/v1/workforce")
@UseGuards(AuthGuard)
export class WorkforceController {
  constructor(private readonly runner: AuthorisedRequestRunner) {}

  private async listScopedStructure(client: SessionQueryClient, table: string) {
    const params: unknown[] = [];
    const scopeFilter = await operatingBusinessListSql(client, params, {
      typeColumn: "scope_type",
      idColumn: "scope_id",
    });
    const scopeSql = scopeFilter ? ` AND ${scopeFilter}` : "";
    return (
      await client.query(
        `SELECT * FROM ${table} WHERE tenant_id = bomi.current_tenant_id()${scopeSql} ORDER BY created_at, id`,
        params,
      )
    ).rows;
  }

  @Get("departments")
  async listDepartments(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => this.listScopedStructure(client, "departments"));
  }

  @Post("departments")
  @HttpCode(201)
  async createDepartment(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(departmentCreateSchema))
    body: z.infer<typeof departmentCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "workforce_permission_grants",
        permissionCode: "workforce.manage_structure",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      try {
        return await insert(
          client,
          `INSERT INTO departments (tenant_id, parent_department_id, name, status, scope_type, scope_id, owner_user_account_id)
        VALUES (bomi.current_tenant_id(), $1::uuid, $2, 'active', $3, $4::uuid, bomi.current_user_account_id())`,
          [body.parentDepartmentId ?? null, body.name, body.scopeType, body.scopeId],
        );
      } catch (error) {
        rethrowWorkforceDbError(error, "Department could not be created.");
      }
    });
  }

  @Patch("departments/:id")
  async updateDepartment(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(departmentUpdateSchema))
    body: z.infer<typeof departmentUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const existing = await client.query<{
        name: string;
        status: string;
        scope_type: PermissionScopeType;
        scope_id: string;
      }>("SELECT name, status, scope_type, scope_id FROM departments WHERE id = $1::uuid", [id]);
      const node = existing.rows[0];
      if (!node) throw new ApiException(403, "permission_denied", "Permission is not granted.");
      await requireAllPermissions(client, [
        {
          table: "workforce_permission_grants",
          permissionCode: "workforce.read",
          scopeType: node.scope_type,
          scopeId: node.scope_id,
        },
        {
          table: "workforce_permission_grants",
          permissionCode: "workforce.manage_structure",
          scopeType: node.scope_type,
          scopeId: node.scope_id,
        },
      ]);
      try {
        const result = await client.query(
          `UPDATE departments SET
          name = COALESCE($2, name),
          parent_department_id = CASE WHEN $3::boolean THEN $4::uuid ELSE parent_department_id END,
          status = COALESCE($5, status),
          updated_at = now()
        WHERE id = $1::uuid RETURNING id`,
          [
            id,
            body.name ?? null,
            body.parentDepartmentId !== undefined,
            body.parentDepartmentId ?? null,
            body.status ?? null,
          ],
        );
        if (!result.rows[0])
          throw new ApiException(403, "permission_denied", "Permission is not granted.");
        const changes: Record<string, unknown> = {};
        if (body.name !== undefined && body.name !== node.name) {
          changes.name = { from: node.name, to: body.name };
        }
        if (body.status !== undefined && body.status !== node.status) {
          changes.status = { from: node.status, to: body.status };
        }
        if (Object.keys(changes).length > 0) {
          await recordWorkforceAudit(client, {
            action: "workforce.department.updated",
            objectType: "department",
            objectId: id,
            scopeType: node.scope_type,
            scopeId: node.scope_id,
            payload: changes,
          });
        }
        return { ok: true, id };
      } catch (error) {
        rethrowWorkforceDbError(error, "Department could not be updated.");
      }
    });
  }

  @Get("teams")
  async listTeams(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => this.listScopedStructure(client, "teams"));
  }

  @Post("teams")
  @HttpCode(201)
  async createTeam(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(teamCreateSchema)) body: z.infer<typeof teamCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "workforce_permission_grants",
        permissionCode: "workforce.manage_structure",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      try {
        return await insert(
          client,
          `INSERT INTO teams (tenant_id, department_id, name, status, scope_type, scope_id, owner_user_account_id)
        VALUES (bomi.current_tenant_id(), $1::uuid, $2, 'active', $3, $4::uuid, bomi.current_user_account_id())`,
          [body.departmentId, body.name, body.scopeType, body.scopeId],
        );
      } catch (error) {
        rethrowWorkforceDbError(error, "Team could not be created.");
      }
    });
  }

  @Patch("teams/:id")
  async updateTeam(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(teamUpdateSchema)) body: z.infer<typeof teamUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const existing = await client.query<{
        name: string;
        status: string;
        scope_type: PermissionScopeType;
        scope_id: string;
      }>("SELECT name, status, scope_type, scope_id FROM teams WHERE id = $1::uuid", [id]);
      const node = existing.rows[0];
      if (!node) throw new ApiException(403, "permission_denied", "Permission is not granted.");
      await requireAllPermissions(client, [
        {
          table: "workforce_permission_grants",
          permissionCode: "workforce.read",
          scopeType: node.scope_type,
          scopeId: node.scope_id,
        },
        {
          table: "workforce_permission_grants",
          permissionCode: "workforce.manage_structure",
          scopeType: node.scope_type,
          scopeId: node.scope_id,
        },
      ]);
      try {
        const result = await client.query(
          `UPDATE teams SET name = COALESCE($2, name), status = COALESCE($3, status), updated_at = now()
           WHERE id = $1::uuid RETURNING id`,
          [id, body.name ?? null, body.status ?? null],
        );
        if (!result.rows[0])
          throw new ApiException(403, "permission_denied", "Permission is not granted.");
        const changes: Record<string, unknown> = {};
        if (body.name !== undefined && body.name !== node.name) {
          changes.name = { from: node.name, to: body.name };
        }
        if (body.status !== undefined && body.status !== node.status) {
          changes.status = { from: node.status, to: body.status };
        }
        if (Object.keys(changes).length > 0) {
          await recordWorkforceAudit(client, {
            action: "workforce.team.updated",
            objectType: "team",
            objectId: id,
            scopeType: node.scope_type,
            scopeId: node.scope_id,
            payload: changes,
          });
        }
        return { ok: true, id };
      } catch (error) {
        rethrowWorkforceDbError(error, "Team could not be updated.");
      }
    });
  }

  @Get("positions")
  async listPositions(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => this.listScopedStructure(client, "positions"));
  }

  @Post("positions")
  @HttpCode(201)
  async createPosition(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(positionCreateSchema)) body: z.infer<typeof positionCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "workforce_permission_grants",
        permissionCode: "workforce.manage_structure",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      try {
        return await insert(
          client,
          `INSERT INTO positions (tenant_id, department_id, name, responsibility, status, scope_type, scope_id, owner_user_account_id)
        VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3, 'active', $4, $5::uuid, bomi.current_user_account_id())`,
          [body.departmentId ?? null, body.name, body.responsibility, body.scopeType, body.scopeId],
        );
      } catch (error) {
        rethrowWorkforceDbError(error, "Position could not be created.");
      }
    });
  }

  @Patch("positions/:id")
  async updatePosition(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(positionUpdateSchema))
    body: z.infer<typeof positionUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const existing = await client.query<{
        name: string;
        responsibility: string;
        status: string;
        scope_type: PermissionScopeType;
        scope_id: string;
      }>(
        "SELECT name, responsibility, status, scope_type, scope_id FROM positions WHERE id = $1::uuid",
        [id],
      );
      const node = existing.rows[0];
      if (!node) throw new ApiException(403, "permission_denied", "Permission is not granted.");
      await requireAllPermissions(client, [
        {
          table: "workforce_permission_grants",
          permissionCode: "workforce.read",
          scopeType: node.scope_type,
          scopeId: node.scope_id,
        },
        {
          table: "workforce_permission_grants",
          permissionCode: "workforce.manage_structure",
          scopeType: node.scope_type,
          scopeId: node.scope_id,
        },
      ]);
      try {
        const result = await client.query(
          `UPDATE positions SET
             name = COALESCE($2, name),
             responsibility = COALESCE($3, responsibility),
             status = COALESCE($4, status),
             department_id = CASE WHEN $5::boolean THEN $6::uuid ELSE department_id END,
             updated_at = now()
           WHERE id = $1::uuid RETURNING id`,
          [
            id,
            body.name ?? null,
            body.responsibility ?? null,
            body.status ?? null,
            body.departmentId !== undefined,
            body.departmentId ?? null,
          ],
        );
        if (!result.rows[0])
          throw new ApiException(403, "permission_denied", "Permission is not granted.");
        const changes: Record<string, unknown> = {};
        if (body.name !== undefined && body.name !== node.name) {
          changes.name = { from: node.name, to: body.name };
        }
        if (body.responsibility !== undefined && body.responsibility !== node.responsibility) {
          changes.responsibility = { from: node.responsibility, to: body.responsibility };
        }
        if (body.status !== undefined && body.status !== node.status) {
          changes.status = { from: node.status, to: body.status };
        }
        if (Object.keys(changes).length > 0) {
          await recordWorkforceAudit(client, {
            action: "workforce.position.updated",
            objectType: "position",
            objectId: id,
            scopeType: node.scope_type,
            scopeId: node.scope_id,
            payload: changes,
          });
        }
        return { ok: true, id };
      } catch (error) {
        rethrowWorkforceDbError(error, "Position could not be updated.");
      }
    });
  }

  @Get("members")
  async listMembers(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => {
      const params: unknown[] = [];
      const scopeFilter = await operatingBusinessListSql(client, params, {
        typeColumn: "scope_type",
        idColumn: "scope_id",
      });
      const scopeSql = scopeFilter ? ` AND ${scopeFilter}` : "";
      return (
        await client.query(
          `SELECT * FROM workforce_members WHERE tenant_id = bomi.current_tenant_id()${scopeSql} ORDER BY created_at, id`,
          params,
        )
      ).rows;
    });
  }

  @Patch("members/:id")
  async patchMember(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(workforceMemberPatchSchema))
    body: z.infer<typeof workforceMemberPatchSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      updateWorkforceMember(client, id, body),
    );
  }

  @Post("staff-onboarding")
  @HttpCode(201)
  async staffOnboarding(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(staffOnboardingSchema))
    body: z.infer<typeof staffOnboardingSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => onboardStaffMember(client, body));
  }

  @Post("members")
  @HttpCode(201)
  async createMember(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(workforceMemberCreateSchema))
    body: z.infer<typeof workforceMemberCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "workforce_permission_grants",
        permissionCode: "workforce.manage_employment",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO workforce_members (tenant_id, legal_name, user_account_id, status, scope_type, scope_id, owner_user_account_id)
        VALUES (bomi.current_tenant_id(), $1, $2::uuid, $3, $4, $5::uuid, bomi.current_user_account_id())`,
        [body.legalName, body.userAccountId ?? null, body.status, body.scopeType, body.scopeId],
      );
    });
  }

  @Get("employments")
  async listEmployments(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => {
      const params: unknown[] = [];
      const scopeFilter = await operatingBusinessListSql(client, params, {
        typeColumn: "scope_type",
        idColumn: "scope_id",
      });
      const scopeSql = scopeFilter ? ` AND ${scopeFilter}` : "";
      return (
        await client.query(
          `SELECT * FROM employments WHERE tenant_id = bomi.current_tenant_id()${scopeSql} ORDER BY created_at, id`,
          params,
        )
      ).rows;
    });
  }

  @Post("employments")
  @HttpCode(201)
  async createEmployment(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(employmentCreateSchema))
    body: z.infer<typeof employmentCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "workforce_permission_grants",
        permissionCode: "workforce.manage_employment",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      const result = await recordEmployment(client, body);
      if (!result.ok)
        throw new ApiException(403, "workforce_access_not_granted", "Permission is not granted.");
      return result;
    });
  }

  @Patch("employments/:id")
  async updateEmployment(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(employmentUpdateSchema))
    body: z.infer<typeof employmentUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const existing = await client.query<{
        status: string;
        scope_type: PermissionScopeType;
        scope_id: string;
      }>("SELECT status, scope_type, scope_id FROM employments WHERE id = $1::uuid", [id]);
      const node = existing.rows[0];
      if (!node) throw new ApiException(403, "permission_denied", "Permission is not granted.");
      await requirePermission(client, {
        table: "workforce_permission_grants",
        permissionCode: "workforce.manage_employment",
        scopeType: node.scope_type,
        scopeId: node.scope_id,
      });
      const result = await client.query(
        `UPDATE employments SET status = $2, updated_at = now() WHERE id = $1::uuid RETURNING id`,
        [id, body.status],
      );
      if (!result.rows[0])
        throw new ApiException(403, "permission_denied", "Permission is not granted.");
      if (body.status !== node.status) {
        await recordWorkforceAudit(client, {
          action: "workforce.employment.updated",
          objectType: "employment",
          objectId: id,
          scopeType: node.scope_type,
          scopeId: node.scope_id,
          payload: { status: { from: node.status, to: body.status } },
        });
      }
      return { ok: true, id };
    });
  }

  @Post("assignments/:id/replace")
  @HttpCode(201)
  async replaceAssignment(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(assignmentReplaceSchema))
    body: z.infer<typeof assignmentReplaceSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      replaceAssignment(client, id, body),
    );
  }

  @Get("assignments")
  async listAssignments(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => this.listScopedStructure(client, "assignments"));
  }

  @Post("assignments")
  @HttpCode(201)
  async createAssignment(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(assignmentCreateSchema))
    body: z.infer<typeof assignmentCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "workforce_permission_grants",
        permissionCode: "workforce.manage_employment",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return insert(
        client,
        `INSERT INTO assignments (tenant_id, employment_id, scope_type, scope_id, department_id, team_id, position_id, status, owner_user_account_id)
        VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3::uuid, $4::uuid, $5::uuid, $6::uuid, $7, bomi.current_user_account_id())`,
        [
          body.employmentId,
          body.scopeType,
          body.scopeId,
          body.departmentId ?? null,
          body.teamId ?? null,
          body.positionId ?? null,
          body.status,
        ],
      );
    });
  }

  @Patch("assignments/:id")
  async updateAssignment(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(assignmentUpdateSchema))
    body: z.infer<typeof assignmentUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const existing = await client.query<{
        status: string;
        scope_type: PermissionScopeType;
        scope_id: string;
      }>("SELECT status, scope_type, scope_id FROM assignments WHERE id = $1::uuid", [id]);
      const node = existing.rows[0];
      if (!node) throw new ApiException(403, "permission_denied", "Permission is not granted.");
      await requirePermission(client, {
        table: "workforce_permission_grants",
        permissionCode: "workforce.manage_employment",
        scopeType: node.scope_type,
        scopeId: node.scope_id,
      });
      const result = await client.query(
        `UPDATE assignments SET status = $2, updated_at = now() WHERE id = $1::uuid RETURNING id`,
        [id, body.status],
      );
      if (!result.rows[0])
        throw new ApiException(403, "permission_denied", "Permission is not granted.");
      if (body.status !== node.status) {
        await recordWorkforceAudit(client, {
          action: "workforce.assignment.updated",
          objectType: "assignment",
          objectId: id,
          scopeType: node.scope_type,
          scopeId: node.scope_id,
          payload: { status: { from: node.status, to: body.status } },
        });
      }
      return { ok: true, id };
    });
  }
}

async function insert(
  client: SessionQueryClient,
  sql: string,
  params: readonly unknown[],
): Promise<{ ok: true; id: string }> {
  const result = await client.query<{ id: string }>(`${sql} RETURNING id`, params);
  return { ok: true, id: result.rows[0]?.id ?? "" };
}
