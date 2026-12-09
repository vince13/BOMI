import { Body, Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  aiAnalysisFormSchema,
  aiModelVersionSchema,
  aiPromptVersionSchema,
} from "@bomi/validation";
import type { z } from "zod";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import { requirePermission } from "../modules/organisation/application/require-permission";
import { recordAiAnalysis } from "../modules/ai/application/record-ai-analysis";
import { ZodValidationPipe } from "./zod-validation.pipe";
import { ApiException } from "./api-exception";
import type { SessionQueryClient } from "../infrastructure/database/authorised-session";

@ApiTags("ai")
@ApiBearerAuth()
@Controller("api/v1/ai")
@UseGuards(AuthGuard)
export class AiController {
  constructor(private readonly runner: AuthorisedRequestRunner) {}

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
      const recorded = await client.query<{ prompt_id: string }>(
        `INSERT INTO ai_prompt_versions (
           tenant_id, model_version_id, prompt_text, scope_type, scope_id, owner_user_account_id
         ) VALUES (
           bomi.current_tenant_id(), $1::uuid, $2, $3, $4::uuid, bomi.current_user_account_id()
         ) RETURNING id AS prompt_id`,
        [body.modelVersionId, body.promptText, body.scopeType, body.scopeId],
      );
      const id = recorded.rows[0]?.prompt_id;
      if (typeof id !== "string") {
        throw new ApiException(400, "ai_prompt_not_recorded", "Prompt was not recorded.");
      }
      return { ok: true, id };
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
    throw new ApiException(400, "ai_model_scope_mismatch", "Model scope does not match the request.");
  }
}