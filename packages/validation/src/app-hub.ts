import { z } from "zod";

const uuid = z.string().uuid();
const jsonObject = z.record(z.unknown());

export const APP_KEY_PATTERN = /^[a-z0-9][a-z0-9._-]{1,99}$/;
export const appKeySchema = z
  .string()
  .trim()
  .regex(APP_KEY_PATTERN, "Use a lowercase application key such as bomi.moments.");

export const appVersionSchema = z
  .string()
  .trim()
  .regex(/^[0-9]+(\.[0-9]+){0,3}$/, "Use a numeric version such as 1.0.0.");

const changeReasonSchema = z.string().trim().min(1).max(500);

export const MOMENTS_APP_CONFIG_SCHEMA_REF = "bomi.moments.config.v1";

export const momentsAppConfigV1Schema = z
  .object({
    defaultGalleryVisibility: z.enum(["public", "restricted", "private"]).default("restricted"),
    uploadMaxBytes: z
      .number()
      .int()
      .min(1)
      .max(25 * 1024 * 1024)
      .default(10 * 1024 * 1024),
    allowedImageTypes: z
      .array(z.enum(["image/jpeg", "image/png", "image/webp"]))
      .min(1)
      .max(3)
      .refine((values) => new Set(values).size === values.length, "Image types must be unique.")
      .default(["image/jpeg", "image/png", "image/webp"]),
    guestUploadsEnabledByDefault: z.boolean().default(true),
    retentionDays: z.number().int().min(1).max(3650).default(90),
    brandDisplayName: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export type MomentsAppConfigV1 = z.infer<typeof momentsAppConfigV1Schema>;

const APP_CONFIG_SCHEMAS: Record<string, z.ZodTypeAny> = {
  [MOMENTS_APP_CONFIG_SCHEMA_REF]: momentsAppConfigV1Schema,
};

export function appConfigSchemaForRef(schemaRef: string): z.ZodTypeAny | null {
  return APP_CONFIG_SCHEMAS[schemaRef] ?? null;
}

export const appCatalogueQuerySchema = z.object({ businessId: uuid }).strict();

export const appInstallationListQuerySchema = z.object({ businessId: uuid }).strict();

export const appInstallationCreateSchema = z
  .object({
    businessId: uuid,
    appKey: appKeySchema,
    version: appVersionSchema.optional(),
    config: jsonObject.optional(),
    changeReason: changeReasonSchema.optional(),
  })
  .strict();

export const appInstallationConfigUpdateSchema = z
  .object({
    config: jsonObject,
    changeReason: changeReasonSchema.optional(),
  })
  .strict();

export const appInstallationUpgradeSchema = z
  .object({
    version: appVersionSchema,
    config: jsonObject.optional(),
    changeReason: changeReasonSchema.optional(),
  })
  .strict();

export const appInstallationTransitionSchema = z
  .object({
    reason: changeReasonSchema.optional(),
  })
  .strict();

export type AppInstallationCreateInput = z.infer<typeof appInstallationCreateSchema>;
export type AppInstallationConfigUpdateInput = z.infer<
  typeof appInstallationConfigUpdateSchema
>;
export type AppInstallationUpgradeInput = z.infer<typeof appInstallationUpgradeSchema>;
export type AppInstallationTransitionInput = z.infer<typeof appInstallationTransitionSchema>;

// ---------------------------------------------------------------------------
// WP02 — Deployment and placement framework
// ---------------------------------------------------------------------------

export const PLACEMENT_TYPES = [
  "dedicated_page",
  "page_section",
  "navigation_item",
  "embedded_component",
  "contextual_action",
] as const;

export const placementTypeSchema = z.enum(PLACEMENT_TYPES);
export type PlacementType = z.infer<typeof placementTypeSchema>;

const safeSitePathSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^\/[A-Za-z0-9\-._~/]*$/, "Use a relative site path such as /events.")
  .refine(
    (value) => !value.includes("..") && !value.includes("//"),
    "Site path must not contain .. or //.",
  );

const placementKeySchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9][a-z0-9._-]{0,60}$/, "Use a lowercase placement key.");

export const dedicatedPagePublicConfigSchema = z
  .object({
    path: safeSitePathSchema,
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().min(1).max(400).optional(),
  })
  .strict();

export const pageSectionPublicConfigSchema = z
  .object({
    sectionKey: placementKeySchema,
    heading: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().min(1).max(400).optional(),
  })
  .strict();

export const navigationItemPublicConfigSchema = z
  .object({
    label: z.string().trim().min(1).max(60),
    href: safeSitePathSchema,
    position: z.number().int().min(0).max(1000).default(100),
  })
  .strict();

export const embeddedComponentPublicConfigSchema = z
  .object({
    componentKey: placementKeySchema,
    heading: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().min(1).max(400).optional(),
  })
  .strict();

export const contextualActionPublicConfigSchema = z
  .object({
    actionKey: placementKeySchema,
    label: z.string().trim().min(1).max(80),
    href: safeSitePathSchema.optional(),
  })
  .strict();

const PLACEMENT_PUBLIC_CONFIG_SCHEMAS: Record<PlacementType, z.ZodTypeAny> = {
  dedicated_page: dedicatedPagePublicConfigSchema,
  page_section: pageSectionPublicConfigSchema,
  navigation_item: navigationItemPublicConfigSchema,
  embedded_component: embeddedComponentPublicConfigSchema,
  contextual_action: contextualActionPublicConfigSchema,
};

/** Operator-only placement settings. Never returned by the public deployment API. */
export const placementInternalConfigSchema = z
  .object({
    cacheSeconds: z.number().int().min(0).max(3600).optional(),
    internalNote: z.string().trim().min(1).max(500).optional(),
  })
  .strict();

export function placementPublicConfigSchemaForType(
  placementType: PlacementType,
): z.ZodTypeAny {
  return PLACEMENT_PUBLIC_CONFIG_SCHEMAS[placementType];
}

export const appChannelAdapterCodeSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9][a-z0-9_-]{1,60}$/, "Use a valid adapter code.");

const placementTypeListSchema = z
  .array(placementTypeSchema)
  .min(1)
  .max(PLACEMENT_TYPES.length)
  .refine((values) => new Set(values).size === values.length, "Placement types must be unique.");

export const appChannelRegisterSchema = z
  .object({
    businessId: uuid,
    storefrontId: uuid,
    adapterCode: appChannelAdapterCodeSchema,
    supportedPlacementTypes: placementTypeListSchema,
  })
  .strict();

export const appChannelCapabilitiesUpdateSchema = z
  .object({
    supportedPlacementTypes: placementTypeListSchema,
  })
  .strict();

export const appChannelListQuerySchema = z.object({ businessId: uuid }).strict();
export const appChannelAdaptersQuerySchema = z.object({ businessId: uuid }).strict();

export const appPlacementCreateSchema = z
  .object({
    installationId: uuid,
    channelId: uuid,
    placementType: placementTypeSchema,
    name: z.string().trim().min(1).max(120),
    publicConfig: jsonObject.optional(),
    internalConfig: jsonObject.optional(),
    changeReason: changeReasonSchema.optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.publicConfig === undefined && value.internalConfig !== undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["internalConfig"],
        message: "Provide publicConfig when internalConfig is supplied.",
      });
    }
  });

export const appPlacementConfigUpdateSchema = z
  .object({
    publicConfig: jsonObject,
    internalConfig: jsonObject.optional(),
    changeReason: changeReasonSchema.optional(),
  })
  .strict();

export const appPlacementTransitionSchema = z
  .object({
    reason: changeReasonSchema.optional(),
  })
  .strict();

export const appPlacementListQuerySchema = z.object({ businessId: uuid }).strict();

export type AppChannelRegisterInput = z.infer<typeof appChannelRegisterSchema>;
export type AppChannelCapabilitiesUpdateInput = z.infer<
  typeof appChannelCapabilitiesUpdateSchema
>;
export type AppPlacementCreateInput = z.infer<typeof appPlacementCreateSchema>;
export type AppPlacementConfigUpdateInput = z.infer<typeof appPlacementConfigUpdateSchema>;
export type AppPlacementTransitionInput = z.infer<typeof appPlacementTransitionSchema>;
