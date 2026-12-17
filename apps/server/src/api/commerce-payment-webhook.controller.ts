import { Controller, Headers, HttpCode, Param, Post, Req } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { PaymentWebhookRequestRunner } from "../infrastructure/database/payment-webhook-request-runner";
import * as payments from "../modules/commerce/application/payments";

@ApiTags("commerce-webhooks")
@Controller("api/v1/commerce/webhooks/payments")
export class CommercePaymentWebhookController {
  constructor(private readonly webhookRunner: PaymentWebhookRequestRunner) {}

  @Post(":provider")
  @HttpCode(200)
  async paymentWebhook(
    @Param("provider") provider: string,
    @Req() request: Request & { rawBody?: Buffer },
    @Headers() headers: Record<string, string | undefined>,
  ) {
    const rawBody =
      request.rawBody?.length != null && request.rawBody.length > 0
        ? request.rawBody.toString("utf8")
        : JSON.stringify(request.body ?? {});
    return this.webhookRunner.withWebhookRole(async (client) =>
      payments.ingestPaymentProviderWebhook(client, provider, headers, rawBody, request.body),
    );
  }
}