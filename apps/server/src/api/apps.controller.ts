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
  appCatalogueQuerySchema,
  appInstallationConfigUpdateSchema,
  appInstallationCreateSchema,
  appInstallationListQuerySchema,
  appInstallationTransitionSchema,
  appInstallationUpgradeSchema,
} from "@bomi/validation";
import type { z } from "zod";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import { ZodValidationPipe } from "./zod-validation.pipe";
import * as appHub from "../modules/app-hub/application/app-hub";

/** BOMI App Hub operator API. Business-scoped installations, configuration and lifecycle. */
@ApiTags("apps")
@ApiBearerAuth()
@Controller("api/v1/apps")
@UseGuards(AuthGuard)
export class AppsController {
  constructor(private readonly runner: AuthorisedRequestRunner) {}

  @Get("catalogue")
  async catalogue(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(appCatalogueQuerySchema))
    query: z.infer<typeof appCatalogueQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      appHub.listCatalogue(client, query.businessId),
    );
  }

  @Get("installations")
  async installations(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(appInstallationListQuerySchema))
    query: z.infer<typeof appInstallationListQuerySchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      appHub.listInstallations(client, query.businessId),
    );
  }

  @Get("installations/:id")
  async installation(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      appHub.getInstallation(client, id),
    );
  }

  @Post("installations")
  @HttpCode(201)
  async install(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(appInstallationCreateSchema))
    body: z.infer<typeof appInstallationCreateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      appHub.installApplication(client, body),
    );
  }

  @Patch("installations/:id/config")
  async updateConfig(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(appInstallationConfigUpdateSchema))
    body: z.infer<typeof appInstallationConfigUpdateSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      appHub.updateInstallationConfig(client, id, body),
    );
  }

  @Post("installations/:id/upgrade")
  @HttpCode(200)
  async upgrade(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(appInstallationUpgradeSchema))
    body: z.infer<typeof appInstallationUpgradeSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      appHub.upgradeInstallation(client, id, body),
    );
  }

  @Post("installations/:id/activate")
  @HttpCode(200)
  async activate(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(appInstallationTransitionSchema))
    body: z.infer<typeof appInstallationTransitionSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      appHub.activateInstallation(client, id, body),
    );
  }

  @Post("installations/:id/suspend")
  @HttpCode(200)
  async suspend(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(appInstallationTransitionSchema))
    body: z.infer<typeof appInstallationTransitionSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      appHub.suspendInstallation(client, id, body),
    );
  }

  @Post("installations/:id/reactivate")
  @HttpCode(200)
  async reactivate(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(appInstallationTransitionSchema))
    body: z.infer<typeof appInstallationTransitionSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      appHub.reactivateInstallation(client, id, body),
    );
  }

  @Post("installations/:id/uninstall")
  @HttpCode(200)
  async uninstall(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(appInstallationTransitionSchema))
    body: z.infer<typeof appInstallationTransitionSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      appHub.uninstallInstallation(client, id, body),
    );
  }
}
