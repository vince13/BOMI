import { z } from "zod";
import { scopeTypeSchema, uuidSchema } from "./core-api";

// BOMI-IMPL-017 WP02 strict onboarding validation. .strict() rejects unknown keys.
// NO client injection: no tenantId, actor, owner, submitted_by, provisioned_by, approved_by, reviewer, role, permission, status, revision-setting, canonical writes.
const jsonObjectSchema = z.record(z.unknown());
const sourceTextSchema = z.string().trim().min(1).max(200);
const optionalTextSchema = z.string().trim().max(4000);

export const onboardingScopeTypeSchema = scopeTypeSchema;

export const onboardingSessionCreateSchema = z
  .object({
    scopeType: onboardingScopeTypeSchema.default("tenant"),
    scopeId: uuidSchema.nullable().optional(),
    organisationId: uuidSchema.nullable().optional(),
    draftContent: jsonObjectSchema.optional(),
  })
  .strict()
  .refine((v) => v.scopeType === "tenant" || Boolean(v.scopeId), {
    message: "scopeId required unless scopeType=tenant",
    path: ["scopeId"],
  })
  .refine((v) => v.scopeType !== "tenant" || v.scopeId == null, {
    message: "tenant scope requires scopeId=null",
    path: ["scopeId"],
  });

export const onboardingDraftUpdateSchema = z
  .object({
    draftContent: jsonObjectSchema,
    expectedRevision: z.number().int().min(1),
    scopeType: onboardingScopeTypeSchema.optional(),
    scopeId: uuidSchema.nullable().optional(),
  })
  .strict();

export const onboardingSaveDraftSchema = z
  .object({
    draftContent: jsonObjectSchema.optional(),
    expectedRevision: z.coerce.number().int().min(1),
  })
  .strict();

export const onboardingSubmitSchema = z
  .object({
    expectedRevision: z.coerce.number().int().min(1),
  })
  .strict();

// Draft revision management. kind/status/submitted_* NOT accepted; submitted snapshots only via POST :id/submit (bomi.onboarding_submit_revision).
export const onboardingRevisionCreateSchema = z
  .object({
    content: jsonObjectSchema.optional(),
  })
  .strict();

export const onboardingRevisionUpdateSchema = z
  .object({
    content: jsonObjectSchema,
  })
  .strict();

export const onboardingSourceCreateSchema = z
  .object({
    sourceType: sourceTextSchema,
    sourceScope: optionalTextSchema.nullable().optional(),
    sourceReference: optionalTextSchema.nullable().optional(),
    sourceSupplier: optionalTextSchema.nullable().optional(),
    revisionId: uuidSchema.nullable().optional(),
    evidenceObjectId: uuidSchema.nullable().optional(),
  })
  .strict();

export const onboardingReferenceTypeSchema = z.enum([
  "organisation",
  "tenant",
  "legal_entity",
  "business",
  "brand",
  "branch",
  "location",
]);

export const onboardingReferenceStateSchema = z.enum(["resolved", "unresolved", "unknown"]);

// References existing canonical records only. NO canonical create; no hidden POST organisation/location. Unresolved represented. No duplicate.
export const onboardingReferenceCreateSchema = z
  .object({
    referenceType: onboardingReferenceTypeSchema,
    referenceId: uuidSchema.nullable().optional(),
    referenceState: onboardingReferenceStateSchema.default("resolved"),
    unresolvedDetail: optionalTextSchema.nullable().optional(),
  })
  .strict()
  .refine((v) => v.referenceState !== "resolved" || Boolean(v.referenceId), {
    message: "referenceId required when resolved",
    path: ["referenceId"],
  })
  .refine((v) => v.referenceState === "resolved" || v.referenceId == null, {
    message: "unresolved/unknown reference must not set referenceId",
    path: ["referenceId"],
  });

export const onboardingReviewDecisionSchema = z.enum([
  "approve",
  "reject",
  "request-clarification",
]);

// no-self + reviewer authority server-side; reviewer NOT accepted from client.
export const onboardingReviewCreateSchema = z
  .object({
    revisionId: uuidSchema,
    decision: onboardingReviewDecisionSchema,
    reason: z.string().trim().max(4000).optional(),
  })
  .strict()
  .refine((v) => v.decision === "approve" || Boolean(v.reason && v.reason.length > 0), {
    message: "reason required for reject + request-clarification",
    path: ["reason"],
  });

export const onboardingReviewActionSchema = z
  .object({
    revisionId: uuidSchema,
    reason: z.string().trim().max(4000).optional(),
  })
  .strict();

export type OnboardingReviewActionInput = z.infer<typeof onboardingReviewActionSchema>;

export const onboardingTransitionSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    status: z.enum([
      "in_progress","saved","under_validation","verified","reviewed","approved","rejected","clarification_required","withdrawn","archived",
    ]),
  })
  .strict();

export type OnboardingTransitionInput = z.infer<typeof onboardingTransitionSchema>;

export const onboardingActivateSchema = z
  .object({
    expectedRevision: z.coerce.number().int().min(1),
  })
  .strict();

export type OnboardingActivateInput = z.infer<typeof onboardingActivateSchema>;

const optionalContactField = z.string().trim().max(500).optional();

export const onboardingOwnerTransferSchema = z
  .object({
    newOwnerUserAccountId: uuidSchema,
    reason: z.string().trim().min(1).max(2000),
    expectedRevision: z.number().int().min(1),
    ownerContact: z
      .object({
        name: optionalContactField,
        email: optionalContactField,
        phone: optionalContactField,
        note: z.string().trim().max(4000).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export type OnboardingOwnerTransferInput = z.infer<typeof onboardingOwnerTransferSchema>;

export type OnboardingSessionCreateInput = z.infer<typeof onboardingSessionCreateSchema>;
export type OnboardingDraftUpdateInput = z.infer<typeof onboardingDraftUpdateSchema>;
export type OnboardingSubmitInput = z.infer<typeof onboardingSubmitSchema>;
export type OnboardingSourceCreateInput = z.infer<typeof onboardingSourceCreateSchema>;
export type OnboardingReferenceCreateInput = z.infer<typeof onboardingReferenceCreateSchema>;
export type OnboardingReviewCreateInput = z.infer<typeof onboardingReviewCreateSchema>;
