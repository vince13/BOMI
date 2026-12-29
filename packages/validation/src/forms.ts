import { z } from "zod";
import { scopeTypeSchema, uuidSchema } from "./core-api";

const dataSchema = z.record(z.unknown());
const totalsSchema = z
  .object({
    subtotal: z.number().min(0).optional(),
    tax: z.number().min(0).optional(),
    total: z.number().min(0).optional(),
    currency: z.string().trim().min(1).max(8).optional(),
  })
  .strict();

export const formInstanceCreateSchema = z
  .object({
    templateCode: z.string().trim().min(1).max(80),
    templateVersion: z.number().int().min(1).optional(),
    scopeType: scopeTypeSchema,
    scopeId: uuidSchema.nullable(),
    data: dataSchema.default({}),
    totals: totalsSchema.optional(),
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

export const formDraftUpdateSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    data: dataSchema,
    totals: totalsSchema.optional(),
  })
  .strict();

export const formSubmitSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
  })
  .strict();

export const formReviewDecisionSchema = z.enum(["approve", "reject", "request-clarification"]);

export const formReviewSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    decision: formReviewDecisionSchema,
    reason: z.string().trim().max(4000).optional(),
  })
  .strict()
  .refine((v) => v.decision === "approve" || Boolean(v.reason && v.reason.length > 0), {
    message: "reason required for reject + request-clarification",
    path: ["reason"],
  });

export const formVoidSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    reason: z.string().trim().min(1).max(4000),
  })
  .strict();

export const formShareSchema = z
  .object({
    expiresInDays: z.number().int().min(1).max(30).default(7),
  })
  .strict();

export const formPublicSubmitSchema = z
  .object({
    data: dataSchema,
    submitterName: z.string().trim().min(1).max(200),
    submitterPhone: z.string().trim().max(50).optional(),
  })
  .strict();

export const expenseVendorCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    address: z.string().trim().min(1).max(1000),
    phone: z.string().trim().min(1).max(50),
    accountNumber: z.string().trim().min(1).max(100).optional(),
    bank: z.string().trim().min(1).max(200).optional(),
  })
  .strict();

export const dailyExpenseDateQuerySchema = z
  .object({
    purchaseDate: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
      .refine(
        (value) => {
          const parsed = new Date(`${value}T00:00:00Z`);
          return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
        },
        {
          message: "Use a real calendar date",
        },
      ),
  })
  .strict();

/** Read-only internal viewers. Sharing never grants edit or approval. */
export const formMemberShareSchema = z
  .object({
    userAccountIds: z.array(uuidSchema).min(1).max(50),
  })
  .strict();

export type FormMemberShareInput = z.infer<typeof formMemberShareSchema>;
export type ExpenseVendorCreateInput = z.infer<typeof expenseVendorCreateSchema>;
export type DailyExpenseDateQuery = z.infer<typeof dailyExpenseDateQuerySchema>;

export const formListQuerySchema = z
  .object({
    status: z
      .enum([
        "draft",
        "submitted",
        "under_review",
        "approved",
        "rejected",
        "clarification_required",
        "void",
      ])
      .optional(),
    scopeType: scopeTypeSchema.optional(),
    scopeId: uuidSchema.optional(),
    templateCode: z.string().trim().max(80).optional(),
  })
  .strict();

export type FormListQuery = z.infer<typeof formListQuerySchema>;

export type FormInstanceCreateInput = z.infer<typeof formInstanceCreateSchema>;
export type FormDraftUpdateInput = z.infer<typeof formDraftUpdateSchema>;
export type FormSubmitInput = z.infer<typeof formSubmitSchema>;
export const formReviewActionSchema = z
  .object({
    expectedRevision: z.number().int().min(1),
    reason: z.string().trim().max(4000).optional(),
  })
  .strict();

export type FormReviewActionInput = z.infer<typeof formReviewActionSchema>;

export type FormReviewInput = z.infer<typeof formReviewSchema>;
export type FormVoidInput = z.infer<typeof formVoidSchema>;
export type FormShareInput = z.infer<typeof formShareSchema>;
export type FormPublicSubmitInput = z.infer<typeof formPublicSubmitSchema>;

export const formEvidenceAttachSchema = z
  .object({
    evidenceObjectId: uuidSchema,
    kind: z.enum(["scan", "photo", "pdf", "supporting"]).default("supporting"),
  })
  .strict();

export type FormEvidenceAttachInput = z.infer<typeof formEvidenceAttachSchema>;

/** Daily expense line is paid/locked (boolean flag, common string forms, or paidAt timestamp). */
export function dailyExpenseRowIsPaid(row: Record<string, unknown>): boolean {
  const paid = row.paid;
  if (paid === true || paid === 1) return true;
  if (typeof paid === "string") {
    const normalized = paid.trim().toLowerCase();
    if (normalized === "true" || normalized === "yes" || normalized === "paid" || normalized === "1")
      return true;
    if (
      normalized === "false" ||
      normalized === "no" ||
      normalized === "unpaid" ||
      normalized === "0"
    ) {
      return false;
    }
  }
  const paidAt = row.paidAt;
  if (typeof paidAt === "string" && paidAt.trim()) return true;
  return false;
}

export function dailyExpenseRowPaidLabel(row: Record<string, unknown>): string {
  return dailyExpenseRowIsPaid(row) ? "Paid (locked)" : "Unpaid";
}

export function normalizeDailyExpenseItems(data: Record<string, unknown>): Record<string, unknown> {
  const raw = data.items;
  if (!Array.isArray(raw)) return data;
  const items = raw.map((item) => {
    const row =
      typeof item === "object" && item !== null ? { ...(item as Record<string, unknown>) } : {};
    if (dailyExpenseRowIsPaid(row)) row.paid = true;
    return row;
  });
  return { ...data, items };
}
