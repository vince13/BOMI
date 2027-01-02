import { z } from "zod";

const uuid = z.string().uuid();

export const MOMENTS_EVENT_STATUSES = ["active", "suspended", "archived"] as const;
export const MOMENTS_UPLOAD_STATUSES = ["open", "closed"] as const;
export const MOMENTS_GALLERY_STATUSES = ["draft", "published", "unpublished", "suspended"] as const;
export const MOMENTS_GALLERY_VISIBILITIES = ["private", "restricted", "public"] as const;
export const MOMENTS_MODERATION_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "hidden",
  "removed",
] as const;

const categoryCodeSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9][a-z0-9-]{1,40}$/, "Use a lowercase category code.");
const eventSlugSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9][a-z0-9-]{1,80}$/, "Use a lowercase slug with letters, digits and dashes.");
const eventDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use an ISO date such as 2027-01-03.")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Event date is not valid.");
const timeSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time such as 18:30.");
const reasonSchema = z.string().trim().min(1).max(500);

export const momentsCategoryCreateSchema = z
  .object({
    installationId: uuid,
    code: categoryCodeSchema,
    label: z.string().trim().min(1).max(80),
    position: z.number().int().min(0).max(1000).default(100),
  })
  .strict();

export const momentsCategoryUpdateSchema = z
  .object({
    label: z.string().trim().min(1).max(80).optional(),
    position: z.number().int().min(0).max(1000).optional(),
    status: z.enum(["active", "archived"]).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Provide at least one field to update.");

export const momentsCategoriesQuerySchema = z.object({ installationId: uuid }).strict();

export const momentsEventCreateSchema = z
  .object({
    installationId: uuid,
    name: z.string().trim().min(1).max(160),
    celebrantOrOrganizer: z.string().trim().min(1).max(160),
    categoryId: uuid.optional(),
    categoryCode: categoryCodeSchema.optional(),
    eventDate: eventDateSchema,
    startTime: timeSchema.nullable().optional(),
    endTime: timeSchema.nullable().optional(),
    description: z.string().trim().max(2000).optional(),
    publicSlug: eventSlugSchema.optional(),
  })
  .strict()
  .refine(
    (value) =>
      !value.startTime || !value.endTime || value.endTime >= value.startTime,
    "Event end time must be after start time.",
  );

export const momentsEventUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(160).optional(),
    celebrantOrOrganizer: z.string().trim().min(1).max(160).optional(),
    categoryId: uuid.optional(),
    eventDate: eventDateSchema.optional(),
    startTime: timeSchema.nullable().optional(),
    endTime: timeSchema.nullable().optional(),
    description: z.string().trim().max(2000).nullable().optional(),
    publicSlug: eventSlugSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Provide at least one field to update.");

export const momentsEventListQuerySchema = z.object({ businessId: uuid }).strict();
export const momentsEventTransitionSchema = z
  .object({ reason: reasonSchema.optional() })
  .strict();

export const momentsEventUploadAccessSchema = z
  .object({
    uploadStatus: z.enum(MOMENTS_UPLOAD_STATUSES),
    reason: reasonSchema.optional(),
  })
  .strict();

export const momentsEventGallerySchema = z
  .object({
    galleryStatus: z.enum(MOMENTS_GALLERY_STATUSES).optional(),
    galleryVisibility: z.enum(MOMENTS_GALLERY_VISIBILITIES).optional(),
    reason: reasonSchema.optional(),
  })
  .strict()
  .refine(
    (value) => value.galleryStatus !== undefined || value.galleryVisibility !== undefined,
    "Provide galleryStatus or galleryVisibility.",
  );

export const momentsUploadGrantCreateSchema = z
  .object({
    label: z.string().trim().min(1).max(120).optional(),
    expiresInHours: z.number().int().min(1).max(720).default(72),
  })
  .strict();

export const momentsMediaModerateSchema = z
  .object({
    decision: z.enum(["approve", "reject", "hide", "remove"]),
    reason: reasonSchema.optional(),
  })
  .strict();

export const momentsMediaListQuerySchema = z
  .object({
    status: z.enum(MOMENTS_MODERATION_STATUSES).optional(),
  })
  .strict();

export const momentsPublicUploadIntentSchema = z
  .object({
    idempotencyKey: z.string().regex(/^[A-Za-z0-9._:-]{16,128}$/),
    contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
    byteSize: z.number().int().min(1).max(25 * 1024 * 1024),
    filename: z.string().trim().min(1).max(255),
    consentAccepted: z.literal(true),
    consentNoticeVersion: z.string().trim().min(1).max(80),
  })
  .strict();

export const momentsPublicCompleteSchema = z
  .object({
    checksumSha256: z
      .string()
      .trim()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
  })
  .strict();

export type MomentsEventCreateInput = z.infer<typeof momentsEventCreateSchema>;
export type MomentsEventUpdateInput = z.infer<typeof momentsEventUpdateSchema>;
export type MomentsEventUploadAccessInput = z.infer<typeof momentsEventUploadAccessSchema>;
export type MomentsEventGalleryInput = z.infer<typeof momentsEventGallerySchema>;
export type MomentsCategoryCreateInput = z.infer<typeof momentsCategoryCreateSchema>;
export type MomentsCategoryUpdateInput = z.infer<typeof momentsCategoryUpdateSchema>;
export type MomentsUploadGrantCreateInput = z.infer<typeof momentsUploadGrantCreateSchema>;
export type MomentsMediaModerateInput = z.infer<typeof momentsMediaModerateSchema>;
export type MomentsPublicUploadIntentInput = z.infer<typeof momentsPublicUploadIntentSchema>;
export type MomentsPublicCompleteInput = z.infer<typeof momentsPublicCompleteSchema>;

export const momentsContextQuerySchema = z.object({ businessId: uuid }).strict();
export const momentsMediaContentQuerySchema = z
  .object({ derivative: z.enum(["thumbnail", "original"]).default("thumbnail") })
  .strict();
export const momentsPublicMediaQuerySchema = z
  .object({ derivative: z.enum(["thumbnail", "original"]).default("thumbnail") })
  .strict();

export const MOMENTS_SHARE_PURPOSES = ["gallery_view", "gallery_download"] as const;
export const MOMENTS_REMOVAL_REASONS = ["privacy", "consent", "incorrect", "other"] as const;
export const MOMENTS_REMOVAL_DECISIONS = [
  "remove_media",
  "hide_media",
  "reject_media",
  "decline",
  "resolve_no_action",
] as const;

export const momentsShareGrantCreateSchema = z
  .object({
    label: z.string().trim().min(1).max(120).optional(),
    purpose: z.enum(MOMENTS_SHARE_PURPOSES),
    expiresInHours: z.number().int().min(1).max(720).default(72),
  })
  .strict();

export const momentsRetentionHoldSchema = z
  .object({
    hold: z.boolean(),
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .strict()
  .refine((value) => !value.hold || Boolean(value.reason), "A retention hold requires a reason.");

export const momentsRemovalRequestCreateSchema = z
  .object({
    eventSlug: eventSlugSchema,
    mediaReference: z
      .string()
      .trim()
      .regex(/^MOM-[A-F0-9]{10}$/, "Use the photo reference shown on the gallery.")
      .optional(),
    reason: z.enum(MOMENTS_REMOVAL_REASONS),
    details: z.string().trim().min(5).max(2000),
    requesterName: z.string().trim().min(1).max(120).optional(),
    requesterContact: z.string().trim().min(3).max(200).optional(),
  })
  .strict();

export const momentsRemovalResolveSchema = z
  .object({
    decision: z.enum(MOMENTS_REMOVAL_DECISIONS),
    note: z.string().trim().max(1000).optional(),
  })
  .strict();

export const momentsOperationsQuerySchema = z.object({ businessId: uuid }).strict();

export type MomentsShareGrantCreateInput = z.infer<typeof momentsShareGrantCreateSchema>;
export type MomentsRetentionHoldInput = z.infer<typeof momentsRetentionHoldSchema>;
export type MomentsRemovalRequestCreateInput = z.infer<typeof momentsRemovalRequestCreateSchema>;
export type MomentsRemovalResolveInput = z.infer<typeof momentsRemovalResolveSchema>;
