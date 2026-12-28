import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  aiAnalysisFormSchema,
  aiAnalysisScheduleCreateSchema,
  aiAnalysisScheduleRunSchema,
  aiAnalysisScheduleStatusUpdateSchema,
  aiDefaultModelSchema,
  aiExecutableModelCreateSchema,
  aiExecutableModelUpdateSchema,
  aiFindingWorkflowCreateSchema,
  aiModelVersionSchema,
  aiPromptVersionSchema,
  aiProviderConnectionCreateSchema,
  aiProviderConnectionUpdateSchema,
  aiProviderConnectionTestSchema,
  aiProviderCredentialRotateSchema,
  aiProviderListQuerySchema,
  aiProviderModelSuggestionsQuerySchema,
  aiTaskRunCreateSchema,
  aiTaskRunListQuerySchema,
  aiTaskRunReviewSchema,
  aiUsageBudgetCreateSchema,
  aiUsageBudgetUpdateSchema,
} from "@bomi/validation";
import type { z } from "zod";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import {
  permissionGranted,
  requirePermission,
  type PermissionRequirement,
} from "../modules/organisation/application/require-permission";
import { AI_ANALYSIS_TASKS } from "../modules/ai/application/task-catalogue";
import {
  archiveExecutableModel,
  createExecutableModel,
  createProviderConnection,
  listExecutableModels,
  listProviderConnections,
  revokeProviderConnection,
  rotateProviderCredential,
  updateExecutableModel,
  updateProviderConnection,
} from "../modules/ai/application/provider-connections";
import { listProviderModelSuggestions } from "../modules/ai/application/provider-model-suggestions";
import {
  cancelTaskRun,
  createTaskRun,
  getTaskRunDetail,
  getUsageSummary,
  listTaskRuns,
  reviewTaskRun,
} from "../modules/ai/application/task-runs";
import { recordAiAnalysis } from "../modules/ai/application/record-ai-analysis";
import {
  createAnalysisSchedule,
  createFindingWorkflowTask,
  createUsageBudget,
  deleteProviderConnectionTest,
  listAnalysisSchedules,
  listDefaultModels,
  listProviderConnectionTests,
  listUsageBudgets,
  recordProviderConnectionTest,
  runAnalysisSchedule,
  runSyntheticProviderProbe,
  setDefaultModel,
  updateAnalysisScheduleStatus,
  updateUsageBudget,
} from "../modules/ai/application/platform-governance";
import { AiProviderGateway } from "../modules/ai/application/provider-gateway";
import { AiTaskWorkerDatabasePool } from "../infrastructure/database/ai-task-worker-database-pool";
import {
  listAiSourceRecords,
  listAvailableAiSourceTypes,
} from "../modules/ai/application/analysis-sources";
import {
  aiSourceRecordsQuerySchema,
  aiSourceTypesQuerySchema,
  type AiSourceRecordsQuery,
  type AiSourceTypesQuery,
} from "./ai-source-query";
import { ZodValidationPipe } from "./zod-validation.pipe";
import { ApiException } from "./api-exception";
import type { SessionQueryClient } from "../infrastructure/database/authorised-session";

@ApiTags("ai")
@ApiBearerAuth()
@Controller("api/v1/ai")
@UseGuards(AuthGuard)
export class AiController {
  private readonly providerGateway = new AiProviderGateway();

  constructor(
    private readonly runner: AuthorisedRequestRunner,
    private readonly workerDatabase: AiTaskWorkerDatabasePool,
  ) {}

  @Get("source-types")
  async sourceTypes(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(aiSourceTypesQuerySchema)) query: AiSourceTypesQuery,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "ai_permission_grants",
        permissionCode: "ai.record_analysis",
        scopeType: query.scopeType,
        scopeId: query.scopeId,
      });
      return listAvailableAiSourceTypes(client, query);
    });
  }

  @Get("source-records")
  async sourceRecords(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(aiSourceRecordsQuerySchema)) query: AiSourceRecordsQuery,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "ai_permission_grants",
        permissionCode: "ai.record_analysis",
        scopeType: query.scopeType,
        scopeId: query.scopeId,
      });
      const result = await listAiSourceRecords(client, query);
      if (!result.ok) {
        if (result.reason === "unknown_source_type") {
          throw new ApiException(
            400,
            "validation_failed",
            "Choose a recognised record type for the analysis source.",
          );
        }
        throw new ApiException(
          403,
          "permission_denied",
          "You do not have read permission for this record type at this level.",
        );
      }
      return result.records;
    });
  }

  @Post("model-versions")
  @HttpCode(201)
  async registerModel(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(aiModelVersionSchema)) body: z.infer<typeof aiModelVersionSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "ai_permission_grants",
        permissionCode: "ai.register_model",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      const recorded = await client.query<{ model_id: string }>(
        `SELECT bomi.register_ai_model($1, $2::uuid, $3, $4) AS model_id`,
        [body.scopeType, body.scopeId, body.providerLabel, body.versionLabel],
      );
      const id = recorded.rows[0]?.model_id;
      if (typeof id !== "string") {
        throw new ApiException(403, "ai_access_not_granted", "AI operation refused.");
      }
      return { ok: true, id };
    });
  }

  @Post("prompt-versions")
  @HttpCode(201)
  async registerPrompt(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(aiPromptVersionSchema)) body: z.infer<typeof aiPromptVersionSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "ai_permission_grants",
        permissionCode: "ai.register_model",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      await assertModelScope(client, body.modelVersionId, body.scopeType, body.scopeId);
      try {
        const recorded = await client.query<{ prompt_id: string }>(
          `SELECT bomi.register_ai_prompt($1::uuid, $2) AS prompt_id`,
          [body.modelVersionId, body.promptText],
        );
        const id = recorded.rows[0]?.prompt_id;
        if (typeof id !== "string") {
          throw new ApiException(400, "ai_prompt_not_recorded", "Prompt was not recorded.");
        }
        return { ok: true, id };
      } catch (error) {
        if (error instanceof ApiException) throw error;
        if (error instanceof Error && "code" in error) {
          const code = (error as { code?: string }).code;
          if (code === "42501" || code === "23514" || code === "23505") {
            throw new ApiException(403, "ai_access_not_granted", "AI operation refused.");
          }
        }
        throw error;
      }
    });
  }

  @Post("analyses")
  @HttpCode(201)
  async recordAnalysis(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(aiAnalysisFormSchema)) body: z.infer<typeof aiAnalysisFormSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "ai_permission_grants",
        permissionCode: "ai.record_analysis",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      const result = await recordAiAnalysis(client, {
        analysisKind: body.analysisKind,
        scopeType: body.scopeType,
        scopeId: body.scopeId,
        modelVersionId: body.modelVersionId,
        promptVersionId: body.promptVersionId,
        assumptions: body.assumptions,
        uncertainty: body.uncertainty,
        interpretation: body.interpretation,
        sources: [
          {
            sourceModule: body.sourceModule,
            sourceKind: body.sourceKind,
            sourceId: body.sourceId,
          },
        ],
      });
      if (!result.ok) {
        throw new ApiException(403, result.reason, "AI operation refused.");
      }
      return result;
    });
  }

  @Get("task-catalogue")
  async taskCatalogue(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => {
      await requireAnyPermissionAnywhere(client, TASK_CATALOGUE_PERMISSION_CODES);
      return AI_ANALYSIS_TASKS.map((task) => ({
        key: task.key,
        version: task.version,
        title: task.title,
        category: task.category,
        description: task.description,
        supportedScopeTypes: task.supportedScopeTypes,
        requiredCapabilities: task.requiredCapabilities,
        requiredPermissions: task.requiredPermissions.map((entry) => entry.permissionCode),
      }));
    });
  }

  @Get("provider-connections")
  async providerConnections(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(aiProviderListQuerySchema))
    query: z.infer<typeof aiProviderListQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      if (query.scopeType && query.scopeId) {
        await requireAnyPermission(
          client,
          scopedPermissions(PROVIDER_CATALOGUE_PERMISSION_CODES, query.scopeType, query.scopeId),
        );
      } else {
        await requireAnyPermissionAnywhere(client, PROVIDER_CATALOGUE_PERMISSION_CODES);
      }
      return listProviderConnections(client, query);
    });
  }

  @Get("provider-model-suggestions")
  async providerModelSuggestions(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(aiProviderModelSuggestionsQuerySchema))
    query: z.infer<typeof aiProviderModelSuggestionsQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requireAnyPermissionAnywhere(client, PROVIDER_CATALOGUE_PERMISSION_CODES);
      return listProviderModelSuggestions(query);
    });
  }

  @Post("provider-connections")
  @HttpCode(201)
  async createProviderConnectionRoute(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(aiProviderConnectionCreateSchema))
    body: z.infer<typeof aiProviderConnectionCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client, authority }) => {
      await requirePermission(client, {
        table: "ai_permission_grants",
        permissionCode: "ai.manage_providers",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return createProviderConnection(client, body, authority.tenantId);
    });
  }

  @Patch("provider-connections/:id")
  async updateProviderConnectionRoute(
    @Req() request: RequestLike,
    @Param("id", new ParseUUIDPipe()) connectionId: string,
    @Body(new ZodValidationPipe(aiProviderConnectionUpdateSchema))
    body: z.infer<typeof aiProviderConnectionUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requireConnectionManagePermission(client, connectionId);
      return updateProviderConnection(client, connectionId, body);
    });
  }

  @Post("provider-connections/:id/rotate-credential")
  async rotateProviderCredentialRoute(
    @Req() request: RequestLike,
    @Param("id", new ParseUUIDPipe()) connectionId: string,
    @Body(new ZodValidationPipe(aiProviderCredentialRotateSchema))
    body: z.infer<typeof aiProviderCredentialRotateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client, authority }) => {
      await requireConnectionManagePermission(client, connectionId);
      return rotateProviderCredential(
        client,
        { connectionId, apiKey: body.apiKey },
        authority.tenantId,
      );
    });
  }

  @Post("provider-connections/:id/revoke")
  async revokeProviderConnectionRoute(
    @Req() request: RequestLike,
    @Param("id", new ParseUUIDPipe()) connectionId: string,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requireConnectionManagePermission(client, connectionId);
      return revokeProviderConnection(client, connectionId);
    });
  }

  @Get("executable-models")
  async executableModels(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(aiProviderListQuerySchema))
    query: z.infer<typeof aiProviderListQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      if (query.scopeType && query.scopeId) {
        await requireAnyPermission(
          client,
          scopedPermissions(PROVIDER_CATALOGUE_PERMISSION_CODES, query.scopeType, query.scopeId),
        );
      } else {
        await requireAnyPermissionAnywhere(client, PROVIDER_CATALOGUE_PERMISSION_CODES);
      }
      return listExecutableModels(client, query);
    });
  }

  @Post("executable-models")
  @HttpCode(201)
  async createExecutableModelRoute(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(aiExecutableModelCreateSchema))
    body: z.infer<typeof aiExecutableModelCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requireConnectionManagePermission(client, body.connectionId);
      return createExecutableModel(client, body);
    });
  }

  @Patch("executable-models/:id")
  async updateExecutableModelRoute(
    @Req() request: RequestLike,
    @Param("id", new ParseUUIDPipe()) modelId: string,
    @Body(new ZodValidationPipe(aiExecutableModelUpdateSchema))
    body: z.infer<typeof aiExecutableModelUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const connection = await client.query<{ connection_id: string }>(
        `SELECT connection_id FROM ai_executable_models
         WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
        [modelId],
      );
      const connectionId = connection.rows[0]?.connection_id;
      if (!connectionId) {
        throw new ApiException(403, "permission_denied", "AI provider management is not granted.");
      }
      await requireConnectionManagePermission(client, connectionId);
      return updateExecutableModel(client, modelId, body);
    });
  }

  @Post("executable-models/:id/archive")
  @HttpCode(200)
  async archiveExecutableModelRoute(
    @Req() request: RequestLike,
    @Param("id", new ParseUUIDPipe()) modelId: string,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      const connection = await client.query<{ connection_id: string }>(
        `SELECT connection_id FROM ai_executable_models
         WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
        [modelId],
      );
      const connectionId = connection.rows[0]?.connection_id;
      if (!connectionId) {
        throw new ApiException(403, "permission_denied", "AI provider management is not granted.");
      }
      await requireConnectionManagePermission(client, connectionId);
      return archiveExecutableModel(client, modelId);
    });
  }

  @Get("task-runs")
  async taskRuns(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(aiTaskRunListQuerySchema))
    query: z.infer<typeof aiTaskRunListQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      if (query.scopeType && query.scopeId) {
        await requireAnyPermission(
          client,
          scopedPermissions(TASK_RUN_PERMISSION_CODES, query.scopeType, query.scopeId),
        );
      } else {
        await requireAnyPermissionAnywhere(client, TASK_RUN_PERMISSION_CODES);
      }
      return listTaskRuns(client, query);
    });
  }

  @Post("task-runs")
  @HttpCode(201)
  async createTaskRunRoute(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(aiTaskRunCreateSchema))
    body: z.infer<typeof aiTaskRunCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "ai_permission_grants",
        permissionCode: "ai.run_task",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return createTaskRun(client, body);
    });
  }

  @Get("task-runs/:id")
  async taskRunDetail(
    @Req() request: RequestLike,
    @Param("id", new ParseUUIDPipe()) runId: string,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      return getTaskRunDetail(client, runId);
    });
  }

  @Post("task-runs/:id/cancel")
  async cancelTaskRunRoute(
    @Req() request: RequestLike,
    @Param("id", new ParseUUIDPipe()) runId: string,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      return cancelTaskRun(client, runId);
    });
  }

  @Post("task-runs/:id/review")
  async reviewTaskRunRoute(
    @Req() request: RequestLike,
    @Param("id", new ParseUUIDPipe()) runId: string,
    @Body(new ZodValidationPipe(aiTaskRunReviewSchema))
    body: z.infer<typeof aiTaskRunReviewSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      return reviewTaskRun(client, runId, body);
    });
  }

  @Delete("provider-connection-tests/:id")
  @HttpCode(200)
  async deleteProviderConnectionTestRoute(
    @Req() request: RequestLike,
    @Param("id", new ParseUUIDPipe()) testId: string,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      return deleteProviderConnectionTest(client, testId);
    });
  }

  @Get("provider-connection-tests")
  async providerConnectionTests(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(aiProviderListQuerySchema))
    query: z.infer<typeof aiProviderListQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      if (query.scopeType && query.scopeId) {
        await requireAnyPermission(
          client,
          scopedPermissions(PROVIDER_TEST_READ_PERMISSIONS, query.scopeType, query.scopeId),
        );
      } else {
        await requireAnyPermissionAnywhere(client, PROVIDER_TEST_READ_PERMISSIONS);
      }
      return listProviderConnectionTests(client, query);
    });
  }

  @Post("provider-connections/:id/test")
  @HttpCode(200)
  async providerConnectionTestRoute(
    @Req() request: RequestLike,
    @Param("id", new ParseUUIDPipe()) connectionId: string,
    @Body(new ZodValidationPipe(aiProviderConnectionTestSchema))
    body: z.infer<typeof aiProviderConnectionTestSchema>,
  ) {
    const probeContext = await this.runner.withSession(request, async ({ client, authority }) => {
      const connection = await client.query<{ scope_type: string; scope_id: string }>(
        `SELECT scope_type, scope_id FROM ai_provider_connections
         WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
        [connectionId],
      );
      const row = connection.rows[0];
      if (!row) {
        throw new ApiException(
          403,
          "permission_denied",
          "You cannot test this provider connection.",
        );
      }
      await requireAnyPermission(
        client,
        scopedPermissions(PROVIDER_TEST_MUTATE_PERMISSIONS, row.scope_type, row.scope_id),
      );
      const actor = await client.query<{ id: string }>(
        `SELECT bomi.current_user_account_id()::text AS id`,
      );
      const userAccountId = actor.rows[0]?.id;
      if (!userAccountId) {
        throw new ApiException(
          403,
          "permission_denied",
          "You cannot test this provider connection.",
        );
      }
      return {
        tenantId: authority.tenantId,
        userAccountId,
        connectionId,
        modelId: body.modelId,
      };
    });
    const outcome = await runSyntheticProviderProbe(
      this.workerDatabase,
      this.providerGateway,
      probeContext,
    );
    return this.runner.withSession(request, async ({ client }) =>
      recordProviderConnectionTest(client, connectionId, body, outcome),
    );
  }

  @Get("default-models")
  async defaultModels(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(aiProviderListQuerySchema))
    query: z.infer<typeof aiProviderListQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      if (query.scopeType && query.scopeId) {
        await requireAnyPermission(
          client,
          scopedPermissions(DEFAULT_MODEL_READ_PERMISSIONS, query.scopeType, query.scopeId),
        );
      } else {
        await requireAnyPermissionAnywhere(client, DEFAULT_MODEL_READ_PERMISSIONS);
      }
      return listDefaultModels(client, query);
    });
  }

  @Post("default-models")
  @HttpCode(200)
  async setDefaultModelRoute(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(aiDefaultModelSchema))
    body: z.infer<typeof aiDefaultModelSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      return setDefaultModel(client, body);
    });
  }

  @Get("usage-budgets")
  async usageBudgets(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(aiProviderListQuerySchema))
    query: z.infer<typeof aiProviderListQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      if (query.scopeType && query.scopeId) {
        await requireAnyPermission(
          client,
          scopedPermissions(BUDGET_READ_PERMISSIONS, query.scopeType, query.scopeId),
        );
      } else {
        await requireAnyPermissionAnywhere(client, BUDGET_READ_PERMISSIONS);
      }
      return listUsageBudgets(client, query);
    });
  }

  @Post("usage-budgets")
  @HttpCode(201)
  async createUsageBudgetRoute(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(aiUsageBudgetCreateSchema))
    body: z.infer<typeof aiUsageBudgetCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "ai_permission_grants",
        permissionCode: "ai.manage_budgets",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return createUsageBudget(client, body);
    });
  }

  @Post("usage-budgets/:id")
  @HttpCode(200)
  async updateUsageBudgetRoute(
    @Req() request: RequestLike,
    @Param("id", new ParseUUIDPipe()) budgetId: string,
    @Body(new ZodValidationPipe(aiUsageBudgetUpdateSchema))
    body: z.infer<typeof aiUsageBudgetUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      return updateUsageBudget(client, budgetId, body);
    });
  }

  @Get("analysis-schedules")
  async analysisSchedules(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(aiProviderListQuerySchema))
    query: z.infer<typeof aiProviderListQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      if (query.scopeType && query.scopeId) {
        await requireAnyPermission(
          client,
          scopedPermissions(SCHEDULE_READ_PERMISSIONS, query.scopeType, query.scopeId),
        );
      } else {
        await requireAnyPermissionAnywhere(client, SCHEDULE_READ_PERMISSIONS);
      }
      return listAnalysisSchedules(client, query);
    });
  }

  @Post("analysis-schedules")
  @HttpCode(201)
  async createAnalysisScheduleRoute(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(aiAnalysisScheduleCreateSchema))
    body: z.infer<typeof aiAnalysisScheduleCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      await requirePermission(client, {
        table: "ai_permission_grants",
        permissionCode: "ai.manage_schedules",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      await requirePermission(client, {
        table: "ai_permission_grants",
        permissionCode: "ai.run_task",
        scopeType: body.scopeType,
        scopeId: body.scopeId,
      });
      return createAnalysisSchedule(client, body);
    });
  }

  @Post("analysis-schedules/:id/status")
  @HttpCode(200)
  async updateAnalysisScheduleStatusRoute(
    @Req() request: RequestLike,
    @Param("id", new ParseUUIDPipe()) scheduleId: string,
    @Body(new ZodValidationPipe(aiAnalysisScheduleStatusUpdateSchema))
    body: z.infer<typeof aiAnalysisScheduleStatusUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      return updateAnalysisScheduleStatus(client, scheduleId, body);
    });
  }

  @Post("analysis-schedules/:id/run")
  @HttpCode(201)
  async runAnalysisScheduleRoute(
    @Req() request: RequestLike,
    @Param("id", new ParseUUIDPipe()) scheduleId: string,
    @Body(new ZodValidationPipe(aiAnalysisScheduleRunSchema))
    body: z.infer<typeof aiAnalysisScheduleRunSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      return runAnalysisSchedule(client, scheduleId, body);
    });
  }

  @Post("task-runs/:id/workflow")
  @HttpCode(201)
  async createFindingWorkflowTaskRoute(
    @Req() request: RequestLike,
    @Param("id", new ParseUUIDPipe()) runId: string,
    @Body(new ZodValidationPipe(aiFindingWorkflowCreateSchema))
    body: z.infer<typeof aiFindingWorkflowCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      return createFindingWorkflowTask(client, runId, body);
    });
  }

  @Get("usage")
  async usage(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(aiProviderListQuerySchema))
    query: z.infer<typeof aiProviderListQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => {
      if (query.scopeType && query.scopeId) {
        await requireAnyPermission(
          client,
          scopedPermissions(USAGE_READ_PERMISSION_CODES, query.scopeType, query.scopeId),
        );
      } else {
        await requireAnyPermissionAnywhere(client, USAGE_READ_PERMISSION_CODES);
      }
      return getUsageSummary(client, query);
    });
  }
}

const TASK_CATALOGUE_PERMISSION_CODES = [
  "ai.manage_providers",
  "ai.run_task",
  "ai.review_output",
  "ai.read",
] as const;

const PROVIDER_CATALOGUE_PERMISSION_CODES = [
  "ai.manage_providers",
  "ai.test_providers",
  "ai.run_task",
  "ai.review_output",
  "ai.read",
] as const;

const PROVIDER_TEST_READ_PERMISSIONS = [
  "ai.test_providers",
  "ai.manage_providers",
  "ai.run_task",
  "ai.review_output",
  "ai.read",
] as const;

const PROVIDER_TEST_MUTATE_PERMISSIONS = ["ai.test_providers", "ai.manage_providers"] as const;

const DEFAULT_MODEL_READ_PERMISSIONS = [
  "ai.manage_providers",
  "ai.run_task",
  "ai.review_output",
  "ai.read",
] as const;

const BUDGET_READ_PERMISSIONS = ["ai.view_usage", "ai.manage_budgets", "ai.read"] as const;

const SCHEDULE_READ_PERMISSIONS = [
  "ai.manage_schedules",
  "ai.run_task",
  "ai.review_output",
  "ai.read",
] as const;

const TASK_RUN_PERMISSION_CODES = ["ai.run_task", "ai.review_output", "ai.read"] as const;
const USAGE_READ_PERMISSION_CODES = [
  "ai.view_usage",
  "ai.manage_budgets",
  "ai.run_task",
  "ai.review_output",
  "ai.read",
] as const;

function scopedPermissions(
  permissionCodes: readonly string[],
  scopeType: string,
  scopeId: string,
): readonly PermissionRequirement[] {
  return permissionCodes.map((permissionCode) => ({
    table: "ai_permission_grants" as const,
    permissionCode,
    scopeType: scopeType as PermissionRequirement["scopeType"],
    scopeId,
  }));
}

async function requireAnyPermission(
  client: SessionQueryClient,
  requirements: readonly PermissionRequirement[],
): Promise<void> {
  for (const requirement of requirements) {
    if (await permissionGranted(client, requirement)) return;
  }
  throw new ApiException(403, "permission_denied", "Permission is not granted.");
}

async function requireAnyPermissionAnywhere(
  client: SessionQueryClient,
  permissionCodes: readonly string[],
): Promise<void> {
  const result = await client.query<{ allowed: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM ai_permission_grants AS access_grant
       JOIN permissions AS permission ON permission.id = access_grant.permission_id
       WHERE access_grant.tenant_id = bomi.current_tenant_id()
         AND access_grant.actor_user_account_id = bomi.current_user_account_id()
         AND access_grant.status = 'active'
         AND permission.code = ANY($1::text[])
     ) AS allowed`,
    [permissionCodes],
  );
  if (result.rows[0]?.allowed !== true) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
}

async function requireConnectionManagePermission(
  client: SessionQueryClient,
  connectionId: string,
): Promise<void> {
  const result = await client.query<{ scope_type: string; scope_id: string }>(
    `SELECT scope_type, scope_id FROM ai_provider_connections
     WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
    [connectionId],
  );
  const connection = result.rows[0];
  if (!connection) {
    throw new ApiException(403, "permission_denied", "AI provider management is not granted.");
  }
  await requirePermission(client, {
    table: "ai_permission_grants",
    permissionCode: "ai.manage_providers",
    scopeType: connection.scope_type as PermissionRequirement["scopeType"],
    scopeId: connection.scope_id,
  });
}

async function assertModelScope(
  client: SessionQueryClient,
  modelVersionId: string,
  scopeType: string,
  scopeId: string,
): Promise<void> {
  const row = await client.query<{ scope_type: string; scope_id: string }>(
    `SELECT scope_type, scope_id FROM ai_model_versions
     WHERE tenant_id = bomi.current_tenant_id() AND id = $1::uuid`,
    [modelVersionId],
  );
  const hit = row.rows[0];
  if (!hit || hit.scope_type !== scopeType || hit.scope_id !== scopeId) {
    throw new ApiException(
      400,
      "ai_model_scope_mismatch",
      "Model scope does not match the request.",
    );
  }
}
