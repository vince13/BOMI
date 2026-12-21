import { Body, Controller, Get, Headers, HttpCode, Param, Post, Req } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import {
  recruitmentCvUploadSchema,
  recruitmentPublicApplicationSchema,
  type RecruitmentCvUploadInput,
  type RecruitmentPublicApplicationInput,
} from "@bomi/validation";
import {
  StorefrontRequestRunner,
  type StorefrontRequestLike,
} from "../infrastructure/storefront/storefront-request-runner";
import { ZodValidationPipe } from "./zod-validation.pipe";
import * as recruitment from "../modules/recruitment/application/recruitment";

/** Signed storefront ingress. Browser clients never receive BOMI operator credentials. */
@ApiTags("recruitment-public")
@Controller("api/v1/storefront/recruitment")
export class RecruitmentPublicController {
  constructor(private readonly runner: StorefrontRequestRunner) {}

  @Get("status")
  async status(@Req() request: StorefrontRequestLike) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      recruitment.publicRecruitmentStatus(client),
    );
  }

  @Get("openings")
  async openings(@Req() request: StorefrontRequestLike) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      recruitment.listPublishedOpenings(client),
    );
  }

  @Get("openings/:slug")
  async opening(@Req() request: StorefrontRequestLike, @Param("slug") slug: string) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      recruitment.getPublishedOpening(client, slug),
    );
  }

  @Post("applications")
  @HttpCode(201)
  async submit(
    @Req() request: StorefrontRequestLike,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(recruitmentPublicApplicationSchema))
    body: RecruitmentPublicApplicationInput,
  ) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      recruitment.submitPublicApplication(client, body, idempotencyKey ?? ""),
    );
  }

  @Post("applications/:reference/documents")
  @HttpCode(201)
  async uploadCv(
    @Req() request: StorefrontRequestLike,
    @Param("reference") reference: string,
    @Body(new ZodValidationPipe(recruitmentCvUploadSchema))
    body: RecruitmentCvUploadInput,
  ) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      recruitment.storePublicCv(client, reference, body),
    );
  }
}
