import { z } from "zod";

const uuid = z.string().uuid();
const slug = z
  .string()
  .trim()
  .min(2)
  .max(63)
  .regex(/^[a-z0-9][a-z0-9-]*$/, "lowercase letters, digits and dashes only");
const code = z
  .string()
  .trim()
  .min(2)
  .max(64)
  .regex(/^[a-z0-9][a-z0-9-]*$/, "lowercase letters, digits and dashes only");
const currency = z
  .string()
  .trim()
  .regex(/^[A-Z]{3}$/, "ISO 4217 uppercase code");
const minor = z.number().int().min(0).max(2_000_000_000);
const position = z.number().int().min(0).max(100_000);
const record = z.record(z.unknown());

/** Digits with optional spaces and common phone punctuation, including Nigerian grouping. */
export const STOREFRONT_CONTACT_PHONE_PATTERN = /^[+()\-\s0-9]{5,32}$/;

export function normalizeStorefrontContactPhone(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function isStorefrontContactPhone(value: string): boolean {
  const normalized = normalizeStorefrontContactPhone(value);
  return normalized === "" || STOREFRONT_CONTACT_PHONE_PATTERN.test(normalized);
}

const publicConfig = record
  .transform((config) => {
    if (typeof config.contactPhone !== "string") return config;
    return { ...config, contactPhone: normalizeStorefrontContactPhone(config.contactPhone) };
  })
  .superRefine((config, context) => {
    const phone = config.contactPhone;
    if (phone === undefined || phone === null || phone === "") return;
    if (typeof phone !== "string" || !STOREFRONT_CONTACT_PHONE_PATTERN.test(phone)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["contactPhone"],
        message: "Enter a phone number using digits, spaces, +, parentheses or hyphens.",
      });
    }
  });

export const commerceStorefrontCapabilities = [
  "catalogue",
  "delivery",
  "collection",
  "guest_checkout",
  "registered_accounts",
  "online_payment",
  "order_tracking",
  "consent",
] as const;

export const commercePolicyTypes = ["privacy", "terms", "marketing", "cookies", "returns"] as const;
export const commerceConsentTypes = ["privacy", "terms", "marketing", "cookies"] as const;
export const commerceProductTypes = ["goods", "service", "menu_item"] as const;
export const commerceAvailabilityStatuses = [
  "in_stock",
  "out_of_stock",
  "preorder",
  "made_to_order",
] as const;
export const commerceFulfilmentMethods = ["delivery", "collection"] as const;
export const commerceOrderStatuses = [
  "pending",
  "confirmed",
  "preparing",
  "ready",
  "out_for_delivery",
  "completed",
  "cancelled",
  "rejected",
] as const;
export const commercePaymentStatuses = [
  "not_required",
  "pending",
  "paid",
  "refunded",
  "failed",
] as const;

export const commerceOrderPaymentMethods = [
  "online_prepaid",
  "pos_prepaid",
  "cash_on_delivery",
  "cash_on_collection",
  "manual_offline",
  "not_required",
] as const;
export const commerceDeliveryCoverageLevels = ["state", "lga", "locality"] as const;
export const commerceMediaContentTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
] as const;

export type CommerceOrderStatus = (typeof commerceOrderStatuses)[number];

export const storefrontCreateSchema = z
  .object({
    businessId: uuid,
    branchId: uuid.nullable().optional(),
    name: z.string().trim().min(1).max(120),
    slug,
    defaultCurrency: currency.default("NGN"),
    timeZone: z.string().trim().min(1).max(64).default("Africa/Lagos"),
    publicConfig: publicConfig.default({}),
    domain: z.string().trim().min(3).max(253).toLowerCase().optional(),
  })
  .strict();

export type StorefrontCreateInput = z.infer<typeof storefrontCreateSchema>;

export const storefrontUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    branchId: uuid.nullable().optional(),
    status: z.enum(["draft", "active", "suspended", "archived"]).optional(),
    publicationState: z.enum(["unpublished", "published", "withdrawn"]).optional(),
    defaultCurrency: currency.optional(),
    timeZone: z.string().trim().min(1).max(64).optional(),
    publicConfig: publicConfig.optional(),
  })
  .strict();

export type StorefrontUpdateInput = z.infer<typeof storefrontUpdateSchema>;

export const storefrontDomainSchema = z
  .object({
    hostname: z
      .string()
      .trim()
      .min(3)
      .max(253)
      .toLowerCase()
      .regex(/^[a-z0-9.-]+$/, "a hostname is required"),
    isPrimary: z.boolean().default(false),
  })
  .strict();

export type StorefrontDomainInput = z.infer<typeof storefrontDomainSchema>;

export const storefrontCapabilitySchema = z
  .object({
    capability: z.enum(commerceStorefrontCapabilities),
    enabled: z.boolean(),
    config: record.default({}),
  })
  .strict();

export type StorefrontCapabilityInput = z.infer<typeof storefrontCapabilitySchema>;

export const storefrontCredentialCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    expiresAt: z.string().datetime({ offset: true }).optional(),
  })
  .strict();

export type StorefrontCredentialCreateInput = z.infer<typeof storefrontCredentialCreateSchema>;

export const commerceCategoryCreateSchema = z
  .object({
    businessId: uuid,
    parentId: uuid.nullable().optional(),
    slug,
    name: z.string().trim().min(1).max(160),
    description: z.string().trim().max(4000).nullable().optional(),
    position: position.default(0),
    status: z.enum(["draft", "active", "archived"]).default("active"),
  })
  .strict();

export type CommerceCategoryCreateInput = z.infer<typeof commerceCategoryCreateSchema>;

export const commerceCategoryUpdateSchema = z
  .object({
    parentId: uuid.nullable().optional(),
    slug: slug.optional(),
    name: z.string().trim().min(1).max(160).optional(),
    description: z.string().trim().max(4000).nullable().optional(),
    position: position.optional(),
    status: z.enum(["draft", "active", "archived"]).optional(),
  })
  .strict();

export type CommerceCategoryUpdateInput = z.infer<typeof commerceCategoryUpdateSchema>;

export const commerceVariantInputSchema = z
  .object({
    id: uuid.optional(),
    sku: z.string().trim().min(1).max(80),
    name: z.string().trim().min(1).max(160),
    optionValues: record.default({}),
    position: position.default(0),
    status: z.enum(["draft", "active", "archived"]).default("active"),
  })
  .strict();

export type CommerceVariantInput = z.infer<typeof commerceVariantInputSchema>;

export const commerceProductCreateSchema = z
  .object({
    businessId: uuid,
    categoryId: uuid.nullable().optional(),
    fbProductId: uuid.nullable().optional(),
    slug,
    name: z.string().trim().min(1).max(200),
    description: z.string().trim().max(20_000).nullable().optional(),
    productType: z.enum(commerceProductTypes).default("goods"),
    status: z.enum(["draft", "active", "archived"]).default("draft"),
    attributes: record.default({}),
    variants: z.array(commerceVariantInputSchema).min(1).max(50),
  })
  .strict();

export type CommerceProductCreateInput = z.infer<typeof commerceProductCreateSchema>;

export const commerceProductUpdateSchema = z
  .object({
    categoryId: uuid.nullable().optional(),
    fbProductId: uuid.nullable().optional(),
    slug: slug.optional(),
    name: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(20_000).nullable().optional(),
    productType: z.enum(commerceProductTypes).optional(),
    status: z.enum(["draft", "active", "archived"]).optional(),
    attributes: record.optional(),
    variants: z.array(commerceVariantInputSchema).max(50).optional(),
  })
  .strict();

export type CommerceProductUpdateInput = z.infer<typeof commerceProductUpdateSchema>;

export const commercePriceListCreateSchema = z
  .object({
    businessId: uuid,
    code,
    name: z.string().trim().min(1).max(160),
    currencyCode: currency.default("NGN"),
    isDefault: z.boolean().default(false),
  })
  .strict();

export type CommercePriceListCreateInput = z.infer<typeof commercePriceListCreateSchema>;

export const commercePriceSetSchema = z
  .object({
    variantId: uuid,
    amountMinor: minor,
    compareAtMinor: minor.nullable().optional(),
    taxBehavior: z.enum(["unspecified", "inclusive", "exclusive"]).default("unspecified"),
  })
  .strict();

export type CommercePriceSetInput = z.infer<typeof commercePriceSetSchema>;

export const commerceAvailabilitySchema = z
  .object({
    variantId: uuid,
    locationId: uuid.nullable().optional(),
    availabilityStatus: z.enum(commerceAvailabilityStatuses).default("in_stock"),
    quantity: z.number().int().min(0).max(1_000_000).nullable().optional(),
    leadTimeMinutes: z.number().int().min(0).max(100_000).nullable().optional(),
  })
  .strict();

export type CommerceAvailabilityInput = z.infer<typeof commerceAvailabilitySchema>;

export const commerceMediaCreateSchema = z
  .object({
    businessId: uuid,
    bucket: z.string().trim().min(1).max(120),
    objectKey: z.string().trim().min(1).max(1024),
    publicPath: z.string().trim().min(1).max(1024),
    contentType: z.enum(commerceMediaContentTypes),
    byteSize: z.number().int().min(0).optional(),
    altText: z.string().trim().max(500).nullable().optional(),
    rightsNote: z.string().trim().max(1000).nullable().optional(),
    visibility: z.enum(["public", "private"]).default("public"),
  })
  .strict();

export type CommerceMediaCreateInput = z.infer<typeof commerceMediaCreateSchema>;

export const commerceProductMediaSchema = z
  .object({
    mediaId: uuid,
    variantId: uuid.nullable().optional(),
    position: position.default(0),
  })
  .strict();

export type CommerceProductMediaInput = z.infer<typeof commerceProductMediaSchema>;

export const commercePublishSchema = z
  .object({
    storefrontId: uuid,
    priceListId: uuid,
  })
  .strict();

export type CommercePublishInput = z.infer<typeof commercePublishSchema>;

export const commerceWithdrawSchema = z
  .object({
    storefrontId: uuid,
  })
  .strict();

export type CommerceWithdrawInput = z.infer<typeof commerceWithdrawSchema>;

export const commerceDeliveryZoneCreateSchema = z
  .object({
    storefrontId: uuid,
    branchId: uuid.nullable().optional(),
    name: z.string().trim().min(1).max(160),
    status: z.enum(["draft", "active", "withdrawn"]).default("draft"),
    currencyCode: currency.default("NGN"),
    deliveryEnabled: z.boolean().default(true),
    collectionEnabled: z.boolean().default(false),
    deliveryFeeMinor: minor.default(0),
    minimumOrderMinor: minor.default(0),
    freeDeliveryThresholdMinor: minor.nullable().optional(),
    leadTimeMinutes: z.number().int().min(0).max(100_000).default(0),
    capacityPerSlot: z.number().int().min(1).max(100_000).nullable().optional(),
    metadata: record.default({}),
  })
  .strict();

export type CommerceDeliveryZoneCreateInput = z.infer<typeof commerceDeliveryZoneCreateSchema>;

export const commerceZoneAreaSchema = z
  .object({
    coverageLevel: z.enum(commerceDeliveryCoverageLevels),
    countryCode: z
      .string()
      .trim()
      .length(2)
      .transform((value) => value.toUpperCase())
      .default("NG"),
    stateId: uuid.nullable().optional(),
    lgaId: uuid.nullable().optional(),
    localityId: uuid.nullable().optional(),
  })
  .strict()
  .refine(
    (value) =>
      (value.coverageLevel === "state" && value.stateId && !value.lgaId && !value.localityId) ||
      (value.coverageLevel === "lga" && value.lgaId && !value.localityId) ||
      (value.coverageLevel === "locality" && value.localityId),
    { message: "coverage level and geography identifiers do not match" },
  );

export type CommerceZoneAreaInput = z.infer<typeof commerceZoneAreaSchema>;

export const commerceDeliverySlotSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    cutoffMinutes: z.number().int().min(0).max(1440).default(0),
    capacity: z.number().int().min(1).max(100_000).nullable().optional(),
  })
  .strict()
  .refine((value) => value.startTime < value.endTime, {
    message: "startTime must precede endTime",
  });

export type CommerceDeliverySlotInput = z.infer<typeof commerceDeliverySlotSchema>;

export const commerceCollectionPointSchema = z
  .object({
    storefrontId: uuid,
    branchId: uuid.nullable().optional(),
    locationId: uuid.nullable().optional(),
    name: z.string().trim().min(1).max(160),
    addressLine: z.string().trim().min(1).max(500),
    instructions: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export type CommerceCollectionPointInput = z.infer<typeof commerceCollectionPointSchema>;

export const commercePolicyVersionCreateSchema = z
  .object({
    businessId: uuid.nullable().optional(),
    policyType: z.enum(commercePolicyTypes),
    version: z.string().trim().min(1).max(80),
    effectiveAt: z.string().datetime({ offset: true }),
    status: z.enum(["draft", "active", "retired"]).default("draft"),
    contentHash: z.string().trim().min(8).max(256),
    documentUrl: z.string().trim().url().max(2048),
  })
  .strict();

export type CommercePolicyVersionCreateInput = z.infer<typeof commercePolicyVersionCreateSchema>;

export const commerceAddressSchema = z
  .object({
    recipientName: z.string().trim().min(1).max(160),
    phone: z.string().trim().min(5).max(32),
    line1: z.string().trim().min(3).max(300),
    line2: z.string().trim().max(300).nullable().optional(),
    stateId: uuid,
    lgaId: uuid.nullable().optional(),
    localityId: uuid.nullable().optional(),
    landmark: z.string().trim().max(300).nullable().optional(),
    instructions: z.string().trim().max(1000).nullable().optional(),
  })
  .strict();

export type CommerceAddressInput = z.infer<typeof commerceAddressSchema>;

export const commerceQuoteItemSchema = z
  .object({
    productId: uuid,
    variantId: uuid,
    quantity: z.number().int().min(1).max(100),
  })
  .strict();

export type CommerceQuoteItemInput = z.infer<typeof commerceQuoteItemSchema>;

export const commerceFulfilmentSchema = z
  .object({
    method: z.enum(commerceFulfilmentMethods),
    zoneId: uuid.optional(),
    slotId: uuid.optional(),
    collectionPointId: uuid.optional(),
    address: commerceAddressSchema.optional(),
  })
  .strict()
  .refine(
    (value) =>
      (value.method === "delivery" && value.address !== undefined) ||
      (value.method === "collection" &&
        (value.collectionPointId !== undefined || value.zoneId !== undefined)),
    { message: "delivery address or collection point is required" },
  );

export type CommerceFulfilmentInput = z.infer<typeof commerceFulfilmentSchema>;

export const commercePublicQuoteCreateSchema = z
  .object({
    items: z.array(commerceQuoteItemSchema).min(1).max(50),
    fulfilment: commerceFulfilmentSchema,
    requestedFor: z.string().datetime({ offset: true }).optional(),
    customer: z
      .object({
        fullName: z.string().trim().min(1).max(160).optional(),
        email: z.string().trim().email().max(254).optional(),
        phone: z.string().trim().min(5).max(32).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export type CommercePublicQuoteCreateInput = z.infer<typeof commercePublicQuoteCreateSchema>;

export const commerceConsentInputSchema = z
  .object({
    policyVersionId: uuid,
    consentType: z.enum(commerceConsentTypes),
    granted: z.boolean(),
  })
  .strict();

export type CommerceConsentInput = z.infer<typeof commerceConsentInputSchema>;

export const commerceServicePeriodCreateSchema = z
  .object({
    storefrontId: uuid,
    name: z.string().trim().min(1).max(80),
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    position: position.default(0),
  })
  .strict()
  .refine((value) => value.startTime < value.endTime, {
    message: "startTime must precede endTime",
  });

export type CommerceServicePeriodCreateInput = z.infer<typeof commerceServicePeriodCreateSchema>;

export const commerceServicePeriodUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    dayOfWeek: z.number().int().min(0).max(6).optional(),
    startTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .optional(),
    endTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .optional(),
    position: position.optional(),
    status: z.enum(["active", "withdrawn"]).optional(),
  })
  .strict();

export type CommerceServicePeriodUpdateInput = z.infer<typeof commerceServicePeriodUpdateSchema>;

export const commerceServicePeriodQuerySchema = z
  .object({
    storefrontId: uuid,
  })
  .strict();

export type CommerceServicePeriodQuery = z.infer<typeof commerceServicePeriodQuerySchema>;

export const commerceGeographyQuerySchema = z
  .object({
    stateId: uuid.optional(),
    lgaId: uuid.optional(),
  })
  .strict();

export type CommerceGeographyQuery = z.infer<typeof commerceGeographyQuerySchema>;

export const commerceProductImportSchema = z
  .object({
    products: z.array(commerceProductCreateSchema).min(1).max(100),
  })
  .strict();

export type CommerceProductImportInput = z.infer<typeof commerceProductImportSchema>;

export const commerceMediaListQuerySchema = z
  .object({
    businessId: uuid.optional(),
  })
  .strict();

export type CommerceMediaListQuery = z.infer<typeof commerceMediaListQuerySchema>;

export const commerceMediaUploadIntentSchema = z
  .object({
    businessId: uuid,
    fileName: z.string().trim().min(1).max(180),
    contentType: z.enum(commerceMediaContentTypes),
    byteSize: z
      .number()
      .int()
      .min(1)
      .max(25 * 1024 * 1024),
    checksumSha256: z
      .string()
      .trim()
      .regex(/^[a-f0-9]{64}$/i),
  })
  .strict();

export type CommerceMediaUploadIntentInput = z.infer<typeof commerceMediaUploadIntentSchema>;

export const commercePublicOrderCreateSchema = z
  .object({
    quoteId: uuid,
    paymentMethod: z.enum(commerceOrderPaymentMethods).optional(),
    customer: z
      .object({
        fullName: z.string().trim().min(1).max(160),
        email: z.string().trim().email().max(254).optional(),
        phone: z.string().trim().min(5).max(32).optional(),
      })
      .strict()
      .refine((value) => value.email !== undefined || value.phone !== undefined, {
        message: "email or phone is required",
      }),
    consents: z.array(commerceConsentInputSchema).min(1).max(10),
  })
  .strict();

export type CommercePublicOrderCreateInput = z.infer<typeof commercePublicOrderCreateSchema>;

export const commerceOrderStatusUpdateSchema = z
  .object({
    status: z.enum(commerceOrderStatuses),
    reason: z.string().trim().max(1000).optional(),
  })
  .strict();

export type CommerceOrderStatusUpdateInput = z.infer<typeof commerceOrderStatusUpdateSchema>;

export const commercePublicDeliveryQuerySchema = z
  .object({
    stateId: uuid.optional(),
    lgaId: uuid.optional(),
    localityId: uuid.optional(),
  })
  .strict();

export type CommercePublicDeliveryQuery = z.infer<typeof commercePublicDeliveryQuerySchema>;

export const commercePublicCatalogueQuerySchema = z
  .object({
    category: z.string().trim().min(1).max(80).optional(),
    q: z.string().trim().min(1).max(120).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).max(10_000).default(0),
  })
  .strict();

export type CommercePublicCatalogueQuery = z.infer<typeof commercePublicCatalogueQuerySchema>;

export const commerceSecurityPostureQuerySchema = z
  .object({
    windowMinutes: z.coerce.number().int().min(5).max(1440).default(60),
  })
  .strict();

export type CommerceSecurityPostureQuery = z.infer<typeof commerceSecurityPostureQuerySchema>;

export const commerceOperatorOrderQuerySchema = z
  .object({
    status: z.enum(commerceOrderStatuses).optional(),
    storefrontId: uuid.optional(),
    branchId: uuid.optional(),
    fulfilmentMethod: z.enum(commerceFulfilmentMethods).optional(),
    q: z.string().trim().min(1).max(120).optional(),
    fromDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "fromDate must be YYYY-MM-DD")
      .optional(),
    toDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "toDate must be YYYY-MM-DD")
      .optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).max(10_000).default(0),
  })
  .strict()
  .refine((value) => !value.fromDate || !value.toDate || value.fromDate <= value.toDate, {
    message: "fromDate must not be after toDate",
  });

export type CommerceOperatorOrderQuery = z.infer<typeof commerceOperatorOrderQuerySchema>;

export const commerceOrderAssignSchema = z
  .object({
    assignedUserAccountId: uuid.nullable(),
  })
  .strict();

export type CommerceOrderAssignInput = z.infer<typeof commerceOrderAssignSchema>;

export const commerceOrderOperatorsQuerySchema = z
  .object({
    businessId: uuid.optional(),
  })
  .strict();

export type CommerceOrderOperatorsQuery = z.infer<typeof commerceOrderOperatorsQuerySchema>;

export const commerceNotificationChannels = ["email", "sms"] as const;
export const commerceNotificationStatuses = [
  "queued",
  "processing",
  "sent",
  "retry_scheduled",
  "failed",
  "dead_letter",
  "suppressed",
  "cancelled",
] as const;
export const commerceNotificationEventTypes = [
  "order_placed",
  "status_confirmed",
  "status_preparing",
  "status_ready",
  "status_out_for_delivery",
  "status_completed",
  "status_cancelled",
  "status_rejected",
] as const;

const orderReference = z
  .string()
  .trim()
  .regex(/^ORD-[A-F0-9]{8,16}$/, "orderReference must look like ORD-XXXXXXXX");
const dateOnly = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD");

export const commerceNotificationListQuerySchema = z
  .object({
    storefrontId: uuid.optional(),
    orderReference: orderReference.optional(),
    orderId: uuid.optional(),
    eventType: z.enum(commerceNotificationEventTypes).optional(),
    channel: z.enum(commerceNotificationChannels).optional(),
    status: z.enum(commerceNotificationStatuses).optional(),
    fromDate: dateOnly.optional(),
    toDate: dateOnly.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
    offset: z.coerce.number().int().min(0).max(10_000).default(0),
  })
  .strict()
  .refine((value) => !value.fromDate || !value.toDate || value.fromDate <= value.toDate, {
    message: "fromDate must not be after toDate",
  });

export type CommerceNotificationListQuery = z.infer<typeof commerceNotificationListQuerySchema>;

export const commerceNotificationSettingsQuerySchema = z
  .object({
    storefrontId: uuid,
  })
  .strict();

export type CommerceNotificationSettingsQuery = z.infer<
  typeof commerceNotificationSettingsQuerySchema
>;

export const commerceNotificationSettingsUpdateSchema = z
  .object({
    storefrontId: uuid,
    enabled: z.boolean(),
    emailEnabled: z.boolean(),
    smsEnabled: z.boolean(),
  })
  .strict()
  .refine((value) => !value.enabled || value.emailEnabled || value.smsEnabled, {
    message: "notification_setting_invalid",
  });

export type CommerceNotificationSettingsUpdateInput = z.infer<
  typeof commerceNotificationSettingsUpdateSchema
>;

export const commerceNotificationPreferenceQuerySchema = z
  .object({
    storefrontId: uuid,
    customerId: uuid.optional(),
    orderReference: orderReference.optional(),
  })
  .strict();

export type CommerceNotificationPreferenceQuery = z.infer<
  typeof commerceNotificationPreferenceQuerySchema
>;

export const commerceNotificationPreferenceUpdateSchema = z
  .object({
    storefrontId: uuid,
    customerId: uuid,
    channel: z.enum(commerceNotificationChannels),
    category: z.literal("order_status").default("order_status"),
    optedOut: z.boolean(),
  })
  .strict();

export type CommerceNotificationPreferenceUpdateInput = z.infer<
  typeof commerceNotificationPreferenceUpdateSchema
>;

export const commerceNotificationSuppressionQuerySchema = z
  .object({
    storefrontId: uuid,
    channel: z.enum(commerceNotificationChannels).optional(),
    status: z.enum(["active", "revoked"]).optional(),
  })
  .strict();

export type CommerceNotificationSuppressionQuery = z.infer<
  typeof commerceNotificationSuppressionQuerySchema
>;

const recipient = z.string().trim().min(3).max(254);

export const commerceNotificationSuppressionCreateSchema = z
  .object({
    storefrontId: uuid,
    channel: z.enum(commerceNotificationChannels),
    recipient,
    reason: z.literal("manual").default("manual"),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.channel === "email" && !z.string().email().safeParse(value.recipient).success) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["recipient"],
        message: "A valid email address is required.",
      });
    }
    if (value.channel === "sms" && !/^[+()\-\s0-9]{5,32}$/.test(value.recipient)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["recipient"],
        message: "A valid phone number is required.",
      });
    }
  });

export type CommerceNotificationSuppressionCreateInput = z.infer<
  typeof commerceNotificationSuppressionCreateSchema
>;

export const commerceNotificationSuppressionRevokeSchema = z
  .object({
    storefrontId: uuid,
  })
  .strict();

export type CommerceNotificationSuppressionRevokeInput = z.infer<
  typeof commerceNotificationSuppressionRevokeSchema
>;

export const commerceNotificationOptOutSchema = z
  .object({
    token: z.string().trim().min(1).max(256),
  })
  .strict();

export type CommerceNotificationOptOutInput = z.infer<typeof commerceNotificationOptOutSchema>;

export const commercePaymentCheckoutModes = [
  "redirect",
  "inline",
  "pos_push",
  "terminal",
  "transfer_notification",
] as const;

export const commercePaymentProviderEnablementSchema = z
  .object({
    provider: z
      .string()
      .trim()
      .min(2)
      .max(32)
      .regex(/^[a-z][a-z0-9_]{1,31}$/),
    enabled: z.boolean(),
    config: record.optional().default({}),
  })
  .strict();

export const commercePaymentSettingsQuerySchema = z
  .object({
    storefrontId: uuid,
  })
  .strict();

export type CommercePaymentSettingsQueryInput = z.infer<typeof commercePaymentSettingsQuerySchema>;

export const commercePaymentSettingsUpdateSchema = z
  .object({
    storefrontId: uuid,
    enabled: z.boolean(),
    preferredProvider: z
      .string()
      .trim()
      .regex(/^[a-z][a-z0-9_]{1,31}$/),
    providerEnablements: z.array(commercePaymentProviderEnablementSchema).min(1).max(32),
  })
  .strict();

export type CommercePaymentSettingsUpdateInput = z.infer<
  typeof commercePaymentSettingsUpdateSchema
>;

export const commercePaymentCheckoutPreviewQuerySchema = z
  .object({
    storefrontId: uuid,
    currencyCode: currency,
    checkoutMode: z.enum(commercePaymentCheckoutModes),
    paymentMethod: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

export type CommercePaymentCheckoutPreviewQueryInput = z.infer<
  typeof commercePaymentCheckoutPreviewQuerySchema
>;

export const commercePaymentProvidersForOrderQuerySchema = z
  .object({
    orderId: uuid,
    checkoutMode: z.enum(commercePaymentCheckoutModes),
    paymentMethod: z.string().trim().min(1).max(64).optional(),
  })
  .strict();

export type CommercePaymentProvidersForOrderQueryInput = z.infer<
  typeof commercePaymentProvidersForOrderQuerySchema
>;

export const commercePaymentIntentCreateSchema = z
  .object({
    orderId: uuid.optional(),
    orderReference: z
      .string()
      .trim()
      .regex(/^ORD-[A-F0-9]{8,16}$/)
      .optional(),
    checkoutMode: z.enum(commercePaymentCheckoutModes),
    paymentMethod: z.string().trim().min(1).max(64).optional(),
    selectedProvider: z
      .string()
      .trim()
      .regex(/^[a-z][a-z0-9_]{1,31}$/)
      .optional(),
  })
  .strict()
  .refine((value) => Boolean(value.orderId ?? value.orderReference), {
    message: "orderId or orderReference is required",
  });

export const commercePublicPaymentCheckoutOptionsQuerySchema = z
  .object({
    currencyCode: currency,
    fulfilmentMethod: z.enum(commerceFulfilmentMethods),
  })
  .strict();

export type CommercePublicPaymentCheckoutOptionsQuery = z.infer<
  typeof commercePublicPaymentCheckoutOptionsQuerySchema
>;

export type CommercePaymentIntentCreateInput = z.infer<typeof commercePaymentIntentCreateSchema>;

export const commercePaymentIntentQuerySchema = z
  .object({
    storefrontId: uuid,
    limit: z.coerce.number().int().min(1).max(100).default(25),
  })
  .strict();

export type CommercePaymentIntentQueryInput = z.infer<typeof commercePaymentIntentQuerySchema>;

export const commercePaymentConnectionCreateSchema = z
  .object({
    provider: z
      .string()
      .trim()
      .regex(/^[a-z][a-z0-9_]{1,31}$/),
    displayName: z.string().trim().min(1).max(120),
    environment: z.enum(["test", "live"]).default("test"),
  })
  .strict();

export type CommercePaymentConnectionCreateInput = z.infer<
  typeof commercePaymentConnectionCreateSchema
>;

export const commercePaymentConnectionMockActivateSchema = z
  .object({
    connectionId: uuid,
    storefrontId: uuid.optional(),
    linkEnablement: z.boolean().optional(),
    webhookSecret: z.string().trim().min(16).max(256).optional(),
  })
  .strict();

export type CommercePaymentConnectionMockActivateInput = z.infer<
  typeof commercePaymentConnectionMockActivateSchema
>;

export const commercePaymentConnectionRevokeSchema = z
  .object({
    connectionId: uuid,
    reason: z.string().trim().max(1000).optional(),
  })
  .strict();

export type CommercePaymentConnectionRevokeInput = z.infer<
  typeof commercePaymentConnectionRevokeSchema
>;

export const commercePaymentReconcileSchema = z
  .object({
    orderId: uuid,
    markPaid: z.boolean().optional(),
    reviewId: uuid.optional(),
    reason: z.string().trim().max(1000).optional(),
  })
  .strict();

export type CommercePaymentReconcileInput = z.infer<typeof commercePaymentReconcileSchema>;

export const commercePaymentExceptionSchema = z
  .object({
    orderId: uuid,
    paymentIntentId: uuid.optional(),
    paymentStatus: z.enum(commercePaymentStatuses),
    reason: z.string().trim().min(3).max(1000),
    allowFulfilmentAdvance: z.boolean().optional(),
  })
  .strict();

export type CommercePaymentExceptionInput = z.infer<typeof commercePaymentExceptionSchema>;

export const commercePublicEnquiryTypes = [
  "custom-cake",
  "bulk-bread",
  "catering",
  "restaurant",
  "events",
  "general",
] as const;

export const commercePublicEnquirySchema = z
  .object({
    type: z.enum(commercePublicEnquiryTypes),
    fullName: z.string().trim().min(2).max(100),
    phone: z
      .string()
      .trim()
      .max(40)
      .refine(isStorefrontContactPhone, "Enter a valid phone number."),
    email: z.string().trim().email().max(254).optional().or(z.literal("")),
    productSlug: z
      .string()
      .trim()
      .max(80)
      .regex(/^[a-z0-9][a-z0-9-]*$/, "lowercase letters, digits and dashes only")
      .optional()
      .or(z.literal("")),
    optionsText: z.string().trim().max(500).optional().or(z.literal("")),
    eventDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.")
      .optional()
      .or(z.literal("")),
    servings: z.number().int().min(1).max(100_000).optional(),
    occasion: z.string().trim().max(100).optional().or(z.literal("")),
    budget: z.string().trim().max(100).optional().or(z.literal("")),
    message: z.string().trim().min(10).max(4000),
    privacyConsent: z.literal(true),
    privacyNoticeVersion: z.string().trim().min(3).max(120),
  })
  .strict();

export type CommercePublicEnquiryInput = z.infer<typeof commercePublicEnquirySchema>;

export const commerceOperatorEnquiryQuerySchema = z
  .object({
    storefrontId: uuid,
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export type CommerceOperatorEnquiryQuery = z.infer<typeof commerceOperatorEnquiryQuerySchema>;
