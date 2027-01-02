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
  Res,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import {
  momentsCategoriesQuerySchema,
  momentsCategoryCreateSchema,
  momentsCategoryUpdateSchema,
  momentsContextQuerySchema,
  momentsEventCreateSchema,
  momentsEventGallerySchema,
  momentsEventListQuerySchema,
  momentsEventTransitionSchema,
  momentsEventUpdateSchema,
  momentsEventUploadAccessSchema,
  momentsMediaContentQuerySchema,
  momentsMediaListQuerySchema,
  momentsMediaModerateSchema,
  momentsUploadGrantCreateSchema,
  momentsShareGrantCreateSchema,
  momentsRetentionHoldSchema,
  momentsRemovalResolveSchema,
  momentsOperationsQuerySchema,
} from "@bomi/validation";
import type { z } from "zod";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import { ZodValidationPipe } from "./zod-validation.pipe";
import * as moments from "../modules/moments/application/moments";

@ApiTags("moments")
@ApiBearerAuth()
@Controller("api/v1/moments")
@UseGuards(AuthGuard)
export class MomentsController {
  constructor(private readonly runner: AuthorisedRequestRunner) {}

  @Get("context")
  async context(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(momentsContextQuerySchema))
    query: z.infer<typeof momentsContextQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.getMomentsContext(client, query.businessId),
    );
  }

  @Get("event-categories")
  async categories(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(momentsCategoriesQuerySchema))
    query: z.infer<typeof momentsCategoriesQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.listEventCategories(client, query.installationId),
    );
  }

  @Post("event-categories")
  @HttpCode(201)
  async createCategory(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(momentsCategoryCreateSchema))
    body: z.infer<typeof momentsCategoryCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.createEventCategory(client, body),
    );
  }

  @Patch("event-categories/:id")
  async updateCategory(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(momentsCategoryUpdateSchema))
    body: z.infer<typeof momentsCategoryUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.updateEventCategory(client, id, body),
    );
  }

  @Get("events")
  async events(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(momentsEventListQuerySchema))
    query: z.infer<typeof momentsEventListQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.listEvents(client, query.businessId),
    );
  }

  @Post("events")
  @HttpCode(201)
  async createEvent(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(momentsEventCreateSchema))
    body: z.infer<typeof momentsEventCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.createEvent(client, body),
    );
  }

  @Get("events/:id")
  async event(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.getEvent(client, id),
    );
  }

  @Patch("events/:id")
  async updateEvent(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(momentsEventUpdateSchema))
    body: z.infer<typeof momentsEventUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.updateEvent(client, id, body),
    );
  }

  @Post("events/:id/suspend")
  @HttpCode(200)
  async suspendEvent(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(momentsEventTransitionSchema))
    body: z.infer<typeof momentsEventTransitionSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.suspendEvent(client, id, body),
    );
  }

  @Post("events/:id/reactivate")
  @HttpCode(200)
  async reactivateEvent(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(momentsEventTransitionSchema))
    body: z.infer<typeof momentsEventTransitionSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.reactivateEvent(client, id, body),
    );
  }

  @Post("events/:id/archive")
  @HttpCode(200)
  async archiveEvent(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(momentsEventTransitionSchema))
    body: z.infer<typeof momentsEventTransitionSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.archiveEvent(client, id, body),
    );
  }

  @Patch("events/:id/upload-access")
  async setUploadAccess(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(momentsEventUploadAccessSchema))
    body: z.infer<typeof momentsEventUploadAccessSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.setEventUploadAccess(client, id, body),
    );
  }

  @Patch("events/:id/gallery")
  async setGallery(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(momentsEventGallerySchema))
    body: z.infer<typeof momentsEventGallerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.setEventGallery(client, id, body),
    );
  }

  @Get("events/:id/upload-grants")
  async uploadGrants(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.listUploadGrants(client, id),
    );
  }

  @Post("events/:id/upload-grants")
  @HttpCode(201)
  async createUploadGrant(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(momentsUploadGrantCreateSchema))
    body: z.infer<typeof momentsUploadGrantCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.createUploadGrant(client, id, body),
    );
  }

  @Post("upload-grants/:id/revoke")
  @HttpCode(200)
  async revokeUploadGrant(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.revokeUploadGrant(client, id),
    );
  }

  @Get("events/:id/media")
  async eventMedia(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Query(new ZodValidationPipe(momentsMediaListQuerySchema))
    query: z.infer<typeof momentsMediaListQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.listEventMedia(client, id, query.status),
    );
  }

  @Post("media/:id/moderate")
  @HttpCode(200)
  async moderateMedia(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(momentsMediaModerateSchema))
    body: z.infer<typeof momentsMediaModerateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.moderateMedia(client, id, body),
    );
  }

  @Get("media/:id/content")
  async mediaContent(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Query(new ZodValidationPipe(momentsMediaContentQuerySchema))
    query: z.infer<typeof momentsMediaContentQuerySchema>,
    @Res() response: Response,
  ) {
    const result = await this.runner.withSession(request, async ({ client }) =>
      moments.getOperatorMediaContent(client, id, query.derivative),
    );
    response.setHeader("content-type", result.contentType);
    response.setHeader("content-length", String(result.bytes.length));
    response.setHeader("cache-control", "private, no-store");
    response.setHeader("x-content-type-options", "nosniff");
    const filename = (result.filename ?? "media").replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
    response.setHeader("content-disposition", `inline; filename="${filename}"`);
    response.send(result.bytes);
  }

  @Get("events/:id/share-grants")
  async shareGrants(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.listShareGrants(client, id),
    );
  }

  @Post("events/:id/share-grants")
  @HttpCode(201)
  async createShareGrant(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(momentsShareGrantCreateSchema))
    body: z.infer<typeof momentsShareGrantCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.createShareGrant(client, id, body),
    );
  }

  @Post("share-grants/:id/revoke")
  @HttpCode(200)
  async revokeShareGrant(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.revokeShareGrant(client, id),
    );
  }

  @Get("events/:id/removal-requests")
  async removalRequests(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.listRemovalRequests(client, id),
    );
  }

  @Post("removal-requests/:id/resolve")
  @HttpCode(200)
  async resolveRemovalRequest(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(momentsRemovalResolveSchema))
    body: z.infer<typeof momentsRemovalResolveSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.resolveRemovalRequest(client, id, body),
    );
  }

  @Get("events/:id/consent-records")
  async consentRecords(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.listEventConsentRecords(client, id),
    );
  }

  @Patch("events/:id/retention-hold")
  async setEventRetentionHold(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(momentsRetentionHoldSchema))
    body: z.infer<typeof momentsRetentionHoldSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.setEventRetentionHold(client, id, body),
    );
  }

  @Patch("media/:id/retention-hold")
  async setMediaRetentionHold(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(momentsRetentionHoldSchema))
    body: z.infer<typeof momentsRetentionHoldSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.setMediaRetentionHold(client, id, body),
    );
  }

  @Get("operations/summary")
  async operationsSummary(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(momentsOperationsQuerySchema))
    query: z.infer<typeof momentsOperationsQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      moments.getMomentsOperationalSummary(client, query.businessId),
    );
  }

  @Get("media/:id/download")
  async downloadMedia(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Res() response: Response,
  ) {
    const outcome = await this.runner.withSession(request, async ({ client }) =>
      moments.downloadOperatorMedia(client, id),
    );
    if (!outcome.ok) throw outcome.error;
    const result = outcome.result;
    response.setHeader("content-type", result.contentType);
    response.setHeader("content-length", String(result.bytes.length));
    response.setHeader("cache-control", "private, no-store");
    response.setHeader("x-content-type-options", "nosniff");
    const filename = (result.filename || "moment-photo").replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
    response.setHeader("content-disposition", `attachment; filename="${filename}"`);
    response.send(result.bytes);
  }

  @Get("events/:id/download")
  async downloadEvent(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Res() response: Response,
  ) {
    const outcome = await this.runner.withSession(request, async ({ client }) =>
      moments.downloadOperatorEventZip(client, id),
    );
    if (!outcome.ok) throw outcome.error;
    const result = outcome.result;
    response.setHeader("content-type", result.contentType);
    response.setHeader("content-length", String(result.bytes.length));
    response.setHeader("cache-control", "private, no-store");
    response.setHeader("x-content-type-options", "nosniff");
    const filename = (result.filename || "moments-gallery.zip").replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
    response.setHeader("content-disposition", `attachment; filename="${filename}"`);
    response.send(result.bytes);
  }
}
