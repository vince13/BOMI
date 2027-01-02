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
  type MomentsPublicCompleteInput,
  type MomentsPublicUploadIntentInput,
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
}
