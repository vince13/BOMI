import { z } from "zod";

export const uuidSchema = z.string().uuid();
export const organisationNodeTypeSchema = z.enum([
  "legal_entity",
  "business",
  "brand",
  "branch",
  "location",
]);
export const scopeTypeSchema = z.enum([
  "tenant",
  "legal_entity",
  "business",
  "brand",
  "branch",
  "location",
]);
const nameSchema = z.string().trim().min(1).max(200);
const statusActiveArchived = z.enum(["active", "archived"]);

export const tenantSelectionSchema = z
  .object({ tenantId: uuidSchema.nullable().optional() })
  .strict();

export const legalEntityCreateSchema = z.object({ name: nameSchema }).strict();
export const businessCreateSchema = z
  .object({ legalEntityId: uuidSchema, name: nameSchema })
  .strict();
export const brandCreateSchema = z.object({ businessId: uuidSchema, name: nameSchema }).strict();
export const branchCreateSchema = z
  .object({ businessId: uuidSchema, brandId: uuidSchema.nullable().optional(), name: nameSchema })
  .strict();
export const locationCreateSchema = z.object({ branchId: uuidSchema, name: nameSchema }).strict();

function isValidIanaTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const optionalNullableShortText = (max: number) =>
  z
    .union([z.string().trim().max(max), z.null()])
    .transform((value) => (value === "" ? null : value))
    .optional();

export const tenantProfileUpdateSchema = z
  .object({
    legalName: nameSchema.optional(),
    displayTimeZone: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .refine(isValidIanaTimeZone, "Invalid IANA time zone")
      .optional(),
    displayTimeZoneLabel: z.string().trim().min(1).max(80).optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.legalName !== undefined ||
      value.displayTimeZone !== undefined ||
      value.displayTimeZoneLabel !== undefined,
    { message: "At least one editable tenant profile field must be provided." },
  );

export const legalEntityProfileUpdateSchema = z
  .object({
    name: nameSchema.optional(),
    registrationNumber: optionalNullableShortText(100),
    jurisdiction: optionalNullableShortText(120),
  })
  .strict()
  .refine(
    (value) =>
      value.name !== undefined ||
      value.registrationNumber !== undefined ||
      value.jurisdiction !== undefined,
    { message: "At least one editable legal entity profile field must be provided." },
  );

export const businessProfileUpdateSchema = z
  .object({
    name: nameSchema.optional(),
    profileSummary: optionalNullableShortText(1000),
    contactEmail: z
      .union([z.literal(""), z.string().trim().email().max(200), z.null()])
      .transform((value) => (value === "" ? null : value))
      .optional(),
    contactPhone: optionalNullableShortText(50),
  })
  .strict()
  .refine(
    (value) =>
      value.name !== undefined ||
      value.profileSummary !== undefined ||
      value.contactEmail !== undefined ||
      value.contactPhone !== undefined,
    { message: "At least one editable business profile field must be provided." },
  );

export const organisationNodeNameUpdateSchema = z
  .object({
    name: nameSchema,
  })
  .strict();

export const industryModuleSchema = z.enum(["food_and_beverage", "hospitality", "construction"]);
export const moduleActivationCreateSchema = z
  .object({
    moduleCode: industryModuleSchema,
    scopeType: organisationNodeTypeSchema,
    scopeId: uuidSchema,
  })
  .strict();

export const moduleActivationStatusSchema = z
  .object({
    status: z.enum(["active", "withdrawn"]),
  })
  .strict();

export const moduleActivationImpactPreviewQuerySchema = z
  .object({
    scopeType: scopeTypeSchema,
    scopeId: uuidSchema.nullable().optional(),
    withdrawModuleCode: industryModuleSchema.optional(),
  })
  .strict()
  .refine(
    (value) => (value.scopeType === "tenant" ? value.scopeId == null : Boolean(value.scopeId)),
    {
      message: "scopeId must be null for tenant scope and required otherwise",
      path: ["scopeId"],
    },
  );

export const accessGrantCreateSchema = z
  .object({
    actorUserAccountId: uuidSchema,
    permissionId: uuidSchema,
    scopeType: scopeTypeSchema,
    scopeId: uuidSchema.nullable(),
    // `status` is not accepted on create; grants are created active.
  })
  .strict()
  .refine(
    (value) => (value.scopeType === "tenant" ? value.scopeId == null : Boolean(value.scopeId)),
    {
      message: "scopeId must be null for tenant scope and required otherwise",
      path: ["scopeId"],
    },
  );

export const permissionGrantBatchSchema = z
  .object({
    actorUserAccountId: uuidSchema,
    permissionCodes: z.array(z.string().trim().min(1).max(120)).min(1).max(100),
    scopeType: scopeTypeSchema,
    scopeId: uuidSchema.nullable(),
    anchorBusinessScopeId: uuidSchema.nullable().optional(),
  })
  .strict()
  .refine(
    (value) => (value.scopeType === "tenant" ? value.scopeId == null : Boolean(value.scopeId)),
    {
      message: "scopeId must be null for tenant scope and required otherwise",
      path: ["scopeId"],
    },
  );

export const membershipStatusSchema = z
  .object({
    status: z.enum(["active", "suspended", "revoked"]),
  })
  .strict();

export const modulePermissionGrantRevokeSchema = z
  .object({
    status: z.literal("revoked"),
  })
  .strict();

export const accessGrantStatusSchema = z
  .object({
    status: z.enum(["revoked"]),
  })
  .strict();

export const moduleAccessGrantCreateSchema = z
  .object({
    actorUserAccountId: uuidSchema,
    sourceModule: industryModuleSchema,
    targetModule: industryModuleSchema,
    action: z.enum(["read", "write"]),
    scopeType: organisationNodeTypeSchema,
    scopeId: uuidSchema,
  })
  .strict();

export const directoryEffectivePermissionsQuerySchema = z
  .object({
    actorUserAccountId: uuidSchema,
    scopeType: scopeTypeSchema,
    scopeId: uuidSchema.nullable().optional(),
  })
  .strict()
  .refine(
    (value) => (value.scopeType === "tenant" ? value.scopeId == null : Boolean(value.scopeId)),
    {
      message: "scopeId must be null for tenant scope and required otherwise",
      path: ["scopeId"],
    },
  );

export const roleTemplateApplySchema = z
  .object({
    actorUserAccountId: uuidSchema,
    scopeType: scopeTypeSchema,
    scopeId: uuidSchema.nullable(),
    anchorBusinessScopeId: uuidSchema.nullable().optional(),
  })
  .strict()
  .refine(
    (value) => (value.scopeType === "tenant" ? value.scopeId == null : Boolean(value.scopeId)),
    {
      message: "scopeId must be null for tenant scope and required otherwise",
      path: ["scopeId"],
    },
  );

export const tenantMemberInviteSchema = z
  .object({
    email: z.string().trim().email(),
  })
  .strict();

export const workforceMemberLinkSchema = z
  .object({
    userAccountId: uuidSchema,
  })
  .strict();

export const workforceMemberPatchSchema = z
  .object({
    userAccountId: uuidSchema.optional(),
    legalName: nameSchema.optional(),
    status: z.enum(["active", "archived"]).optional(),
  })
  .strict()
  .refine(
    (body) =>
      body.userAccountId !== undefined ||
      body.legalName !== undefined ||
      body.status !== undefined,
    { message: "At least one field is required." },
  );

export const staffOnboardingSchema = z
  .object({
    email: z.string().trim().email(),
    legalName: nameSchema,
    scopeType: organisationNodeTypeSchema,
    scopeId: uuidSchema,
    roleTemplateId: z.string().trim().min(1).optional(),
    positionId: uuidSchema.optional(),
    positionTitle: z.string().trim().min(1).max(120).optional(),
    positionResponsibility: z.string().trim().max(400).optional(),
    departmentId: uuidSchema.optional(),
    teamId: uuidSchema.optional(),
    permissionCodes: z.array(z.string().trim().min(1).max(120)).max(100).optional(),
  })
  .strict();

export const departmentCreateSchema = z
  .object({
    name: nameSchema,
    parentDepartmentId: uuidSchema.nullable().optional(),
    scopeType: organisationNodeTypeSchema,
    scopeId: uuidSchema,
  })
  .strict();

export const departmentUpdateSchema = z
  .object({
    name: nameSchema.optional(),
    parentDepartmentId: uuidSchema.nullable().optional(),
    status: statusActiveArchived.optional(),
  })
  .strict();

export const teamCreateSchema = z
  .object({
    departmentId: uuidSchema,
    name: nameSchema,
    scopeType: organisationNodeTypeSchema,
    scopeId: uuidSchema,
  })
  .strict();

export const teamUpdateSchema = z
  .object({
    name: nameSchema.optional(),
    status: statusActiveArchived.optional(),
  })
  .strict();

export const positionCreateSchema = z
  .object({
    name: nameSchema,
    responsibility: z.string().trim().min(1).max(500),
    departmentId: uuidSchema.nullable().optional(),
    scopeType: organisationNodeTypeSchema,
    scopeId: uuidSchema,
  })
  .strict();

export const positionUpdateSchema = z
  .object({
    name: nameSchema.optional(),
    responsibility: z.string().trim().min(1).max(500).optional(),
    status: statusActiveArchived.optional(),
    departmentId: uuidSchema.nullable().optional(),
  })
  .strict();

export const workforceMemberCreateSchema = z
  .object({
    legalName: nameSchema,
    userAccountId: uuidSchema.nullable().optional(),
    status: z.enum(["active", "archived"]).default("active"),
    scopeType: organisationNodeTypeSchema,
    scopeId: uuidSchema,
  })
  .strict();

export const employmentCreateSchema = z
  .object({
    workforceMemberId: uuidSchema,
    status: z.enum(["active", "suspended", "ended"]),
    scopeType: organisationNodeTypeSchema,
    scopeId: uuidSchema,
    evidenceObjectId: uuidSchema.nullable().optional(),
  })
  .strict();

export const employmentUpdateSchema = z
  .object({
    status: z.enum(["active", "suspended", "ended"]),
  })
  .strict();

export const assignmentCreateSchema = z
  .object({
    employmentId: uuidSchema,
    scopeType: organisationNodeTypeSchema,
    scopeId: uuidSchema,
    departmentId: uuidSchema.nullable().optional(),
    teamId: uuidSchema.nullable().optional(),
    positionId: uuidSchema.nullable().optional(),
    status: z.enum(["active", "ended"]).default("active"),
  })
  .strict();

export const assignmentUpdateSchema = z
  .object({
    status: z.enum(["active", "ended"]),
  })
  .strict();

export const assignmentReplaceSchema = z
  .object({
    scopeType: organisationNodeTypeSchema,
    scopeId: uuidSchema,
    departmentId: uuidSchema.nullable().optional(),
    teamId: uuidSchema.nullable().optional(),
    positionId: uuidSchema.nullable().optional(),
  })
  .strict()
  .refine((value) => Boolean(value.departmentId || value.teamId || value.positionId), {
    message: "Choose a department, team or position",
    path: ["positionId"],
  });

export const workflowTaskCreateSchema = z
  .object({
    title: z.string().trim().min(1).max(500),
    scopeType: organisationNodeTypeSchema,
    scopeId: uuidSchema,
  })
  .strict();

export const workflowDecisionCreateSchema = z
  .object({
    decision: z.enum(["approved", "rejected"]),
    scopeType: organisationNodeTypeSchema,
    scopeId: uuidSchema,
  })
  .strict();

export const workflowEscalationCreateSchema = z
  .object({
    assigneeUserAccountId: uuidSchema,
    scopeType: organisationNodeTypeSchema,
    scopeId: uuidSchema,
  })
  .strict();

export const workflowDelegationCreateSchema = z
  .object({
    delegateUserAccountId: uuidSchema,
    permissionId: uuidSchema,
    scopeType: organisationNodeTypeSchema,
    scopeId: uuidSchema,
    status: z.enum(["active", "revoked"]).default("active"),
  })
  .strict();

export const evidenceObjectCreateSchema = z
  .object({
    storageProvider: z.string().trim().min(1).max(100).default("cloudflare_r2"),
    bucket: z.string().trim().min(1).max(200),
    objectKey: z.string().trim().min(1).max(1000),
    checksumSha256: z.string().trim().min(1).max(200).nullable().optional(),
    byteSize: z.number().int().nonnegative().nullable().optional(),
    contentType: z.string().trim().min(1).max(200).nullable().optional(),
    scopeType: organisationNodeTypeSchema,
    scopeId: uuidSchema,
  })
  .strict();

export const evidenceAnnotationCreateSchema = z
  .object({ note: z.string().trim().min(1).max(4000) })
  .strict();

const evidenceFileName = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9._-]+$/, "File name must be a safe basename");

export const evidenceUploadIntentSchema = z
  .object({
    scopeType: organisationNodeTypeSchema,
    scopeId: uuidSchema,
    fileName: evidenceFileName,
    contentType: z.string().trim().min(1).max(200),
    byteSize: z
      .number()
      .int()
      .positive()
      .max(25 * 1024 * 1024),
    checksumSha256: z.string().trim().min(1).max(200),
  })
  .strict();

export const businessLifecycleTargetStatusSchema = z.enum([
  "active",
  "suspended",
  "archived",
]);

export const businessLifecycleStatusSchema = z
  .object({
    status: businessLifecycleTargetStatusSchema,
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export const businessLifecyclePreviewQuerySchema = z
  .object({
    targetStatus: businessLifecycleTargetStatusSchema,
  })
  .strict();

export const tenantLifecycleTargetStatusSchema = z.enum(["active", "suspended"]);

export const tenantLifecycleStatusSchema = z
  .object({
    status: tenantLifecycleTargetStatusSchema,
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export const tenantLifecyclePreviewQuerySchema = z
  .object({
    targetStatus: tenantLifecycleTargetStatusSchema,
  })
  .strict();
