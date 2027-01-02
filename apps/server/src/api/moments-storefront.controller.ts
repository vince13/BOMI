import {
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
import { ZodValidationPipe } from "./zod-validation.pipe";
import { momentsMediaContentQuerySchema } from "@bomi/validation";
import {
  StorefrontRequestRunner,
  type StorefrontRequestLike,
} from "../infrastructure/storefront/storefront-request-runner";
import * as momentsStorefront from "../modules/moments/application/moments-storefront";

/** Signed storefront Moments contract for approved channel frontends (D Sams BFF). */
@ApiTags("moments-storefront")
@Controller("api/v1/storefront/moments")
export class MomentsStorefrontController {
  constructor(private readonly runner: StorefrontRequestRunner) {}

  @Get("events")
  async events(@Req() request: StorefrontRequestLike) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      momentsStorefront.listStorefrontMomentsEvents(client),
    );
  }

  @Get("events/:slug")
  async event(@Req() request: StorefrontRequestLike, @Param("slug") slug: string) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      momentsStorefront.getStorefrontMomentsEvent(client, slug),
    );
  }

  @Get("events/:slug/media/:reference/content")
  async media(
    @Req() request: StorefrontRequestLike,
    @Param("slug") slug: string,
    @Param("reference") reference: string,
    @Query(new ZodValidationPipe(momentsMediaContentQuerySchema))
    query: { derivative: "thumbnail" | "original" },
    @Res() response: Response,
  ) {
    const result = await this.runner.withStorefrontSession(request, async ({ client }) =>
      momentsStorefront.getStorefrontMomentsMedia(client, slug, reference, query.derivative),
    );
    response.setHeader("content-type", result.contentType);
    response.setHeader("content-length", String(result.bytes.length));
    response.setHeader("cache-control", "private, no-store");
    response.setHeader("x-content-type-options", "nosniff");
    response.setHeader("content-disposition", "inline");
    response.send(result.bytes);
  }

  @Post("events/:slug/upload-link")
  @HttpCode(201)
  async uploadLink(
    @Req() request: StorefrontRequestLike,
    @Param("slug") slug: string,
  ) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      momentsStorefront.createStorefrontMomentsUploadLink(client, slug),
    );
  }
}
