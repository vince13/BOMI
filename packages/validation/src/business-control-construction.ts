import { z } from "zod";

const uuid = z.string().uuid();
const nodeType = z.enum(["legal_entity", "business", "brand", "branch", "location"]);
const name = z.string().trim().min(1).max(200);
const scope = { scopeType: nodeType, scopeId: uuid };
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const consProjectSchema = z
  .object({
    projectCode: z.string().trim().min(1).max(50),
    name,
    clientLabel: name,
    projectType: name,
    contractType: z.string().trim().max(200).optional(),
    locationNote: z.string().trim().max(500).optional(),
    description: z.string().trim().max(2000).optional(),
    proposedStartOn: isoDate.optional(),
    proposedEndOn: isoDate.optional(),
    ...scope,
  })
  .strict();

export const consSiteSchema = z
  .object({
    projectId: uuid,
    siteCode: z.string().trim().min(1).max(50),
    name,
    accessNote: z.string().trim().max(500).optional(),
    ...scope,
  })
  .strict();

export const consProgressReportSchema = z
  .object({
    activityId: uuid,
    reportedOn: isoDate,
    quantity: z.coerce.number().min(0),
    percentage: z.coerce.number().min(0).max(100),
    method: z.enum(["quantity", "percentage", "milestone"]),
    evidenceObjectId: uuid.optional(),
    note: z.string().trim().max(2000).optional(),
  })
  .strict();

export const consProgressVerificationSchema = z
  .object({
    reportId: uuid,
    outcome: z.enum(["accepted", "accepted_with_observations", "rejected"]),
    quantity: z.coerce.number().min(0),
    percentage: z.coerce.number().min(0).max(100),
    evidenceObjectId: uuid.optional(),
    note: z.string().trim().max(2000).optional(),
  })
  .strict();

export const consDelaySchema = z
  .object({
    activityId: uuid,
    reportedOn: isoDate,
    cause: name,
    responsiblePartyLabel: z.string().trim().max(200).optional(),
    durationDays: z.coerce.number().int().positive(),
    scheduleImpactDays: z.coerce.number().int().min(0),
    mitigation: z.string().trim().max(2000).optional(),
    evidenceObjectId: uuid.optional(),
    ...scope,
  })
  .strict();

export const consWbsNodeSchema = z
  .object({
    projectId: uuid,
    code: z.string().trim().min(1).max(50),
    name,
    parentId: uuid.optional(),
    ...scope,
  })
  .strict();

export const consWorkPackageSchema = z
  .object({
    projectId: uuid,
    wbsNodeId: uuid,
    code: z.string().trim().min(1).max(50),
    name,
    responsiblePartyLabel: z.string().trim().max(200).optional(),
    plannedStartOn: isoDate.optional(),
    plannedEndOn: isoDate.optional(),
    ...scope,
  })
  .strict();

export const consBoqVersionSchema = z
  .object({
    projectId: uuid,
    versionNumber: z.coerce.number().int().positive(),
    title: name,
    supersedesId: uuid.optional(),
    ...scope,
  })
  .strict();

export const consBoqLineSchema = z
  .object({
    boqVersionId: uuid,
    lineNumber: z.coerce.number().int().positive(),
    description: name,
    unit: z.string().trim().min(1).max(50),
    quantity: z.coerce.number().positive(),
    unitRate: z.coerce.number().min(0),
    wbsNodeId: uuid.optional(),
    activityId: uuid.optional(),
    ...scope,
  })
  .strict();

export const consProjectBudgetSchema = z
  .object({
    projectId: uuid,
    versionNumber: z.coerce.number().int().positive(),
    currencyCode: z.string().trim().length(3),
    financeBudgetId: uuid.optional(),
    supersedesId: uuid.optional(),
    ...scope,
  })
  .strict();

export const consProjectBudgetLineSchema = z
  .object({
    projectBudgetId: uuid,
    lineNumber: z.coerce.number().int().positive(),
    description: name,
    amount: z.coerce.number().min(0),
    boqLineId: uuid.optional(),
    ...scope,
  })
  .strict();

export const consActivitySchema = z
  .object({
    workPackageId: uuid,
    code: z.string().trim().min(1).max(50),
    name,
    plannedStartOn: isoDate,
    plannedEndOn: isoDate,
    durationDays: z.coerce.number().int().positive(),
    method: z.enum(["quantity", "percentage", "milestone"]),
    acceptanceCriteria: name,
    isMilestone: z.coerce.boolean().optional(),
    ...scope,
  })
  .strict();