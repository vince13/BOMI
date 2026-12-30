import { z } from "zod";

const uuid = z.string().uuid();
const nodeType = z.enum(["legal_entity", "business", "brand", "branch", "location"]);
const name = z.string().trim().min(1).max(200);
const amount = z
  .string()
  .regex(/^(0|[1-9][0-9]{0,15})(\.[0-9]{1,4})?$/)
  .max(21);
const positiveAmount = amount.refine((v) => Number(v) > 0);
const currency = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{3}$/)
  .toUpperCase();
const scope = { scopeType: nodeType, scopeId: uuid };

export const financeLedgerAccountSchema = z
  .object({
    name,
    code: z.string().trim().min(1).max(100),
    accountType: z.enum(["asset", "liability", "equity", "income", "expense"]),
    ...scope,
  })
  .strict();
export const financeJournalLineSchema = z
  .object({ accountId: uuid, debit: amount, credit: amount })
  .strict();
export const postFinanceJournalSchema = z
  .object({ ...scope, currencyCode: currency, lines: z.array(financeJournalLineSchema).min(2) })
  .strict();
export const financeInvoiceSchema = z
  .object({
    amount: positiveAmount,
    currencyCode: currency,
    description: name,
    evidenceObjectId: uuid.nullable().optional(),
    ...scope,
  })
  .strict();

export const financePaymentSchema = z
  .object({
    amount: positiveAmount,
    currencyCode: currency,
    description: name,
    invoiceId: uuid.nullable().optional(),
    evidenceObjectId: uuid.nullable().optional(),
    ...scope,
  })
  .strict();

export const inventoryCountSchema = z
  .object({
    itemId: uuid,
    locationId: uuid,
    countedQuantity: amount.refine((v) => Number(v) >= 0),
    reason: name,
    ...scope,
  })
  .strict();

export const procurementInvoiceMatchSchema = z
  .object({
    receiptId: uuid,
    invoiceId: uuid,
    ...scope,
  })
  .strict();
const optionalSupplierLine = (max: number) =>
  z.union([z.string().trim().min(1).max(max), z.literal("")]).optional();

const optionalSupplierEmail = z
  .union([z.string().trim().email().max(200), z.literal("")])
  .optional();

export const procurementSupplierSchema = z
  .object({
    name,
    address: optionalSupplierLine(1000),
    phone: optionalSupplierLine(50),
    email: optionalSupplierEmail,
    accountNumber: optionalSupplierLine(100),
    bank: optionalSupplierLine(200),
    ...scope,
  })
  .strict();

export const procurementSupplierUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(200).optional(),
    address: z.union([z.string().trim().min(1).max(1000), z.literal(""), z.null()]).optional(),
    phone: z.union([z.string().trim().min(1).max(50), z.literal(""), z.null()]).optional(),
    email: z.union([z.string().trim().email().max(200), z.literal(""), z.null()]).optional(),
    accountNumber: z.union([z.string().trim().min(1).max(100), z.literal(""), z.null()]).optional(),
    bank: z.union([z.string().trim().min(1).max(200), z.literal(""), z.null()]).optional(),
  })
  .strict()
  .refine(
    (body) =>
      body.name !== undefined ||
      body.address !== undefined ||
      body.phone !== undefined ||
      body.email !== undefined ||
      body.accountNumber !== undefined ||
      body.bank !== undefined,
    { message: "Provide at least one field to update." },
  );
export const procurementRequisitionSchema = z
  .object({ itemId: uuid, quantity: positiveAmount, description: name, ...scope })
  .strict();
export const procurementOrderSchema = z
  .object({
    requisitionId: uuid,
    supplierId: uuid,
    itemId: uuid,
    quantity: positiveAmount,
    ...scope,
  })
  .strict();
export const goodsReceiptSchema = z.object({ orderId: uuid, locationId: uuid }).strict();
export const inventoryItemSchema = z
  .object({
    name,
    sku: z.string().trim().min(1).max(40).optional(),
    ...scope,
  })
  .strict();
export const inventoryItemUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    sku: z.union([z.string().trim().min(1).max(40), z.null()]).optional(),
  })
  .strict()
  .refine((value) => value.name !== undefined || value.sku !== undefined, {
    message: "At least one field is required",
  });
export const inventoryLocationSchema = z.object({ name, ...scope }).strict();
export const inventoryLocationUpdateSchema = z.object({ name }).strict();
export const stockMovementSchema = z
  .object({
    ...scope,
    itemId: uuid,
    kind: z.enum(["transfer", "issue", "adjustment"]),
    quantity: positiveAmount,
    sourceLocationId: uuid.nullable().optional(),
    destinationLocationId: uuid.nullable().optional(),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();
export const assetSchema = z
  .object({
    name,
    ...scope,
    costJournalId: uuid.nullable().optional(),
    evidenceObjectId: uuid.nullable().optional(),
  })
  .strict();
export const fbProductSchema = z
  .object({ name, inventoryItemId: uuid.nullable().optional(), ...scope })
  .strict();
export const fbRecipeLineSchema = z
  .object({ productId: uuid, itemId: uuid, quantity: positiveAmount, ...scope })
  .strict();
export const fbMenuSchema = z.object({ name, ...scope }).strict();
export const fbMenuProductSchema = z.object({ menuId: uuid, productId: uuid, ...scope }).strict();
export const fbServiceLineSchema = z
  .object({
    orderId: uuid,
    productId: uuid,
    quantity: positiveAmount,
    ...scope,
  })
  .strict();
export const fbDispatchSchema = z
  .object({
    orderId: uuid,
    description: name,
    ...scope,
  })
  .strict();

export const fbReturnSchema = z
  .object({
    orderId: uuid,
    reason: name,
    ...scope,
  })
  .strict();

export const fbServiceOrderSchema = z
  .object({
    description: name,
    amount: positiveAmount,
    currencyCode: currency,
    ...scope,
    evidenceObjectId: uuid.nullable().optional(),
  })
  .strict();
export const fbProductionSchema = z
  .object({ productId: uuid, locationId: uuid, yieldQuantity: positiveAmount })
  .strict();
export const fbWasteSchema = z
  .object({ ...scope, itemId: uuid, locationId: uuid, quantity: positiveAmount, reason: name })
  .strict();
export const fbSettlementSchema = z
  .object({
    orderId: uuid,
    currencyCode: currency,
    lines: z.array(financeJournalLineSchema).min(2),
  })
  .strict();
