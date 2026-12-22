import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query, Req } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import {
  commercePublicCatalogueQuerySchema,
  commercePublicDeliveryQuerySchema,
  commercePublicOrderCreateSchema,
  commercePublicQuoteCreateSchema,
  commercePublicEnquirySchema,
  type CommercePublicEnquiryInput,
  commercePaymentIntentCreateSchema,
  commercePublicPaymentCheckoutOptionsQuerySchema,
  type CommercePublicPaymentCheckoutOptionsQuery,
  commerceNotificationOptOutSchema,
  type CommercePublicCatalogueQuery,
  type CommercePublicDeliveryQuery,
  type CommercePublicOrderCreateInput,
  type CommercePublicQuoteCreateInput,
  type CommercePaymentIntentCreateInput,
  type CommerceNotificationOptOutInput,
} from "@bomi/validation";
import {
  StorefrontRequestRunner,
  type StorefrontRequestLike,
} from "../infrastructure/storefront/storefront-request-runner";
import { ZodValidationPipe } from "./zod-validation.pipe";
import * as catalogue from "../modules/commerce/application/catalogue";
import * as delivery from "../modules/commerce/application/delivery";
import * as customers from "../modules/commerce/application/customers";
import * as quotes from "../modules/commerce/application/quotes";
import * as orders from "../modules/commerce/application/orders";
import * as notifications from "../modules/commerce/application/notifications";
import * as payments from "../modules/commerce/application/payments";
import * as catalogueOperations from "../modules/commerce/application/catalogue-operations";
import * as siteContent from "../modules/commerce/application/site-content";
import * as enquiries from "../modules/commerce/application/enquiries";

/** Storefront Commerce public API. Authentication is the storefront service credential, not a user JWT. */
@ApiTags("storefront-public")
@Controller("api/v1/storefront")
export class StorefrontPublicController {
  constructor(private readonly runner: StorefrontRequestRunner) {}

  @Get("catalogue")
  async catalogue(
    @Req() request: StorefrontRequestLike,
    @Query(new ZodValidationPipe(commercePublicCatalogueQuerySchema))
    query: CommercePublicCatalogueQuery,
  ) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      catalogue.publicCatalogue(client, query),
    );
  }

  @Get("catalogue/:slug")
  async product(@Req() request: StorefrontRequestLike, @Param("slug") slug: string) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      catalogue.publicProduct(client, slug),
    );
  }

  @Get("delivery/options")
  async deliveryOptions(
    @Req() request: StorefrontRequestLike,
    @Query(new ZodValidationPipe(commercePublicDeliveryQuerySchema))
    query: CommercePublicDeliveryQuery,
  ) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      delivery.publicDeliveryOptions(client, query),
    );
  }

  @Get("geography")
  async geography(@Req() request: StorefrontRequestLike) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      catalogueOperations.listGeography(client, {}),
    );
  }

  @Get("policies")
  async policies(@Req() request: StorefrontRequestLike) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      customers.publicPolicies(client),
    );
  }

  @Get("site-content")
  async siteContent(@Req() request: StorefrontRequestLike) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      siteContent.publicSiteContent(client),
    );
  }

  @Post("quotes")
  @HttpCode(201)
  async quote(
    @Req() request: StorefrontRequestLike,
    @Body(new ZodValidationPipe(commercePublicQuoteCreateSchema))
    body: CommercePublicQuoteCreateInput,
  ) {
    return this.runner.withStorefrontSession(request, async ({ client, ip, userAgent }) =>
      quotes.createQuote(client, body, { ip, userAgent }),
    );
  }

  @Post("orders")
  @HttpCode(201)
  async order(
    @Req() request: StorefrontRequestLike,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(commercePublicOrderCreateSchema))
    body: CommercePublicOrderCreateInput,
  ) {
    return this.runner.withStorefrontSession(request, async ({ client, ip, userAgent }) =>
      orders.createOrder(client, body, {
        ip,
        userAgent,
        idempotencyKey: idempotencyKey ?? "",
      }),
    );
  }

  @Get("orders/:reference")
  async guestOrder(
    @Req() request: StorefrontRequestLike,
    @Param("reference") reference: string,
    @Headers("x-guest-token") token: string | undefined,
  ) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      orders.getGuestOrder(client, reference, token),
    );
  }

  @Get("payments/checkout-options")
  async paymentCheckoutOptions(
    @Req() request: StorefrontRequestLike,
    @Query(new ZodValidationPipe(commercePublicPaymentCheckoutOptionsQuerySchema))
    query: CommercePublicPaymentCheckoutOptionsQuery,
  ) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      payments.publicStorefrontCheckoutOptions(client, query),
    );
  }

  @Post("payments/intents")
  @HttpCode(201)
  async createPaymentIntent(
    @Req() request: StorefrontRequestLike,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(commercePaymentIntentCreateSchema))
    body: CommercePaymentIntentCreateInput,
  ) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      payments.createPaymentIntent(client, body, idempotencyKey, { storefrontSession: true }),
    );
  }

  @Get("payments/intents/:reference")
  async paymentIntentStatus(
    @Req() request: StorefrontRequestLike,
    @Param("reference") reference: string,
  ) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      payments.getPaymentIntentForStorefront(client, reference),
    );
  }

  @Post("enquiries")
  @HttpCode(201)
  async enquiry(
    @Req() request: StorefrontRequestLike,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
    @Body(new ZodValidationPipe(commercePublicEnquirySchema))
    body: CommercePublicEnquiryInput,
  ) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      enquiries.submitPublicEnquiry(client, body, idempotencyKey ?? ""),
    );
  }

  @Post("notifications/opt-out")
  @HttpCode(200)
  async notificationOptOut(
    @Req() request: StorefrontRequestLike,
    @Body(new ZodValidationPipe(commerceNotificationOptOutSchema))
    body: CommerceNotificationOptOutInput,
  ) {
    return this.runner.withStorefrontSession(request, async ({ client }) =>
      notifications.publicNotificationOptOut(client, body.token),
    );
  }
}
