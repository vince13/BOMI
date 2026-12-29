import { DAILY_EXPENSE_DESCRIPTION_MAX_WORDS, wordCount } from "./form-display";
import { dailyExpenseRowIsPaid } from "@bomi/validation/daily-expense-row";
import {
  DAILY_EXPENSE_TEMPLATE_CODE,
  dailyExpenseTotal,
  expenseVendorMode,
  isLineItems,
  lineRows,
  moneyValue,
  type FormData,
  type FormSchema,
} from "./forms-schema";

function filled(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "boolean") return true;
  return String(value).trim() !== "";
}

function dailyExpenseGaps(data: FormData): string[] {
  const gaps: string[] = [];
  if (!filled(data.purchaseDate)) gaps.push("Purchase date");
  const vendorMode = expenseVendorMode(data);
  if (vendorMode === "single") {
    const vendor =
      (typeof data.shopName === "string" && data.shopName.trim()) ||
      (typeof data.vendorName === "string" && data.vendorName.trim()) ||
      "";
    if (!vendor) gaps.push("Vendor / shop name");
    const address =
      (typeof data.shopAddress === "string" && data.shopAddress.trim()) ||
      (typeof data.vendorAddress === "string" && data.vendorAddress.trim()) ||
      "";
    if (!address) gaps.push("Vendor address");
    if (!filled(data.vendorPhone)) gaps.push("Vendor phone");
  }
  const items = lineRows(data, "items");
  if (items.length === 0) {
    gaps.push("At least one purchased item");
    return gaps;
  }
  items.forEach((item, index) => {
    const label = `Line ${index + 1}`;
    if (!filled(item.description)) gaps.push(`${label}: item description`);
    else if (
      wordCount(String(item.description)) > DAILY_EXPENSE_DESCRIPTION_MAX_WORDS
    ) {
      gaps.push(`${label}: description (max ${DAILY_EXPENSE_DESCRIPTION_MAX_WORDS} words)`);
    }
    const quantity = moneyValue(item.quantity);
    if (quantity === null || quantity <= 0) gaps.push(`${label}: quantity above zero`);
    const unitPrice = moneyValue(item.unitPrice);
    if (unitPrice === null || unitPrice < 0) gaps.push(`${label}: unit price`);
    if (vendorMode === "per_line") {
      if (!filled(item.vendorName)) gaps.push(`${label}: vendor`);
      if (!filled(item.vendorAddress)) gaps.push(`${label}: vendor address`);
      if (!filled(item.vendorPhone)) gaps.push(`${label}: vendor phone`);
    }
    if (dailyExpenseRowIsPaid(item as Record<string, unknown>)) {
      if (!filled(item.transactionNumber)) gaps.push(`${label}: transaction number`);
    }
  });
  const computed = dailyExpenseTotal(data);
  if (!Number.isFinite(computed) || computed < 0) {
    gaps.push("Item amounts");
  }
  return gaps;
}

/** Required fields for a line before it may be marked paid (stricter than submit for that row). */
export function dailyExpenseMarkPaidGaps(
  data: FormData,
  row: FormData,
  lineIndex: number,
): string[] {
  const gaps: string[] = [];
  const label = `Line ${lineIndex + 1}`;
  const vendorMode = expenseVendorMode(data);
  if (!filled(row.description)) gaps.push(`${label}: item description`);
  else if (wordCount(String(row.description)) > DAILY_EXPENSE_DESCRIPTION_MAX_WORDS) {
    gaps.push(`${label}: description (max ${DAILY_EXPENSE_DESCRIPTION_MAX_WORDS} words)`);
  }
  const quantity = moneyValue(row.quantity);
  if (quantity === null || quantity <= 0) gaps.push(`${label}: quantity above zero`);
  const unitPrice = moneyValue(row.unitPrice);
  if (unitPrice === null || unitPrice < 0) gaps.push(`${label}: unit price`);
  if (vendorMode === "per_line") {
    if (!filled(row.vendorName)) gaps.push(`${label}: vendor`);
    if (!filled(row.vendorAddress)) gaps.push(`${label}: vendor address`);
    if (!filled(row.vendorPhone)) gaps.push(`${label}: vendor phone`);
  } else {
    const vendor =
      (typeof data.shopName === "string" && data.shopName.trim()) ||
      (typeof data.vendorName === "string" && data.vendorName.trim()) ||
      "";
    if (!vendor) gaps.push("Vendor / shop name (one vendor for this form)");
    const address =
      (typeof data.shopAddress === "string" && data.shopAddress.trim()) ||
      (typeof data.vendorAddress === "string" && data.vendorAddress.trim()) ||
      "";
    if (!address) gaps.push("Vendor address");
    if (!filled(data.vendorPhone)) gaps.push("Vendor phone");
  }
  if (!filled(row.transactionNumber)) gaps.push(`${label}: transaction number`);
  return gaps;
}

export function formSubmitGaps(templateCode: string, schema: FormSchema, data: FormData): string[] {
  if (templateCode === DAILY_EXPENSE_TEMPLATE_CODE) return dailyExpenseGaps(data);

  const gaps: string[] = [];
  for (const section of schema.sections) {
    if (isLineItems(section)) {
      const rows = lineRows(data, section.key);
      const requiredColumns = section.columns.filter((column) => column.required);
      if (requiredColumns.length > 0 && rows.length === 0) {
        gaps.push(`${section.title}: add at least one line`);
        continue;
      }
      rows.forEach((row, index) => {
        for (const column of requiredColumns) {
          if (!filled(row[column.key])) {
            gaps.push(`${section.title} line ${index + 1}: ${column.label}`);
          }
        }
      });
      continue;
    }
    for (const field of section.fields ?? []) {
      if (field.required && !filled(data[field.key])) gaps.push(field.label);
    }
  }
  return gaps;
}

export function formIsReadyToSubmit(
  templateCode: string,
  schema: FormSchema,
  data: FormData,
): boolean {
  return formSubmitGaps(templateCode, schema, data).length === 0;
}
