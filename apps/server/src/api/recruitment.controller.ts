import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  recruitmentApplicationAssignSchema,
  recruitmentApplicationNoteSchema,
  recruitmentApplicationStageSchema,
  recruitmentBusinessSettingsUpdateSchema,
  recruitmentHireConfirmSchema,
  recruitmentHirePrepareSchema,
  recruitmentOpeningCreateSchema,
  recruitmentOpeningUpdateSchema,
} from "@bomi/validation";
import type { z } from "zod";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import { ZodValidationPipe } from "./zod-validation.pipe";
import * as recruitment from "../modules/recruitment/application/recruitment";

@ApiTags("recruitment")
@ApiBearerAuth()
@Controller("api/v1/recruitment")
@UseGuards(AuthGuard)
export class RecruitmentController {
  constructor(private readonly runner: AuthorisedRequestRunner) {}

  @Get("overview")
  async overview(@Req() request: RequestLike, @Query("businessId") businessId?: string) {
    return this.runner.withSession(request, async ({ client }) =>
      recruitment.recruitmentOverview(client, businessId),
    );
  }

  @Get("settings")
  async settings(@Req() request: RequestLike, @Query("businessId") businessId: string) {
    return this.runner.withSession(request, async ({ client }) =>
      recruitment.getRecruitmentSettings(client, businessId),
    );
  }

  @Patch("settings")
  async updateSettings(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(recruitmentBusinessSettingsUpdateSchema))
    body: z.infer<typeof recruitmentBusinessSettingsUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      recruitment.updateRecruitmentSettings(client, body),
    );
  }

  @Get("openings")
  async openings(@Req() request: RequestLike, @Query("businessId") businessId?: string) {
    return this.runner.withSession(request, async ({ client }) =>
      recruitment.listOpenings(client, businessId),
    );
  }

  @Get("openings/:id")
  async opening(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) => recruitment.getOpening(client, id));
  }

  @Get("openings/:id/events")
  async openingEvents(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      recruitment.listOpeningEvents(client, id),
    );
  }

  @Post("openings")
  @HttpCode(201)
  async createOpening(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(recruitmentOpeningCreateSchema))
    body: z.infer<typeof recruitmentOpeningCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) => recruitment.createOpening(client, body));
  }

  @Patch("openings/:id")
  async updateOpening(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(recruitmentOpeningUpdateSchema))
    body: z.infer<typeof recruitmentOpeningUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      recruitment.updateOpening(client, id, body),
    );
  }

  @Get("collaborators")
  async collaborators(
    @Req() request: RequestLike,
    @Query("scopeType") scopeType: string,
    @Query("scopeId") scopeId: string,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      recruitment.listRecruitmentCollaborators(client, scopeType, scopeId),
    );
  }

  @Get("applications")
  async applications(
    @Req() request: RequestLike,
    @Query("businessId") businessId?: string,
    @Query("archived") archived?: string,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      recruitment.listApplications(client, businessId, {
        archived: archived === "true" || archived === "1",
      }),
    );
  }

  @Get("applications/:id")
  async application(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) => recruitment.getApplication(client, id));
  }

  @Get("applications/:id/documents/:documentId/download")
  async downloadDocument(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Param("documentId") documentId: string,
    @Query("expiresInSeconds") expiresInSeconds?: string,
  ) {
    const parsed = expiresInSeconds ? Number(expiresInSeconds) : undefined;
    const expiry =
      parsed !== undefined && Number.isInteger(parsed) && parsed >= 1 && parsed <= 300 ? parsed : undefined;
    return this.runner.withSession(request, async ({ client }) =>
      recruitment.createApplicationDocumentDownload(client, id, documentId, expiry),
    );
  }

  @Post("applications/:id/stage")
  async stage(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(recruitmentApplicationStageSchema))
    body: z.infer<typeof recruitmentApplicationStageSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      recruitment.changeApplicationStage(client, id, body),
    );
  }

  @Post("applications/:id/archive")
  @HttpCode(200)
  async archiveApplication(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      recruitment.archiveApplication(client, id),
    );
  }

  @Post("applications/:id/unarchive")
  @HttpCode(200)
  async unarchiveApplication(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      recruitment.unarchiveApplication(client, id),
    );
  }

  @Post("applications/:id/assign")
  async assign(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(recruitmentApplicationAssignSchema))
    body: z.infer<typeof recruitmentApplicationAssignSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      recruitment.assignApplication(client, id, body),
    );
  }

  @Post("applications/:id/notes")
  @HttpCode(201)
  async note(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(recruitmentApplicationNoteSchema))
    body: z.infer<typeof recruitmentApplicationNoteSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      recruitment.addApplicationNote(client, id, body),
    );
  }

  @Post("applications/:id/prepare-onboarding")
  async prepareOnboarding(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(recruitmentHirePrepareSchema))
    _body: z.infer<typeof recruitmentHirePrepareSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      recruitment.prepareHireOnboarding(client, id),
    );
  }

  @Post("applications/:id/expire-retention")
  async expireRetention(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      recruitment.expireApplicationRetention(client, id),
    );
  }

  @Post("applications/:id/confirm-onboarding")
  async confirmOnboarding(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(recruitmentHireConfirmSchema))
    body: z.infer<typeof recruitmentHireConfirmSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      recruitment.confirmHireOnboarding(client, id, body),
    );
  }
}
