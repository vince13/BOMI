import { z } from "zod";

const uuid = z.string().uuid();
const slug = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9][a-z0-9-]*$/, "lowercase letters, digits and dashes only");

export const recruitmentStageSchema = z.enum([
  "new",
  "under_review",
  "shortlisted",
  "interview",
  "offer",
  "hired",
  "rejected",
  "withdrawn",
]);

export const recruitmentOpeningStatusSchema = z.enum([
  "draft",
  "published",
  "paused",
  "closed",
  "archived",
]);

export const recruitmentPublicApplicationSchema = z
  .object({
    openingSlug: slug,
    fullName: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(254),
    phone: z.string().trim().min(7).max(32),
    location: z.string().trim().min(2).max(120),
    experience: z.string().trim().min(1).max(100),
    availability: z.string().trim().min(1).max(100),
    currentRole: z.string().trim().max(120).optional(),
    portfolioUrl: z.string().trim().url().max(500).optional(),
    message: z.string().trim().min(30).max(3000),
    consent: z.boolean().default(false),
    privacyNoticeVersion: z.string().trim().min(1).max(80).default("1.0"),
    testIntake: z.literal(true).optional(),
  })
  .strict();

export const recruitmentOpeningCreateSchema = z
  .object({
    businessId: uuid,
    storefrontId: uuid.nullable().optional(),
    slug,
    title: z.string().trim().min(2).max(160),
    departmentLabel: z.string().trim().min(1).max(80),
    employmentType: z.string().trim().max(80).optional(),
    workPattern: z.string().trim().max(120).optional(),
    locationLabel: z.string().trim().max(200).optional(),
    summary: z.string().trim().min(1).max(500),
    description: z.string().trim().max(8000).optional(),
    aboutRole: z.string().trim().max(8000).optional(),
    responsibilities: z.array(z.string().trim().min(1).max(400)).max(30).optional(),
    requirements: z.array(z.string().trim().min(1).max(400)).max(30).optional(),
    niceToHave: z.array(z.string().trim().min(1).max(400)).max(30).optional(),
    reportsTo: z.string().trim().max(160).optional(),
    openingsCount: z.number().int().min(1).max(50).default(1),
    workforcePositionId: uuid.nullable().optional(),
    salaryLabel: z.string().trim().max(160).optional(),
    skills: z.array(z.string().trim().min(1).max(400)).max(30).optional(),
    experienceRequirements: z.array(z.string().trim().min(1).max(400)).max(30).optional(),
    applicationDeadline: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  })
  .strict();

export const recruitmentBusinessSettingsUpdateSchema = z
  .object({
    businessId: uuid,
    publicIntakeEnabled: z.boolean().optional(),
    testIntakeEnabled: z.boolean().optional(),
    privacyNoticeVersion: z.string().trim().min(1).max(80).optional(),
  })
  .strict();

export const recruitmentOpeningUpdateSchema = z
  .object({
    slug: slug.optional(),
    title: z.string().trim().min(2).max(160).optional(),
    departmentLabel: z.string().trim().min(1).max(80).optional(),
    employmentType: z.string().trim().max(80).optional(),
    workPattern: z.string().trim().max(120).optional(),
    locationLabel: z.string().trim().max(200).optional(),
    summary: z.string().trim().min(1).max(500).optional(),
    description: z.string().trim().max(8000).optional(),
    aboutRole: z.string().trim().max(8000).optional(),
    responsibilities: z.array(z.string().trim().min(1).max(400)).max(30).optional(),
    requirements: z.array(z.string().trim().min(1).max(400)).max(30).optional(),
    niceToHave: z.array(z.string().trim().min(1).max(400)).max(30).optional(),
    reportsTo: z.string().trim().max(160).optional(),
    openingsCount: z.number().int().min(1).max(50).optional(),
    status: recruitmentOpeningStatusSchema.optional(),
    workforcePositionId: uuid.nullable().optional(),
    salaryLabel: z.string().trim().max(160).optional(),
    skills: z.array(z.string().trim().min(1).max(400)).max(30).optional(),
    experienceRequirements: z.array(z.string().trim().min(1).max(400)).max(30).optional(),
    applicationDeadline: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  })
  .strict();

export const recruitmentCvUploadSchema = z
  .object({
    fileName: z.string().trim().min(1).max(180),
    contentType: z.enum([
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ]),
    contentBase64: z.string().min(8).max(7_200_000),
  })
  .strict();

export const recruitmentApplicationStageSchema = z
  .object({
    stage: recruitmentStageSchema,
    reason: z.string().trim().max(1000).optional(),
  })
  .strict();

export const recruitmentApplicationAssignSchema = z
  .object({
    reviewers: z.array(uuid).max(12),
    observers: z.array(uuid).max(24),
  })
  .strict();

export const recruitmentApplicationNoteSchema = z
  .object({
    note: z.string().trim().min(1).max(4000),
    interviewOutcome: z.string().trim().max(1000).optional(),
    offerDecision: z.string().trim().max(1000).optional(),
  })
  .strict();

export const recruitmentHirePrepareSchema = z
  .object({
    confirmReviewed: z.literal(true),
  })
  .strict();

export const recruitmentHireConfirmSchema = z
  .object({
    confirmReviewed: z.literal(true),
    legalName: z.string().trim().min(1).max(200),
    email: z.string().trim().email(),
    scopeType: z.enum(["legal_entity", "business", "brand", "branch", "location"]),
    scopeId: uuid,
    positionId: uuid.optional(),
    positionTitle: z.string().trim().min(1).max(120).optional(),
    departmentId: uuid.optional(),
    teamId: uuid.optional(),
    roleTemplateId: z.string().trim().min(1).optional(),
  })
  .strict();

export type RecruitmentPublicApplicationInput = z.infer<typeof recruitmentPublicApplicationSchema>;
export type RecruitmentOpeningCreateInput = z.infer<typeof recruitmentOpeningCreateSchema>;
export type RecruitmentOpeningUpdateInput = z.infer<typeof recruitmentOpeningUpdateSchema>;
export type RecruitmentBusinessSettingsUpdateInput = z.infer<
  typeof recruitmentBusinessSettingsUpdateSchema
>;
export type RecruitmentApplicationStageInput = z.infer<typeof recruitmentApplicationStageSchema>;
export type RecruitmentApplicationAssignInput = z.infer<typeof recruitmentApplicationAssignSchema>;
export type RecruitmentApplicationNoteInput = z.infer<typeof recruitmentApplicationNoteSchema>;
export type RecruitmentHireConfirmInput = z.infer<typeof recruitmentHireConfirmSchema>;
export type RecruitmentCvUploadInput = z.infer<typeof recruitmentCvUploadSchema>;
