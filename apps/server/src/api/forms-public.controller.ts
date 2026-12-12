import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { formPublicSubmitSchema, type FormPublicSubmitInput } from "@bomi/validation";
import { PublicRequestRunner } from "../infrastructure/database/public-request-runner";
import { ZodValidationPipe } from "./zod-validation.pipe";
import * as forms from "../modules/forms/application/forms";

/** Unauthenticated public form links. The token is the authority; no cookie is required. */
@ApiTags("forms-public")
@Controller("api/v1/forms/public")
export class FormsPublicController {
  constructor(private readonly runner: PublicRequestRunner) {}

  @Get(":token")
  async get(@Param("token") token: string) {
    return this.runner.withPublicSession((client) => forms.publicGetForm(client, token));
  }

  @Post(":token")
  @HttpCode(201)
  async submit(
    @Param("token") token: string,
    @Body(new ZodValidationPipe(formPublicSubmitSchema)) body: FormPublicSubmitInput,
  ) {
    return this.runner.withPublicSession((client) => forms.publicSubmitForm(client, token, body));
  }
}
