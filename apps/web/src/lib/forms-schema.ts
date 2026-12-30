import {
  dailyExpenseBreakdownLineTotal,
  dailyExpenseBreakdownRows,
  dailyExpenseBreakdownSum,
  dailyExpenseParentLineTotal,
  dailyExpenseRowInItemizedMode,
  dailyExpenseRowIsPaid,
  dailyExpenseRowPaidLabel,
  dailyExpenseRowValidationIssues,
  DAILY_EXPENSE_BREAKDOWN_KEY,
  normalizeDailyExpenseItems,
  normalizeDailyExpenseParentRow,
} from "@bomi/validation";
export {
  dailyExpenseBreakdownLineTotal,
  dailyExpenseBreakdownRows,
  dailyExpenseBreakdownSum,
  dailyExpenseParentLineTotal,
  dailyExpenseRowInItemizedMode,
  dailyExpenseRowValidationIssues,
  DAILY_EXPENSE_BREAKDOWN_KEY,
  normalizeDailyExpenseItems,
  normalizeDailyExpenseParentRow,
  dailyExpenseRowIsPaid,
};

export type FormFieldType =
  "text" | "textarea" | "date" | "number" | "money" | "select" | "signature";

export interface FormField {
  key: string;
  label: string;
  type?: FormFieldType;
  required?: boolean;
  options?: string[];
  help?: string;
}

export interface FormSection {
  key: string;
  title: string;
  type?: "line_items";
  fields?: FormField[];
  columns?: FormField[];
}

export interface FormSchema {
  sections: FormSection[];
}

export type FormData = Record<string, unknown>;

export interface FormTotals {
  subtotal?: number;
  tax?: number;
  total?: number;
  currency?: string;
}

const fieldTypes = new Set<FormFieldType>([
  "text",
  "textarea",
  "date",
  "number",
  "money",
  "select",
  "signature",
]);

function readField(raw: unknown): FormField | null {
  if (typeof raw !== "object" || raw === null) return null;
  const source = raw as Record<string, unknown>;
  const key = typeof source.key === "string" ? source.key.trim() : "";
  const label = typeof source.label === "string" ? source.label.trim() : "";
  if (!key || !label) return null;
  const type =
    typeof source.type === "string" && fieldTypes.has(source.type as FormFieldType)
      ? (source.type as FormFieldType)
      : "text";
  const options = Array.isArray(source.options)
    ? source.options.filter((o): o is string => typeof o === "string")
    : undefined;
  return {
    key,
    label,
    type,
    required: source.required === true,
    options: options && options.length > 0 ? options : undefined,
    help: typeof source.help === "string" ? source.help : undefined,
  };
}

/** Defensive parse: unknown template JSON must never crash a page. */
export function parseFormSchema(raw: unknown): FormSchema {
  if (typeof raw !== "object" || raw === null) return { sections: [] };
  const sections = (raw as { sections?: unknown }).sections;
  if (!Array.isArray(sections)) return { sections: [] };
  const parsed: FormSection[] = [];
  for (const item of sections) {
    if (typeof item !== "object" || item === null) continue;
    const source = item as Record<string, unknown>;
    const key = typeof source.key === "string" ? source.key.trim() : "";
    const title = typeof source.title === "string" ? source.title.trim() : "";
    if (!key || !title) continue;
    if (source.type === "line_items") {
      const columns = Array.isArray(source.columns)
        ? source.columns.map(readField).filter((f): f is FormField => f !== null)
        : [];
      if (columns.length > 0) parsed.push({ key, title, type: "line_items", columns });
      continue;
    }
    const fields = Array.isArray(source.fields)
      ? source.fields.map(readField).filter((f): f is FormField => f !== null)
      : [];
    parsed.push({ key, title, fields });
  }
  return { sections: parsed };
}

export function isLineItems(section: FormSection): section is FormSection & {
  type: "line_items";
  columns: FormField[];
} {
  return section.type === "line_items" && Array.isArray(section.columns);
}

export function moneyValue(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[,\s]/g, "");
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

export function lineRows(data: FormData, sectionKey: string): FormData[] {
  const raw = data[sectionKey];
  if (!Array.isArray(raw)) return [];
  return raw.map((row) => (typeof row === "object" && row !== null ? (row as FormData) : {}));
}

/** Keep line totals consistent when qty × unit cost are present. */
export function recalcLineItems(
  section: FormSection & { columns: FormField[] },
  rows: FormData[],
): FormData[] {
  const keys = new Set(section.columns.map((c) => c.key));
  if (!keys.has("lineTotal")) return rows;
  return rows.map((row) => {
    const qty = moneyValue(row.qty);
    const unitCost = moneyValue(row.unitCost);
    if (qty === null || unitCost === null) return row;
    const lineTotal = Math.round(qty * unitCost * 100) / 100;
    return { ...row, lineTotal: lineTotal.toFixed(2) };
  });
}

/** Derive the canonical numeric totals that the API stores beside the form. */
export function deriveTotals(schema: FormSchema, data: FormData): FormTotals {
  const totals: FormTotals = {};
  const subtotal = moneyValue(data.subtotal);
  const tax = moneyValue(data.tax);
  const delivery = moneyValue(data.delivery);
  const explicitTotal = moneyValue(data.total);
  if (subtotal !== null) totals.subtotal = subtotal;
  if (tax !== null) totals.tax = tax;
  if (explicitTotal !== null) totals.total = explicitTotal;
  else if (subtotal !== null)
    totals.total = Math.round((subtotal + (tax ?? 0) + (delivery ?? 0)) * 100) / 100;
  if (typeof data.currency === "string" && data.currency.trim())
    totals.currency = data.currency.trim();
  if (schema.sections.length === 0) return {};
  return totals;
}

/** Sum line items into a subtotal when the schema exposes one. */
export function sumLineTotals(
  schema: FormSchema,
  data: FormData,
  sectionKey: string,
): number | null {
  const section = schema.sections.find((s) => s.key === sectionKey);
  if (!section || !isLineItems(section)) return null;
  const rows = lineRows(data, sectionKey);
  if (rows.length === 0) return null;
  let sum = 0;
  for (const row of rows) {
    const value = moneyValue(row.lineTotal) ?? moneyValue(row.amount);
    if (value !== null) sum += value;
  }
  return Math.round(sum * 100) / 100;
}

export interface DailyExpenseColumn {
  key: string;
  label: string;
  type: FormFieldType;
}

export const DAILY_EXPENSE_TEMPLATE_CODE = "daily_expense";

export type ExpenseVendorMode = "single" | "per_line";

export interface ExpenseVendor {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  accountNumber: string | null;
  bank: string | null;
  linkedProcurementSupplierId?: string | null;
  promotedProcurementScopeType?: string | null;
  promotedProcurementScopeId?: string | null;
  linkedSupplierName?: string | null;
}

export type VendorProcurementPromotionScope = {
  scopeType: string;
  scopeId: string;
  label: string;
};

export function expenseVendorMode(data: FormData): ExpenseVendorMode {
  return data.vendorMode === "per_line" ? "per_line" : "single";
}
export const DAILY_EXPENSE_DEFAULT_COLUMNS: DailyExpenseColumn[] = [
  { key: "description", label: "Item description", type: "text" },
  { key: "unitPrice", label: "Unit price", type: "money" },
  { key: "quantity", label: "Quantity purchased", type: "number" },
  { key: "lineTotal", label: "Sub total", type: "money" },
  { key: "transactionNumber", label: "Transaction number", type: "text" },
  { key: "paid", label: "Paid", type: "text" },
];

const DAILY_EXPENSE_TRANSACTION_COLUMN: DailyExpenseColumn = {
  key: "transactionNumber",
  label: "Transaction number",
  type: "text",
};

function withDailyExpenseTransactionColumn(columns: DailyExpenseColumn[]): DailyExpenseColumn[] {
  if (columns.some((column) => column.key === "transactionNumber")) return columns;
  const paidIndex = columns.findIndex((column) => column.key === "paid");
  if (paidIndex < 0) return columns;
  return [
    ...columns.slice(0, paidIndex),
    DAILY_EXPENSE_TRANSACTION_COLUMN,
    ...columns.slice(paidIndex),
  ];
}

export function dailyExpenseColumns(schema: FormSchema, data: FormData): DailyExpenseColumn[] {
  const raw = data.__columns;
  if (Array.isArray(raw) && raw.length > 0) {
    const parsed = raw
      .map((item) => {
        if (typeof item !== "object" || item === null) return null;
        const source = item as Record<string, unknown>;
        const key = typeof source.key === "string" ? source.key.trim() : "";
        const label = typeof source.label === "string" ? source.label.trim() : "";
        if (!key || !label) return null;
        return { key, label, type: "text" as FormFieldType };
      })
      .filter((item): item is DailyExpenseColumn => item !== null);
    if (parsed.length > 0) return withDailyExpenseTransactionColumn(parsed);
  }
  const section = schema.sections.find((item) => item.type === "line_items");
  if (section?.columns?.length) {
    return withDailyExpenseTransactionColumn(
      section.columns.map((column) => ({
        key: column.key,
        label: column.label,
        type: column.type ?? "text",
      })),
    );
  }
  return DAILY_EXPENSE_DEFAULT_COLUMNS;
}

export function dailyLineTotal(row: FormData): number | null {
  const record = row as Record<string, unknown>;
  const fromParent = dailyExpenseParentLineTotal(record);
  if (fromParent !== null) return fromParent;
  const unitPrice = moneyValue(row.unitPrice);
  const quantity = moneyValue(row.quantity);
  if (unitPrice === null || quantity === null) return null;
  return Math.round(unitPrice * quantity * 100) / 100;
}

export function dailyExpenseTotal(data: FormData): number {
  return (
    Math.round(
      lineRows(data, "items").reduce((sum, row) => sum + (dailyLineTotal(row) ?? 0), 0) * 100,
    ) / 100
  );
}

export function isDailyExpenseRowPaid(row: FormData): boolean {
  return dailyExpenseRowIsPaid(row as Record<string, unknown>);
}

export function dailyExpenseRowPaidDisplay(row: FormData): string {
  return dailyExpenseRowPaidLabel(row as Record<string, unknown>);
}

export function formDecisionLabel(form: {
  status: string;
  submitted_at: string | null;
  reviewed_at: string | null;
}): string {
  if (form.reviewed_at) return statusLabel(form.status);
  if (!form.submitted_at || form.status === "draft" || form.status === "clarification_required") {
    return form.status === "clarification_required"
      ? "Returned for clarification"
      : "Not submitted";
  }
  return "Awaiting review";
}

export function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    draft: "Draft",
    submitted: "Submitted",
    under_review: "Under review",
    approved: "Approved",
    approved_pending_posting: "Approved — posting pending",
    posting_in_progress: "Posting in progress",
    posted: "Posted to operations",
    posting_failed: "Posting failed",
    rejected: "Rejected",
    clarification_required: "Clarification required",
    void: "Void",
  };
  return labels[status] ?? status;
}

export function statusTone(status: string): "info" | "warn" | "success" {
  if (status === "approved" || status === "posted") return "success";
  if (status === "posting_failed" || status === "rejected" || status === "void") return "warn";
  if (status === "approved_pending_posting") return "info";
  return "info";
}

export const CANONICAL_POSTING_TEMPLATE_CODES = new Set([
  "purchase_order",
  "goods_received_note",
  "supplier_invoice_control",
  "payment_voucher",
  "petty_cash",
]);

export interface FormRow {
  id: string;
  tenant_id: string;
  template_code: string;
  template_version: number;
  scope_type: string;
  scope_id: string | null;
  status: string;
  revision: number;
  data: FormData;
  subtotal: string | null;
  tax: string | null;
  total: string | null;
  currency: string | null;
  submitter_name: string | null;
  submitter_phone: string | null;
  submitted_by: string | null;
  submitted_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_reason: string | null;
  channel: string;
  void_reason: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  creator_name?: string | null;
  creator_email?: string | null;
  creator_position?: string | null;
  creator_department?: string | null;
  /** True when the signed-in user has read-only team share on this instance. */
  shared_with_actor?: boolean;
  [key: string]: unknown;
}

export interface FormTemplateRow {
  id: string;
  code: string;
  version: number;
  title: string;
  industry: string | null;
  status: string;
  schema: unknown;
  print_layout: unknown;
  created_at: string;
}
