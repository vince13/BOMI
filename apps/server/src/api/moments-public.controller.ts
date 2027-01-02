import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import {
  momentsMediaContentQuerySchema,
  momentsPublicCompleteSchema,
  momentsPublicUploadIntentSchema,
  momentsRemovalRequestCreateSchema,
  type MomentsPublicCompleteInput,
  type MomentsPublicUploadIntentInput,
  type MomentsRemovalRequestCreateInput,
} from "@bomi/validation";
import { resolveClientIp } from "../infrastructure/storefront/client-ip";
import { PublicRequestRunner } from "../infrastructure/database/public-request-runner";
import type { StorefrontRequestLike } from "../infrastructure/storefront/storefront-request-runner";
import { ZodValidationPipe } from "./zod-validation.pipe";
import * as moments from "../modules/moments/application/moments";

/** Unauthenticated BOMI Moments guest upload and public gallery endpoints. Token/slug scoped. */
@ApiTags("moments-public")
@Controller("api/v1/moments/public")
export class MomentsPublicController {
  constructor(private readonly runner: PublicRequestRunner) {}

  @Get("upload/:token")
  async uploadContext(
    @Req() request: StorefrontRequestLike,
    @Param("token") token: string,
  ) {
    const clientKey = resolveClientIp(request);
    return this.runner.withPublicSession((client) =>
      moments.getPublicUploadContext(client, token, clientKey),
    );
  }

  @Post("upload/:token/sessions")
  @HttpCode(201)
  async createSession(
    @Req() request: StorefrontRequestLike,
    @Param("token") token: string,
    @Body(new ZodValidationPipe(momentsPublicUploadIntentSchema))
    body: MomentsPublicUploadIntentInput,
  ) {
    const clientKey = resolveClientIp(request);
    return this.runner.withPublicSession((client) =>
      moments.createPublicUploadSession(client, token, body, clientKey),
    );
  }

  @Post("upload/:token/sessions/:sessionId/complete")
  @HttpCode(200)
  async completeSession(
    @Req() request: StorefrontRequestLike,
    @Param("token") token: string,
    @Param("sessionId") sessionId: string,
    @Body(new ZodValidationPipe(momentsPublicCompleteSchema))
    body: MomentsPublicCompleteInput,
  ) {
    const clientKey = resolveClientIp(request);
    const outcome = await this.runner.withPublicSession((client) =>
      moments.completePublicUpload(client, token, sessionId, body, clientKey),
    );
    if (!outcome.ok) throw outcome.error;
    return {
      success: outcome.success,
      duplicate: outcome.duplicate,
      status: outcome.status,
    };
  }

  @Get("galleries/:slug")
  async gallery(@Param("slug") slug: string) {
    return this.runner.withPublicSession((client) =>
      moments.getPublicGallery(client, slug),
    );
  }

  @Get("galleries/:slug/media/:reference/content")
  async galleryMedia(
    @Param("slug") slug: string,
    @Param("reference") reference: string,
    @Query(new ZodValidationPipe(momentsMediaContentQuerySchema))
    query: { derivative: "thumbnail" | "original" },
    @Res() response: Response,
  ) {
    const result = await this.runner.withPublicSession((client) =>
      moments.getPublicGalleryMedia(client, slug, reference, query.derivative),
    );
    response.setHeader("content-type", result.contentType);
    response.setHeader("content-length", String(result.bytes.length));
    response.setHeader("cache-control", "private, no-store");
    response.setHeader("x-content-type-options", "nosniff");
    response.setHeader("content-disposition", "inline");
    response.send(result.bytes);
  }

  @Get("galleries/:slug/media/:reference/download")
  async galleryMediaDownload(
    @Req() request: StorefrontRequestLike,
    @Param("slug") slug: string,
    @Param("reference") reference: string,
    @Res() response: Response,
  ) {
    const clientKey = resolveClientIp(request);
    const outcome = await this.runner.withPublicSession((client) =>
      moments.downloadPublicGalleryMedia(client, slug, reference, clientKey),
    );
    if (!outcome.ok) throw outcome.error;
    const result = outcome.result;
    response.setHeader("content-type", result.contentType);
    response.setHeader("content-length", String(result.bytes.length));
    response.setHeader("cache-control", "private, no-store");
    response.setHeader("x-content-type-options", "nosniff");
    const filename = result.filename.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
    response.setHeader("content-disposition", `attachment; filename="${filename}"`);
    response.send(result.bytes);
  }

  @Get("galleries/:slug/download")
  async galleryDownload(
    @Req() request: StorefrontRequestLike,
    @Param("slug") slug: string,
    @Res() response: Response,
  ) {
    const clientKey = resolveClientIp(request);
    const outcome = await this.runner.withPublicSession((client) =>
      moments.downloadPublicGalleryZip(client, slug, clientKey),
    );
    if (!outcome.ok) throw outcome.error;
    const result = outcome.result;
    response.setHeader("content-type", result.contentType);
    response.setHeader("content-length", String(result.bytes.length));
    response.setHeader("cache-control", "private, no-store");
    response.setHeader("x-content-type-options", "nosniff");
    const filename = result.filename.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
    response.setHeader("content-disposition", `attachment; filename="${filename}"`);
    response.send(result.bytes);
  }

  @Get("shares/:token")
  async shareGallery(
    @Req() request: StorefrontRequestLike,
    @Param("token") token: string,
  ) {
    const clientKey = resolveClientIp(request);
    return this.runner.withPublicSession((client) =>
      moments.getPublicShareGallery(client, token, clientKey),
    );
  }

  @Get("shares/:token/media/:reference/content")
  async shareMedia(
    @Req() request: StorefrontRequestLike,
    @Param("token") token: string,
    @Param("reference") reference: string,
    @Query(new ZodValidationPipe(momentsMediaContentQuerySchema))
    query: { derivative: "thumbnail" | "original" },
    @Res() response: Response,
  ) {
    const clientKey = resolveClientIp(request);
    const result = await this.runner.withPublicSession((client) =>
      moments.getPublicShareMedia(client, token, reference, query.derivative, clientKey),
    );
    response.setHeader("content-type", result.contentType);
    response.setHeader("content-length", String(result.bytes.length));
    response.setHeader("cache-control", "private, no-store");
    response.setHeader("x-content-type-options", "nosniff");
    response.setHeader("content-disposition", "inline");
    response.send(result.bytes);
  }

  @Get("shares/:token/media/:reference/download")
  async shareMediaDownload(
    @Req() request: StorefrontRequestLike,
    @Param("token") token: string,
    @Param("reference") reference: string,
    @Res() response: Response,
  ) {
    const clientKey = resolveClientIp(request);
    const outcome = await this.runner.withPublicSession((client) =>
      moments.downloadPublicShareMedia(client, token, reference, clientKey),
    );
    if (!outcome.ok) throw outcome.error;
    const result = outcome.result;
    response.setHeader("content-type", result.contentType);
    response.setHeader("content-length", String(result.bytes.length));
    response.setHeader("cache-control", "private, no-store");
    response.setHeader("x-content-type-options", "nosniff");
    const filename = result.filename.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
    response.setHeader("content-disposition", `attachment; filename="${filename}"`);
    response.send(result.bytes);
  }

  @Get("shares/:token/download")
  async shareDownload(
    @Req() request: StorefrontRequestLike,
    @Param("token") token: string,
    @Res() response: Response,
  ) {
    const clientKey = resolveClientIp(request);
    const outcome = await this.runner.withPublicSession((client) =>
      moments.downloadPublicShareZip(client, token, clientKey),
    );
    if (!outcome.ok) throw outcome.error;
    const result = outcome.result;
    response.setHeader("content-type", result.contentType);
    response.setHeader("content-length", String(result.bytes.length));
    response.setHeader("cache-control", "private, no-store");
    response.setHeader("x-content-type-options", "nosniff");
    const filename = result.filename.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
    response.setHeader("content-disposition", `attachment; filename="${filename}"`);
    response.send(result.bytes);
  }

  @Post("removal-requests")
  @HttpCode(202)
  async removalRequest(
    @Req() request: StorefrontRequestLike,
    @Body(new ZodValidationPipe(momentsRemovalRequestCreateSchema))
    body: MomentsRemovalRequestCreateInput,
  ) {
    const clientKey = resolveClientIp(request);
    return this.runner.withPublicSession((client) =>
      moments.createPublicRemovalRequest(client, body, clientKey),
    );
  }
}
