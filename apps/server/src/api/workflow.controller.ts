import { Body, Controller, Get, HttpCode, Param, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  workflowDecisionCreateSchema,
  workflowDelegationCreateSchema,
  workflowEscalationCreateSchema,
  workflowTaskCreateSchema,
} from "@bomi/validation";
import type { z } from "zod";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import type { SessionQueryClient } from "../infrastructure/database/authorised-session";
import {
  recordWorkflowDecision,
  submitWorkflowTask,
} from "../modules/workflow/application/submit-workflow-task";
import {
  requirePermission,
  type PermissionScopeType,
} from "../modules/organisation/application/require-permission";
import { operatingBusinessListSql } from "../modules/organisation/application/operating-business-list-filter";
import { assertScopeWithinOperatingBusiness } from "../modules/organisation/application/operating-context-enforcement";
import { ZodValidationPipe } from "./zod-validation.pipe";
import { ApiException } from "./api-exception";

@ApiTags("workflow")
@ApiBearerAuth()
@Controller("api/v1/workflow")
@UseGuards(AuthGuard)
export class WorkflowController {
  constructor(private readonly runner: AuthorisedRequestRunner) {}

  @Get("tasks")
  async listTasks(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => {
      const params: unknown[] = [];
      const scopeFilter = await operatingBusinessListSql(client, params, {
        typeColumn: "scope_type",
        idColumn: "scope_id",
      });
      const where = scopeFilter ? `WHERE ${scopeFilter}` : "";
      return (
        await client.query(
          `SELECT * FROM workflow_tasks ${where} ORDER BY created_at, id`,
          params,
        )
      ).rows;
    });
  }

  @Get("tasks/:id")
  async getTask(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) => {
      const result = await client.query("SELECT * FROM workflow_tasks WHERE id = $1::uuid", [id]);
      const row = result.rows[0] as { scope_type: string; scope_id: string } | undefined;
      if (!row)
        throw new ApiException(403, "permission_denied", "Permission is not granted.");
      await assertScopeWithinOperatingBusiness(
        client,
        row.scope_type as PermissionScopeType,
        row.scope_id,
      );
      return result.rows[0];
    });
  }

  @Post("tasks")
  @HttpCode(201)
  async submitTask(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(workflowTaskCreateSchema))
    body: z.infer<typeof workflowTaskCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "workflow_permission_grants",
        permissionCode: "workflow.submit",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      const result = await submitWorkflowTask(client, body);
      if (!result.ok)
        throw new ApiException(403, "workflow_access_not_granted", "Permission is not granted.");
      return result;
    });
  }

  @Get("tasks/:id/decisions")
  async listDecisions(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(
      request,
      async ({ client }) =>
        (
          await client.query(
            "SELECT * FROM workflow_decisions WHERE task_id = $1::uuid ORDER BY created_at, id",
            [id],
          )
        ).rows,
    );
  }

  @Post("tasks/:id/decisions")
  @HttpCode(201)
  async decideTask(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(workflowDecisionCreateSchema))
    body: z.infer<typeof workflowDecisionCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "workflow_permission_grants",
        permissionCode: "workflow.approve",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      const result = await recordWorkflowDecision(client, {
        taskId: id,
        decision: body.decision,
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      if (!result.ok)
        throw new ApiException(403, "workflow_access_not_granted", "Permission is not granted.");
      return result;
    });
  }

  @Post("tasks/:id/escalations")
  @HttpCode(201)
  async escalateTask(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(workflowEscalationCreateSchema))
    body: z.infer<typeof workflowEscalationCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "workflow_permission_grants",
        permissionCode: "workflow.escalate",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      const prior = await client.query<{ id: string }>(
        `SELECT id FROM workflow_escalations
          WHERE tenant_id = bomi.current_tenant_id()
            AND task_id = $1::uuid
            AND assignee_user_account_id = $2::uuid
          LIMIT 1`,
        [id, body.assigneeUserAccountId],
      );
      if (prior.rows[0]) {
        throw new ApiException(
          409,
          "workflow_escalation_duplicate",
          "This task was already escalated to that person.",
        );
      }
      const result = await client.query(
        `INSERT INTO workflow_escalations (tenant_id, task_id, assignee_user_account_id, scope_type, scope_id)
        SELECT bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4::uuid`,
        [id, body.assigneeUserAccountId, body.scopeType, body.scopeId],
      );
      void result;
      return { ok: true };
    });
  }

  @Get("escalations")
  async listEscalations(@Req() request: RequestLike) {
    return this.runner.withSession(
      request,
      async ({ client }) =>
        (
          await client.query(
            `SELECT id, task_id, assignee_user_account_id, scope_type, scope_id, created_at
               FROM workflow_escalations
              ORDER BY created_at, id`,
          )
        ).rows,
    );
  }

  @Get("delegations")
  async listDelegations(@Req() request: RequestLike) {
    return this.runner.withSession(
      request,
      async ({ client }) =>
        (await client.query("SELECT * FROM workflow_delegations ORDER BY created_at, id")).rows,
    );
  }

  @Post("delegations")
  @HttpCode(201)
  async delegate(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(workflowDelegationCreateSchema))
    body: z.infer<typeof workflowDelegationCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "workflow_permission_grants",
        permissionCode: "workflow.delegate",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      const result = await client.query<{ id: string }>(
        `INSERT INTO workflow_delegations (tenant_id, delegate_user_account_id, principal_user_account_id, permission_id, scope_type, scope_id, status, owner_user_account_id)
        VALUES (bomi.current_tenant_id(), $1::uuid, bomi.current_user_account_id(), $2::uuid, $3, $4::uuid, $5, bomi.current_user_account_id()) RETURNING id`,
        [body.delegateUserAccountId, body.permissionId, body.scopeType, body.scopeId, body.status],
      );
      return { ok: true, id: result.rows[0]?.id ?? "" };
    });
  }
}

export type { SessionQueryClient, PermissionScopeType };
