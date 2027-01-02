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
