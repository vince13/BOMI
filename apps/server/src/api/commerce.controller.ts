import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import {
  commerceAvailabilitySchema,
  commerceCategoryCreateSchema,
  commerceCategoryUpdateSchema,
  commerceCollectionPointSchema,
  commerceDeliverySlotSchema,
  commerceDeliveryZoneCreateSchema,
  commerceGeographyQuerySchema,
  commerceMediaCreateSchema,
  commerceMediaListQuerySchema,
  commerceMediaUploadIntentSchema,
  commerceNotificationListQuerySchema,
  commerceNotificationPreferenceQuerySchema,
  commerceNotificationPreferenceUpdateSchema,
  commerceNotificationSettingsQuerySchema,
  commerceNotificationSettingsUpdateSchema,
  commerceNotificationSuppressionCreateSchema,
  commerceNotificationSuppressionQuerySchema,
  commerceNotificationSuppressionRevokeSchema,
  commercePaymentCheckoutPreviewQuerySchema,
  commercePaymentIntentQuerySchema,
  commercePaymentProvidersForOrderQuerySchema,
  commercePaymentSettingsQuerySchema,
  commercePaymentSettingsUpdateSchema,
  commercePaymentConnectionCreateSchema,
  commercePaymentConnectionMockActivateSchema,
  commercePaymentConnectionRevokeSchema,
  commercePaymentReconcileSchema,
  commercePaymentExceptionSchema,
  commerceOperatorOrderQuerySchema,
  commerceOperatorEnquiryQuerySchema,
  type CommerceOperatorEnquiryQuery,
  commerceOrderAssignSchema,
  commerceOrderOperatorsQuerySchema,
  commerceOrderStatusUpdateSchema,
  commercePolicyVersionCreateSchema,
  commercePriceListCreateSchema,
  commercePriceSetSchema,
  commerceProductCreateSchema,
  commerceProductMediaSchema,
  commerceProductImportSchema,
  commerceProductUpdateSchema,
  commercePublishSchema,
  commerceSecurityPostureQuerySchema,
  commerceServicePeriodCreateSchema,
  commerceServicePeriodQuerySchema,
  commerceServicePeriodUpdateSchema,
  commerceWithdrawSchema,
  commerceZoneAreaSchema,
  storefrontCapabilitySchema,
  storefrontCreateSchema,
  storefrontCredentialCreateSchema,
  storefrontDomainSchema,
  storefrontUpdateSchema,
  type CommerceAvailabilityInput,
  type CommerceCategoryCreateInput,
  type CommerceCategoryUpdateInput,
  type CommerceCollectionPointInput,
  type CommerceDeliverySlotInput,
  type CommerceDeliveryZoneCreateInput,
  type CommerceGeographyQuery,
  type CommerceMediaCreateInput,
  type CommerceMediaListQuery,
  type CommerceMediaUploadIntentInput,
  type CommerceNotificationListQuery,
  type CommerceNotificationPreferenceQuery,
  type CommerceNotificationPreferenceUpdateInput,
  type CommerceNotificationSettingsQuery,
  type CommerceNotificationSettingsUpdateInput,
  type CommerceNotificationSuppressionCreateInput,
  type CommerceNotificationSuppressionQuery,
  type CommerceNotificationSuppressionRevokeInput,
  type CommercePaymentCheckoutPreviewQueryInput,
  type CommercePaymentIntentQueryInput,
  type CommercePaymentProvidersForOrderQueryInput,
  type CommercePaymentSettingsQueryInput,
  type CommercePaymentSettingsUpdateInput,
  type CommercePaymentConnectionCreateInput,
  type CommercePaymentConnectionMockActivateInput,
  type CommercePaymentConnectionRevokeInput,
  type CommercePaymentReconcileInput,
  type CommercePaymentExceptionInput,
  type CommerceOperatorOrderQuery,
  type CommerceOrderAssignInput,
  type CommerceOrderOperatorsQuery,
  type CommerceOrderStatusUpdateInput,
  type CommercePolicyVersionCreateInput,
  type CommercePriceListCreateInput,
  type CommercePriceSetInput,
  type CommerceProductCreateInput,
  type CommerceProductMediaInput,
  type CommerceProductImportInput,
  type CommerceProductUpdateInput,
  type CommercePublishInput,
  type CommerceSecurityPostureQuery,
  type CommerceServicePeriodCreateInput,
  type CommerceServicePeriodQuery,
  type CommerceServicePeriodUpdateInput,
  type CommerceWithdrawInput,
  type CommerceZoneAreaInput,
  type StorefrontCapabilityInput,
  type StorefrontCreateInput,
  type StorefrontCredentialCreateInput,
  type StorefrontDomainInput,
  type StorefrontUpdateInput,
} from "@bomi/validation";
import { AuthGuard } from "../infrastructure/authentication/auth.guard";
import {
  AuthorisedRequestRunner,
  type RequestLike,
} from "../infrastructure/database/authorised-request-runner";
import { ZodValidationPipe } from "./zod-validation.pipe";
import * as storefronts from "../modules/commerce/application/storefronts";
import * as catalogue from "../modules/commerce/application/catalogue";
import * as delivery from "../modules/commerce/application/delivery";
import * as customers from "../modules/commerce/application/customers";
import * as orders from "../modules/commerce/application/orders";
import * as enquiries from "../modules/commerce/application/enquiries";
import * as security from "../modules/commerce/application/security";
import * as catalogueOperations from "../modules/commerce/application/catalogue-operations";
import * as mediaUpload from "../modules/commerce/application/media-upload";
import * as mediaLifecycle from "../modules/commerce/application/media-lifecycle";
import * as notifications from "../modules/commerce/application/notifications";
import * as payments from "../modules/commerce/application/payments";
import * as paymentConnections from "../modules/commerce/application/payment-connections";
import * as paymentOperations from "../modules/commerce/application/payment-operations";

@ApiTags("commerce")
@ApiBearerAuth()
@Controller("api/v1/commerce")
@UseGuards(AuthGuard)
export class CommerceController {
  constructor(private readonly runner: AuthorisedRequestRunner) {}

  @Get("storefronts")
  async listStorefronts(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) =>
      storefronts.listStorefronts(client),
    );
  }

  @Post("storefronts")
  @HttpCode(201)
  async createStorefront(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(storefrontCreateSchema)) body: StorefrontCreateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      storefronts.createStorefront(client, body),
    );
  }

  @Get("storefronts/:id")
  async getStorefront(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      storefronts.getStorefront(client, id),
    );
  }

  @Patch("storefronts/:id")
  async updateStorefront(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(storefrontUpdateSchema)) body: StorefrontUpdateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      storefronts.updateStorefront(client, id, body),
    );
  }

  @Post("storefronts/:id/domains")
  @HttpCode(201)
  async addDomain(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(storefrontDomainSchema)) body: StorefrontDomainInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      storefronts.addStorefrontDomain(client, id, body),
    );
  }

  @Post("storefronts/:id/capabilities")
  @HttpCode(200)
  async setCapability(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(storefrontCapabilitySchema)) body: StorefrontCapabilityInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      storefronts.setStorefrontCapability(client, id, body),
    );
  }

  @Get("storefronts/:id/credentials")
  async listCredentials(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      storefronts.listStorefrontCredentials(client, id),
    );
  }

  @Post("storefronts/:id/credentials")
  @HttpCode(201)
  async issueCredential(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(storefrontCredentialCreateSchema))
    body: StorefrontCredentialCreateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      storefronts.issueStorefrontCredential(client, id, body),
    );
  }

  @Post("storefronts/:id/credentials/:credentialId/revoke")
  @HttpCode(200)
  async revokeCredential(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Param("credentialId") credentialId: string,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      storefronts.revokeStorefrontCredential(client, id, credentialId),
    );
  }

  @Post("storefronts/:id/credentials/rotate")
  @HttpCode(201)
  async rotateCredential(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(storefrontCredentialCreateSchema))
    body: StorefrontCredentialCreateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      storefronts.rotateStorefrontCredential(client, id, body),
    );
  }

  @Get("categories")
  async listCategories(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => catalogue.listCategories(client));
  }

  @Post("categories")
  @HttpCode(201)
  async createCategory(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(commerceCategoryCreateSchema)) body: CommerceCategoryCreateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      catalogue.createCategory(client, body),
    );
  }

  @Patch("categories/:id")
  async updateCategory(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(commerceCategoryUpdateSchema)) body: CommerceCategoryUpdateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      catalogue.updateCategory(client, id, body),
    );
  }

  @Get("storefronts/:id/catalogue")
  async listStorefrontCatalogue(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      catalogueOperations.listStorefrontCatalogue(client, id),
    );
  }

  @Get("products")
  async listProducts(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => catalogue.listProducts(client));
  }

  @Post("products")
  @HttpCode(201)
  async createProduct(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(commerceProductCreateSchema)) body: CommerceProductCreateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      catalogue.createProduct(client, body),
    );
  }

  @Get("products/:id")
  async getProduct(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) => catalogue.getProduct(client, id));
  }

  @Patch("products/:id")
  async updateProduct(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(commerceProductUpdateSchema)) body: CommerceProductUpdateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      catalogue.updateProduct(client, id, body),
    );
  }

  @Post("products/:id/publish")
  @HttpCode(200)
  async publishProduct(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(commercePublishSchema)) body: CommercePublishInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      catalogue.publishProduct(client, id, body),
    );
  }

  @Post("products/:id/withdraw")
  @HttpCode(200)
  async withdrawProduct(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(commerceWithdrawSchema)) body: CommerceWithdrawInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      catalogue.withdrawProduct(client, id, body),
    );
  }

  @Get("price-lists")
  async listPriceLists(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) => catalogue.listPriceLists(client));
  }

  @Post("price-lists")
  @HttpCode(201)
  async createPriceList(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(commercePriceListCreateSchema)) body: CommercePriceListCreateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      catalogue.createPriceList(client, body),
    );
  }

  @Post("price-lists/:id/prices")
  @HttpCode(200)
  async setPrice(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(commercePriceSetSchema)) body: CommercePriceSetInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      catalogue.setPrice(client, id, body),
    );
  }

  @Post("availability")
  @HttpCode(200)
  async setAvailability(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(commerceAvailabilitySchema)) body: CommerceAvailabilityInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      catalogue.setAvailability(client, body),
    );
  }

  @Post("media")
  @HttpCode(201)
  async createMedia(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(commerceMediaCreateSchema)) body: CommerceMediaCreateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      catalogue.createMedia(client, body),
    );
  }

  @Post("media/:id/approve")
  @HttpCode(200)
  async approveMedia(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      catalogue.approveMedia(client, id),
    );
  }

  @Post("media/:id/reject")
  @HttpCode(200)
  async rejectMedia(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      mediaLifecycle.rejectMedia(client, id),
    );
  }

  @Post("media/:id/withdraw")
  @HttpCode(200)
  async withdrawMedia(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      mediaLifecycle.withdrawMedia(client, id),
    );
  }

  @Post("media/:id/preview")
  @HttpCode(200)
  async previewMedia(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      mediaLifecycle.previewMedia(client, id),
    );
  }

  @Post("media/cleanup-quarantine")
  @HttpCode(200)
  async cleanupMediaQuarantine(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) =>
      mediaLifecycle.cleanupAbandonedMedia(client),
    );
  }

  @Post("products/:id/media")
  @HttpCode(201)
  async linkMedia(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(commerceProductMediaSchema)) body: CommerceProductMediaInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      catalogue.linkProductMedia(client, id, body),
    );
  }

  @Get("delivery-zones")
  async listDeliveryZones(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) =>
      delivery.listDeliveryZones(client),
    );
  }

  @Post("delivery-zones")
  @HttpCode(201)
  async createDeliveryZone(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(commerceDeliveryZoneCreateSchema))
    body: CommerceDeliveryZoneCreateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      delivery.createDeliveryZone(client, body),
    );
  }

  @Post("delivery-zones/:id/areas")
  @HttpCode(201)
  async addZoneArea(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(commerceZoneAreaSchema)) body: CommerceZoneAreaInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      delivery.addDeliveryZoneArea(client, id, body),
    );
  }

  @Post("delivery-zones/:id/slots")
  @HttpCode(201)
  async createSlot(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(commerceDeliverySlotSchema)) body: CommerceDeliverySlotInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      delivery.createDeliverySlot(client, id, body),
    );
  }

  @Get("collection-points")
  async listCollectionPoints(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) =>
      delivery.listCollectionPoints(client),
    );
  }

  @Post("collection-points")
  @HttpCode(201)
  async createCollectionPoint(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(commerceCollectionPointSchema))
    body: CommerceCollectionPointInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      delivery.createCollectionPoint(client, body),
    );
  }

  @Get("policy-versions")
  async listPolicyVersions(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) =>
      customers.listPolicyVersions(client),
    );
  }

  @Post("policy-versions")
  @HttpCode(201)
  async createPolicyVersion(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(commercePolicyVersionCreateSchema))
    body: CommercePolicyVersionCreateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      customers.createPolicyVersion(client, body),
    );
  }

  @Get("orders")
  async listOrders(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(commerceOperatorOrderQuerySchema))
    query: CommerceOperatorOrderQuery,
  ) {
    return this.runner.withSession(request, async ({ client }) => orders.listOrders(client, query));
  }

  @Get("enquiries")
  async listEnquiries(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(commerceOperatorEnquiryQuerySchema))
    query: CommerceOperatorEnquiryQuery,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      enquiries.listStorefrontEnquiries(client, query),
    );
  }

  @Get("order-operators")
  async listOrderOperators(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(commerceOrderOperatorsQuerySchema))
    query: CommerceOrderOperatorsQuery,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      orders.listOrderOperators(client, query),
    );
  }

  @Get("orders/:id")
  async getOrder(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) => orders.getOrder(client, id));
  }

  @Post("orders/:id/status")
  @HttpCode(200)
  async updateOrderStatus(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(commerceOrderStatusUpdateSchema))
    body: CommerceOrderStatusUpdateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      orders.updateOrderStatus(client, id, body),
    );
  }

  @Post("orders/:id/assign")
  @HttpCode(200)
  async assignOrder(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(commerceOrderAssignSchema))
    body: CommerceOrderAssignInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      orders.assignOrder(client, id, body),
    );
  }

  @Get("service-periods")
  async servicePeriods(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(commerceServicePeriodQuerySchema))
    query: CommerceServicePeriodQuery,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      catalogueOperations.listServicePeriods(client, query.storefrontId),
    );
  }

  @Post("service-periods")
  @HttpCode(201)
  async createServicePeriod(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(commerceServicePeriodCreateSchema))
    body: CommerceServicePeriodCreateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      catalogueOperations.createServicePeriod(client, body),
    );
  }

  @Patch("service-periods/:id")
  async updateServicePeriod(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(commerceServicePeriodUpdateSchema))
    body: CommerceServicePeriodUpdateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      catalogueOperations.updateServicePeriod(client, id, body),
    );
  }

  @Get("geography")
  async geography(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(commerceGeographyQuerySchema)) query: CommerceGeographyQuery,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      catalogueOperations.listGeography(client, query),
    );
  }

  @Post("products/import")
  @HttpCode(200)
  async importProducts(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(commerceProductImportSchema)) body: CommerceProductImportInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      catalogueOperations.importProducts(client, body),
    );
  }

  @Get("media")
  async listMedia(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(commerceMediaListQuerySchema)) query: CommerceMediaListQuery,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      catalogueOperations.listMedia(client, query.businessId),
    );
  }

  @Post("media/upload-intent")
  @HttpCode(200)
  async mediaUploadIntent(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(commerceMediaUploadIntentSchema))
    body: CommerceMediaUploadIntentInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      mediaUpload.createCommerceMediaUploadIntent(client, body),
    );
  }

  @Post("storefronts/:id/credentials/rotate-encryption")
  @HttpCode(200)
  async rotateCredentialEncryption(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      security.rotateCredentialEncryption(client, id),
    );
  }

  @Get("notifications")
  async listNotifications(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(commerceNotificationListQuerySchema))
    query: CommerceNotificationListQuery,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      notifications.listNotifications(client, query),
    );
  }

  @Get("notifications/templates")
  async notificationTemplates(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) =>
      notifications.listNotificationTemplates(client),
    );
  }

  @Get("notifications/settings")
  async notificationSettings(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(commerceNotificationSettingsQuerySchema))
    query: CommerceNotificationSettingsQuery,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      notifications.getNotificationSettings(client, query.storefrontId),
    );
  }

  @Put("notifications/settings")
  async updateNotificationSettings(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(commerceNotificationSettingsUpdateSchema))
    body: CommerceNotificationSettingsUpdateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      notifications.updateNotificationSettings(client, body),
    );
  }

  @Get("notifications/preferences")
  async notificationPreferences(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(commerceNotificationPreferenceQuerySchema))
    query: CommerceNotificationPreferenceQuery,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      notifications.listNotificationPreferences(client, query),
    );
  }

  @Put("notifications/preferences")
  async updateNotificationPreference(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(commerceNotificationPreferenceUpdateSchema))
    body: CommerceNotificationPreferenceUpdateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      notifications.setNotificationPreference(client, body),
    );
  }

  @Get("notifications/suppressions")
  async notificationSuppressions(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(commerceNotificationSuppressionQuerySchema))
    query: CommerceNotificationSuppressionQuery,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      notifications.listNotificationSuppressions(client, query),
    );
  }

  @Post("notifications/suppressions")
  @HttpCode(201)
  async createNotificationSuppression(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(commerceNotificationSuppressionCreateSchema))
    body: CommerceNotificationSuppressionCreateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      notifications.createNotificationSuppression(client, body),
    );
  }

  @Post("notifications/suppressions/:id/revoke")
  @HttpCode(200)
  async revokeNotificationSuppression(
    @Req() request: RequestLike,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(commerceNotificationSuppressionRevokeSchema))
    body: CommerceNotificationSuppressionRevokeInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      notifications.revokeNotificationSuppression(client, body.storefrontId, id),
    );
  }

  @Get("notifications/:id")
  async notificationDetail(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      notifications.getNotification(client, id),
    );
  }

  @Post("notifications/:id/retry")
  @HttpCode(200)
  async retryNotification(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      notifications.retryNotification(client, id),
    );
  }

  @Post("notifications/:id/cancel")
  @HttpCode(200)
  async cancelNotification(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      notifications.cancelNotification(client, id),
    );
  }

  @Get("payments/providers/registry")
  async paymentProviderRegistry(@Req() request: RequestLike) {
    return this.runner.withSession(request, async ({ client }) =>
      payments.listPaymentProviderRegistry(client),
    );
  }

  @Get("payments/settings")
  async paymentSettings(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(commercePaymentSettingsQuerySchema))
    query: CommercePaymentSettingsQueryInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      payments.getStorefrontPaymentSettings(client, query),
    );
  }

  @Put("payments/settings")
  async updatePaymentSettings(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(commercePaymentSettingsUpdateSchema))
    body: CommercePaymentSettingsUpdateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      payments.updateStorefrontPaymentSettings(client, body),
    );
  }

  @Get("payments/checkout-preview")
  async paymentCheckoutPreview(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(commercePaymentCheckoutPreviewQuerySchema))
    query: CommercePaymentCheckoutPreviewQueryInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      payments.previewStorefrontCheckout(client, query),
    );
  }

  @Get("payments/order-providers")
  async paymentOrderProviders(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(commercePaymentProvidersForOrderQuerySchema))
    query: CommercePaymentProvidersForOrderQueryInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      payments.listOrderEligiblePaymentProviders(client, query),
    );
  }

  @Get("payments/intents")
  async paymentIntents(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(commercePaymentIntentQuerySchema))
    query: CommercePaymentIntentQueryInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      payments.listPaymentIntents(client, query),
    );
  }

  @Get("payments/intents/:id")
  async paymentIntentDetail(@Req() request: RequestLike, @Param("id") id: string) {
    return this.runner.withSession(request, async ({ client }) =>
      payments.getPaymentIntent(client, id),
    );
  }

  @Get("businesses/:businessId/payment-connections")
  async listPaymentConnections(
    @Req() request: RequestLike,
    @Param("businessId") businessId: string,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      paymentConnections.listBusinessPaymentConnections(client, businessId),
    );
  }

  @Post("businesses/:businessId/payment-connections")
  async createPaymentConnection(
    @Req() request: RequestLike,
    @Param("businessId") businessId: string,
    @Body(new ZodValidationPipe(commercePaymentConnectionCreateSchema))
    body: CommercePaymentConnectionCreateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      paymentConnections.createBusinessPaymentConnection(client, businessId, body),
    );
  }

  @Post("businesses/:businessId/payment-connections/mock-activate")
  async activateMockPaymentConnection(
    @Req() request: RequestLike,
    @Param("businessId") businessId: string,
    @Body(new ZodValidationPipe(commercePaymentConnectionMockActivateSchema))
    body: CommercePaymentConnectionMockActivateInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      paymentConnections.activateMockPaymentConnection(client, businessId, body),
    );
  }

  @Post("businesses/:businessId/payment-connections/revoke")
  @HttpCode(200)
  async revokePaymentConnection(
    @Req() request: RequestLike,
    @Param("businessId") businessId: string,
    @Body(new ZodValidationPipe(commercePaymentConnectionRevokeSchema))
    body: CommercePaymentConnectionRevokeInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      paymentConnections.revokeBusinessPaymentConnection(client, businessId, body),
    );
  }

  @Get("payments/late-success-reviews")
  async lateSuccessReviews(
    @Req() request: RequestLike,
    @Query("businessId") businessId: string,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      paymentOperations.listOpenLateSuccessReviews(client, businessId),
    );
  }

  @Post("payments/reconcile")
  @HttpCode(200)
  async reconcilePayment(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(commercePaymentReconcileSchema)) body: CommercePaymentReconcileInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      paymentOperations.reconcileOrderPayment(client, body),
    );
  }

  @Post("payments/exception")
  @HttpCode(200)
  async paymentException(
    @Req() request: RequestLike,
    @Body(new ZodValidationPipe(commercePaymentExceptionSchema)) body: CommercePaymentExceptionInput,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      paymentOperations.applyPaymentException(client, body),
    );
  }

  @Get("security/posture")
  async securityPosture(
    @Req() request: RequestLike,
    @Query(new ZodValidationPipe(commerceSecurityPostureQuerySchema))
    query: CommerceSecurityPostureQuery,
  ) {
    return this.runner.withSession(request, async ({ client }) =>
      security.authenticationPosture(client, query.windowMinutes),
    );
  }
}
