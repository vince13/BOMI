import { Body, Controller, Get, HttpCode, Param, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import { ZodValidationPipe } from "./zod-validation.pipe";
import {
  confirmBusinessActivationOwner,
  createBusinessActivationRequest,
  linkActivationOnboardingSession,
  listBusinessActivationRequests,
  provisionIndependentTenantActivation,
} from "../modules/organisation/application/business-activation";

const createSchema = z
  .object({
    arrangement: z.enum(["model_a", "model_b"]),
  })
  .strict();

const provisionSchema = z
  .object({
    legalName: z.string().trim().min(1).max(200),
  })
  .strict();

const linkSchema = z
  .object({
    onboardingSessionId: z.string().uuid(),
  })
  .strict();

@ApiTags("business-activation")
@ApiBearerAuth()
@Controller("api/v1/business-activations")
@UseGuards(AuthGuard)
export class BusinessActivationController {
  constructor(private readonly runner: AuthorisedRequestRunner) {}

  @Get()
  @ApiOkResponse({ description: "Business activation requests visible to the caller in this tenant." })
  async list(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) =>
      listBusinessActivationRequests(client),
    );
  }

  @Post()
  @HttpCode(201)
  @ApiCreatedResponse({ description: "Owner-initiated business activation request." })
  async create(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(createSchema)) body: z.infer<typeof createSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      createBusinessActivationRequest(client, {
        arrangement: body.arrangement,
        hostTenantId: "",
      }),
    );
  }

  @Post(":id/confirm-owner")
  @HttpCode(200)
  @ApiOkResponse({ description: "Owner confirms activation intent (audited)." })
  async confirmOwner(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      confirmBusinessActivationOwner(client, id),
    );
  }

  @Post(":id/provision-independent")
  @HttpCode(200)
  @ApiOkResponse({ description: "Provision Model B independent tenant after owner confirmation." })
  async provisionIndependent(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(provisionSchema)) body: z.infer<typeof provisionSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      provisionIndependentTenantActivation(client, id, body.legalName),
    );
  }

  @Post(":id/link-onboarding")
  @HttpCode(200)
  @ApiOkResponse({ description: "Link Model A onboarding session to activation request." })
  async linkOnboarding(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(linkSchema)) body: z.infer<typeof linkSchema>,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      linkActivationOnboardingSession(client, id, body.onboardingSessionId),
    );
  }
}