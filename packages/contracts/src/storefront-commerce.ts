export const commercePermissionCodes = [
  "commerce.catalogue.read",
  "commerce.catalogue.write",
  "commerce.catalogue.publish",
  "commerce.price.write",
  "commerce.availability.write",
  "commerce.media.write",
  "commerce.delivery.write",
  "commerce.storefront.write",
  "commerce.order.read",
  "commerce.order.manage",
  "commerce.notification.read",
  "commerce.notification.operate",
  "commerce.payment.read",
  "commerce.payment.configure",
  "commerce.payment.operate",
  "commerce.payment.connect",
  "commerce.payment.exception",
] as const;

export type CommercePermissionCode = (typeof commercePermissionCodes)[number];

export type CommerceOrderStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "ready"
  | "out_for_delivery"
  | "completed"
  | "cancelled"
  | "rejected";

export const commerceOrderTransitions: Record<CommerceOrderStatus, readonly CommerceOrderStatus[]> =
  {
    pending: ["confirmed", "cancelled", "rejected"],
    confirmed: ["preparing", "cancelled"],
    preparing: ["ready", "cancelled"],
    ready: ["out_for_delivery", "completed", "cancelled"],
    out_for_delivery: ["completed", "cancelled"],
    completed: [],
    cancelled: [],
    rejected: [],
  };

export function commerceOrderTransitionAllowed(
  from: CommerceOrderStatus,
  to: CommerceOrderStatus,
): boolean {
  return commerceOrderTransitions[from].includes(to);
}

export interface StorefrontSummary {
  id: string;
  tenantId: string;
  businessId: string;
  businessName: string;
  legalEntityName: string;
  branchId: string | null;
  name: string;
  slug: string;
  status: string;
  publicationState: string;
  defaultCurrency: string;
  timeZone: string;
  publicConfig: Record<string, unknown>;
  capabilities: StorefrontCapability[];
  domains: StorefrontDomain[];
  createdAt: string;
  updatedAt: string;
}

export interface StorefrontCapability {
  capability: string;
  enabled: boolean;
  config: Record<string, unknown>;
}

export interface StorefrontDomain {
  id: string;
  hostname: string;
  isPrimary: boolean;
  status: string;
}

export interface StorefrontCredentialSummary {
  id: string;
  name: string;
  keyPrefix: string;
  status: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface StorefrontCredentialIssued {
  credential: StorefrontCredentialSummary;
  secret: string;
  algorithm: "HMAC-SHA256";
  canonicalRequest: string;
  usage: string;
}

export interface CommerceCatalogueVariant {
  id: string;
  sku: string;
  name: string;
  optionValues: Record<string, unknown>;
  position: number;
  status: string;
  amountMinor: number | null;
  compareAtMinor: number | null;
  taxBehavior: string | null;
  availabilityStatus: string;
  quantity: number | null;
  leadTimeMinutes: number | null;
}

export interface CommerceCatalogueProduct {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  productType: string;
  status: string;
  attributes: Record<string, unknown>;
  categoryId: string | null;
  categorySlug: string | null;
  categoryName: string | null;
  currencyCode: string;
  priceListId: string;
  variants: CommerceCatalogueVariant[];
  media: CommercePublicMedia[];
}

export interface CommercePublicMedia {
  id: string;
  url: string | null;
  altText: string | null;
  contentType: string;
}

export interface CommerceServicePeriod {
  id: string;
  name: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  status: string;
  position: number;
}

export interface CommerceGeography {
  countries: Array<{ code: string; name: string }>;
  states: Array<{ id: string; countryCode: string; code: string; name: string }>;
  lgas: Array<{ id: string; stateId: string; code: string; name: string }>;
  localities: Array<{
    id: string;
    lgaId: string;
    parentId: string | null;
    level: string;
    name: string;
    aliases: string[];
  }>;
}

export interface CommerceMediaRecord {
  id: string;
  businessId: string;
  bucket: string;
  objectKey: string;
  publicPath: string;
  contentType: string;
  byteSize: number | null;
  altText: string | null;
  rightsNote: string | null;
  visibility: string;
  status: string;
  createdAt: string;
}

export interface CommercePublicCatalogue {
  storefront: {
    id: string;
    name: string;
    slug: string;
    currencyCode: string;
    timeZone: string;
    publicConfig: Record<string, unknown>;
  };
  mediaConfigured: boolean;
  revision: string | null;
  servicePeriods: CommerceServicePeriod[];
  products: CommerceCatalogueProduct[];
}

export interface CommerceQuoteLine {
  productId: string;
  variantId: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
  productName: string;
  variantName: string;
  optionValues: Record<string, unknown>;
}

export interface CommerceQuoteResult {
  id: string;
  storefrontId: string;
  status: string;
  currencyCode: string;
  subtotalMinor: number;
  deliveryFeeMinor: number;
  discountMinor: number;
  taxMinor: number;
  totalMinor: number;
  fulfilmentMethod: "delivery" | "collection";
  deliveryZoneId: string | null;
  deliverySlotId: string | null;
  collectionPointId: string | null;
  requestedFor: string | null;
  expiresAt: string;
  lines: CommerceQuoteLine[];
}

export interface CommerceOrderLineSnapshot extends CommerceQuoteLine {
  sku: string;
}

export interface CommerceOrderResult {
  id: string;
  reference: string;
  status: CommerceOrderStatus;
  paymentStatus: string;
  paymentMethod?: string;
  currencyCode: string;
  subtotalMinor: number;
  deliveryFeeMinor: number;
  discountMinor: number;
  taxMinor: number;
  totalMinor: number;
  fulfilmentMethod: "delivery" | "collection";
  requestedFor: string | null;
  placedAt: string;
  lines: CommerceOrderLineSnapshot[];
  guestAccessToken?: string;
  guestAccessTokenExpiresAt?: string;
  idempotentReplay?: boolean;
}

export interface CommerceGuestOrderLine {
  productName: string;
  variantName: string;
  optionValues: Record<string, unknown>;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
}

export interface CommerceGuestOrderEvent {
  eventType: string;
  occurredAt: string;
}

export interface CommerceGuestOrderResult {
  reference: string;
  status: CommerceOrderStatus;
  paymentStatus: string;
  paymentMethod?: string;
  contactName: string;
  currencyCode: string;
  subtotalMinor: number;
  deliveryFeeMinor: number;
  discountMinor: number;
  taxMinor: number;
  totalMinor: number;
  fulfilmentMethod: "delivery" | "collection";
  requestedFor: string | null;
  placedAt: string;
  cancelledAt: string | null;
  lines: CommerceGuestOrderLine[];
  events: CommerceGuestOrderEvent[];
  guestAccessToken?: string;
  guestAccessTokenExpiresAt?: string;
  idempotentReplay?: boolean;
}

export interface CommerceOperatorOrderEvent {
  eventType: string;
  actorType: "customer" | "operator" | "system" | "storefront";
  occurredAt: string;
  fromStatus?: string | null;
  toStatus?: string | null;
  reason?: string | null;
  assignedToName?: string | null;
}

export interface CommerceOperatorOrderResult extends CommerceOrderResult {
  storefrontId: string;
  businessId: string;
  branchId: string | null;
  storefrontName: string;
  storefrontSlug: string;
  branchName: string | null;
  customerId: string;
  contactName: string;
  contactEmail: string | null;
  contactPhone: string | null;
  deliveryAddress: Record<string, unknown> | null;
  deliveryZoneId: string | null;
  deliveryZoneName: string | null;
  deliverySlotId: string | null;
  collectionPointId: string | null;
  collectionPointName: string | null;
  timeZone: string;
  cancelledAt: string | null;
  assignedUserAccountId: string | null;
  assignedToName: string | null;
  allowedTransitions: CommerceOrderStatus[];
  events?: CommerceOperatorOrderEvent[];
}

export type CommerceDeliveryAvailabilityReason =
  "capability_disabled" | "no_delivery_zone" | "no_coverage" | "no_slots" | null;

export type CommerceCollectionAvailabilityReason =
  "capability_disabled" | "no_collection_point" | null;

export interface CommercePublicDeliveryCoverageArea {
  coverageLevel: "state" | "lga" | "locality";
  stateId: string | null;
  lgaId: string | null;
  localityId: string | null;
}

export interface CommercePublicCollectionPoint {
  id: string;
  name: string;
  addressLine: string;
  instructions: string | null;
}

export interface CommercePublicDeliveryZone {
  id: string;
  name: string;
  currencyCode: string;
  /** True when the storefront delivery capability and this zone's delivery flag are enabled. */
  deliveryEnabled: boolean;
  /** True only when delivery is enabled and this zone has coverage areas and an active slot. */
  deliveryAvailable: boolean;
  coverageConfigured: boolean;
  hasActiveSlots: boolean;
  /** True only when the storefront collection capability, zone flag and an active point exist. */
  collectionEnabled: boolean;
  deliveryFeeMinor: number;
  minimumOrderMinor: number;
  freeDeliveryThresholdMinor: number | null;
  leadTimeMinutes: number;
  capacityPerSlot: number | null;
  coverageAreas: CommercePublicDeliveryCoverageArea[];
  slots: Array<{
    id: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    cutoffMinutes: number;
    capacity: number | null;
  }>;
  collectionPoints: CommercePublicCollectionPoint[];
}

export interface CommercePublicDeliveryOptions {
  storefrontId: string;
  timeZone: string;
  capabilities: { delivery: boolean; collection: boolean };
  delivery: {
    serviceEnabled: boolean;
    available: boolean;
    coverageConfigured: boolean;
    hasActiveSlots: boolean;
    reason: CommerceDeliveryAvailabilityReason;
  };
  collection: {
    available: boolean;
    reason: CommerceCollectionAvailabilityReason;
    points: CommercePublicCollectionPoint[];
  };
  zones: CommercePublicDeliveryZone[];
}

export interface CommercePublicPolicy {
  id: string;
  policyType: string;
  version: string;
  effectiveAt: string;
  contentHash: string;
  documentUrl: string;
}

export type CommerceNotificationChannel = "email" | "sms";

export type CommerceNotificationStatus =
  | "queued"
  | "processing"
  | "sent"
  | "retry_scheduled"
  | "failed"
  | "dead_letter"
  | "suppressed"
  | "cancelled";

export const commercePaymentIntentStatuses = [
  "created",
  "requires_action",
  "processing",
  "succeeded",
  "failed",
  "abandoned",
  "refund_pending",
  "refunded_partial",
  "refunded_full",
] as const;

export type CommercePaymentIntentStatus = (typeof commercePaymentIntentStatuses)[number];

/** Stable provider keys; the database registry is authoritative for active/inactive status. */
export const commercePaymentProviderKeysRegistered = [
  "mock",
  "moniepoint",
  "paystack",
  "flutterwave",
] as const;

export type CommercePaymentProviderKey =
  | (typeof commercePaymentProviderKeysRegistered)[number]
  | (string & {});

/** @deprecated Use CommercePaymentProviderKey — registry supports N providers. */
export type CommercePaymentProvider = CommercePaymentProviderKey;

export const commerceNotificationEventCodes = [
  "order_placed",
  "status_confirmed",
  "status_preparing",
  "status_ready",
  "status_out_for_delivery",
  "status_completed",
  "status_cancelled",
  "status_rejected",
] as const;

export type CommerceNotificationEventCode = (typeof commerceNotificationEventCodes)[number];

export interface CommerceNotificationAttempt {
  id: string;
  attemptNo: number;
  outcome: string;
  providerMessageId: string | null;
  errorCode: string | null;
  retryAfterSeconds: number | null;
  nextAttemptAt: string | null;
  createdAt: string;
}

export interface CommerceNotificationSummary {
  id: string;
  storefrontId: string;
  orderReference: string;
  eventCode: CommerceNotificationEventCode;
  channel: CommerceNotificationChannel;
  status: CommerceNotificationStatus;
  recipientMasked: string;
  templateCode: string;
  templateVersion: string;
  attemptCount: number;
  maxAttempts: number;
  requeueCount: number;
  nextAttemptAt: string | null;
  providerOutcome: string | null;
  safeErrorCode: string | null;
  suppressedReason: string | null;
  sentAt: string | null;
  failedAt: string | null;
  deadLetterAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CommerceNotificationDetail extends CommerceNotificationSummary {
  customerId: string | null;
  attempts: CommerceNotificationAttempt[];
}

export interface CommerceNotificationSettings {
  id: string | null;
  storefrontId: string;
  enabled: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
  updatedAt: string | null;
  providerMode: "mock";
  workerConfigured: boolean;
  recipientHashConfigured: boolean;
}

export interface CommerceNotificationPreference {
  id: string;
  storefrontId: string;
  customerId: string;
  customerMasked: string;
  channel: CommerceNotificationChannel;
  category: "order_status";
  optedOut: boolean;
  source: "customer_link" | "operator";
  updatedAt: string;
}

export interface CommerceNotificationSuppression {
  id: string;
  channel: CommerceNotificationChannel;
  recipientMasked: string;
  reason: "hard_bounce" | "complaint" | "manual";
  status: "active" | "revoked";
  createdAt: string;
  revokedAt: string | null;
}

export interface CommerceNotificationTemplate {
  code: string;
  eventCode: CommerceNotificationEventCode;
  channel: CommerceNotificationChannel;
  version: string;
  name: string;
  description: string;
  sampleSubject: string;
  sampleBody: string;
  preview: string;
}

export interface CommerceNotificationOptOutResult {
  result: "opted_out" | "used" | "expired" | "invalid";
  channel: CommerceNotificationChannel | null;
}

export const commerceErrorCodes = [
  "validation_failed",
  "storefront_unauthorized",
  "storefront_auth_not_configured",
  "rate_limited",
  "permission_denied",
  "storefront_not_published",
  "capability_not_enabled",
  "item_unavailable",
  "minimum_order_not_met",
  "delivery_unavailable",
  "collection_unavailable",
  "slot_unavailable",
  "slot_full",
  "quote_expired",
  "quote_changed",
  "privacy_policy_not_configured",
  "privacy_consent_required",
  "consent_policy_invalid",
  "idempotency_conflict",
  "order_not_found",
  "order_status_not_allowed",
  "credential_not_found",
  "credential_revoked",
  "media_bucket_not_allowed",
  "variant_price_missing",
  "notification_intent_failed",
  "notification_conflict",
  "notification_not_found",
  "notification_not_retryable",
  "notification_not_cancellable",
  "notification_setting_invalid",
  "notification_suppression_protected",
  "notification_suppression_not_found",
  "notification_suppression_not_active",
  "notification_hash_not_configured",
  "notification_opt_out_invalid",
] as const;

export type CommerceErrorCode = (typeof commerceErrorCodes)[number];

export interface CommerceErrorBody {
  code: CommerceErrorCode | string;
  message: string;
  status: number;
}
