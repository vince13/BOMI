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
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  appChannelAdaptersQuerySchema,
  appChannelCapabilitiesUpdateSchema,
  appChannelListQuerySchema,
  appChannelRegisterSchema,
  appPlacementConfigUpdateSchema,
  appPlacementCreateSchema,
  appPlacementListQuerySchema,
  appPlacementTransitionSchema,
} from "@bomi/validation";
import type { z } from "zod";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  StorefrontRequestRunner,
  type StorefrontRequestLike,
} from "../infrastructure/storefront/storefront-request-runner";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import { ZodValidationPipe } from "./zod-validation.pipe";
import * as placements from "../modules/app-hub/application/app-placements";

/** BOMI App Hub WP02 — storefront-backed channels and application placements. */
@ApiTags("apps")
@ApiBearerAuth()
@Controller("api/v1/apps")
@UseGuards(AuthGuard)
export class AppsPlacementsController {
  constructor(private readonly runner: AuthorisedRequestRunner) {}

  @Get("channel-adapters")
  async channelAdapters(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(appChannelAdaptersQuerySchema))
    query: z.infer<typeof appChannelAdaptersQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      placements.listChannelAdapters(client, query.businessId),
    );
  }

  @Get("storefronts")
  async storefronts(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(appChannelListQuerySchema))
    query: z.infer<typeof appChannelListQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      placements.listAvailableStorefronts(client, query.businessId),
    );
  }

  @Get("channels")
  async channels(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(appChannelListQuerySchema))
    query: z.infer<typeof appChannelListQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      placements.listChannels(client, query.businessId),
    );
  }

  @Post("channels")
  @HttpCode(201)
  async registerChannel(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(appChannelRegisterSchema))
    body: z.infer<typeof appChannelRegisterSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      placements.registerChannel(client, body),
    );
  }

  @Patch("channels/:id/capabilities")
  async updateCapabilities(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(appChannelCapabilitiesUpdateSchema))
    body: z.infer<typeof appChannelCapabilitiesUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      placements.updateChannelCapabilities(client, id, body),
    );
  }

  @Get("placements")
  async listPlacements(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(appPlacementListQuerySchema))
    query: z.infer<typeof appPlacementListQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      placements.listPlacements(client, query.businessId),
    );
  }

  @Get("placements/:id")
  async placement(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      placements.getPlacement(client, id),
    );
  }

  @Post("placements")
  @HttpCode(201)
  async createPlacement(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(appPlacementCreateSchema))
    body: z.infer<typeof appPlacementCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      placements.createPlacement(client, body),
    );
  }

  @Patch("placements/:id/config")
  async updatePlacementConfig(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(appPlacementConfigUpdateSchema))
    body: z.infer<typeof appPlacementConfigUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      placements.updatePlacementConfig(client, id, body),
    );
  }

  @Post("placements/:id/ready")
  @HttpCode(200)
  async ready(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(appPlacementTransitionSchema))
    body: z.infer<typeof appPlacementTransitionSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      placements.markPlacementReady(client, id, body),
    );
  }

  @Post("placements/:id/publish")
  @HttpCode(200)
  async publish(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(appPlacementTransitionSchema))
    body: z.infer<typeof appPlacementTransitionSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      placements.publishPlacement(client, id, body),
    );
  }

  @Post("placements/:id/suspend")
  @HttpCode(200)
  async suspend(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(appPlacementTransitionSchema))
    body: z.infer<typeof appPlacementTransitionSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      placements.suspendPlacement(client, id, body),
    );
  }

  @Post("placements/:id/unpublish")
  @HttpCode(200)
  async unpublish(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(appPlacementTransitionSchema))
    body: z.infer<typeof appPlacementTransitionSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      placements.unpublishPlacement(client, id, body),
    );
  }
}

/** Signed storefront deployment API. Authentication is the existing storefront HMAC credential. */
@ApiTags("apps-public")
@Controller("api/v1/storefront/apps")
export class AppDeploymentController {
  constructor(private readonly runner: StorefrontRequestRunner) {}

  @Get("deployments")
  async deployments(@Req() request: StorefrontRequestLike) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      placements.getAppDeployment(client),
    );
  }
}
