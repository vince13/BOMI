import { DAILY_EXPENSE_DESCRIPTION_MAX_WORDS, wordCount } from "./form-display";
import {
  DAILY_EXPENSE_TEMPLATE_CODE,
  dailyExpenseBreakdownRows,
  dailyExpenseRowInItemizedMode,
  dailyExpenseRowIsPaid,
  dailyExpenseRowValidationIssues,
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
    const record = item as Record<string, unknown>;
    const shapeIssues = dailyExpenseRowValidationIssues(record, index);
    if (shapeIssues[0]) {
      gaps.push(shapeIssues[0].message);
      return;
    }
    if (dailyExpenseRowInItemizedMode(record)) {
      const parentDesc = typeof item.description === "string" ? item.description.trim() : "";
      if (
        parentDesc &&
        wordCount(parentDesc) > DAILY_EXPENSE_DESCRIPTION_MAX_WORDS
      ) {
        gaps.push(`${label}: summary (max ${DAILY_EXPENSE_DESCRIPTION_MAX_WORDS} words)`);
      }
      dailyExpenseBreakdownRows(record).forEach((child, childIndex) => {
        const desc = typeof child.description === "string" ? child.description.trim() : "";
        if (wordCount(desc) > DAILY_EXPENSE_DESCRIPTION_MAX_WORDS) {
          gaps.push(
            `${label} item ${childIndex + 1}: description (max ${DAILY_EXPENSE_DESCRIPTION_MAX_WORDS} words)`,
          );
        }
      });
    } else {
      if (wordCount(String(item.description)) > DAILY_EXPENSE_DESCRIPTION_MAX_WORDS) {
        gaps.push(`${label}: description (max ${DAILY_EXPENSE_DESCRIPTION_MAX_WORDS} words)`);
      }
    }
    if (vendorMode === "per_line") {
      if (!filled(item.vendorName)) gaps.push(`${label}: vendor`);
      if (!filled(item.vendorAddress)) gaps.push(`${label}: vendor address`);
      if (!filled(item.vendorPhone)) gaps.push(`${label}: vendor phone`);
    }
    if (dailyExpenseRowIsPaid(record)) {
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
  const record = row as Record<string, unknown>;
  const shapeIssues = dailyExpenseRowValidationIssues(record, lineIndex);
  if (shapeIssues[0]) {
    gaps.push(shapeIssues[0].message);
  } else if (!dailyExpenseRowInItemizedMode(record)) {
    if (!filled(row.description)) gaps.push(`${label}: item description`);
    else if (wordCount(String(row.description)) > DAILY_EXPENSE_DESCRIPTION_MAX_WORDS) {
      gaps.push(`${label}: description (max ${DAILY_EXPENSE_DESCRIPTION_MAX_WORDS} words)`);
    }
    const quantity = moneyValue(row.quantity);
    if (quantity === null || quantity <= 0) gaps.push(`${label}: quantity above zero`);
    const unitPrice = moneyValue(row.unitPrice);
    if (unitPrice === null || unitPrice < 0) gaps.push(`${label}: unit price`);
  } else {
    dailyExpenseBreakdownRows(record).forEach((child, childIndex) => {
      const desc = typeof child.description === "string" ? child.description.trim() : "";
      if (!desc) gaps.push(`${label} item ${childIndex + 1}: description`);
      else if (wordCount(desc) > DAILY_EXPENSE_DESCRIPTION_MAX_WORDS) {
        gaps.push(
          `${label} item ${childIndex + 1}: description (max ${DAILY_EXPENSE_DESCRIPTION_MAX_WORDS} words)`,
        );
      }
      const quantity = moneyValue(child.quantity);
      if (quantity === null || quantity <= 0) {
        gaps.push(`${label} item ${childIndex + 1}: quantity above zero`);
      }
      const unitPrice = moneyValue(child.unitPrice);
      if (unitPrice === null || unitPrice < 0) {
        gaps.push(`${label} item ${childIndex + 1}: unit price`);
      }
    });
  }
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

function purchaseOrderGaps(data: FormData): string[] {
  const gaps: string[] = [];
  if (!filled(data.supplierId)) gaps.push("Supplier (select from list)");
  const items = lineRows(data, "items");
  if (items.length === 0) gaps.push("At least one order line");
  items.forEach((row, index) => {
    const label = `Line ${index + 1}`;
    if (!filled(row.itemId)) gaps.push(`${label}: stock item`);
    if (!filled(row.description)) gaps.push(`${label}: description`);
    const qty = moneyValue(row.qty);
    if (qty === null || qty <= 0) gaps.push(`${label}: quantity above zero`);
  });
  return gaps;
}

function goodsReceivedNoteGaps(data: FormData): string[] {
  const gaps: string[] = [];
  if (!filled(data.purchaseOrderId)) gaps.push("Purchase order (select from list)");
  if (!filled(data.locationId)) gaps.push("Receive at location");
  if (!filled(data.dateReceived)) gaps.push("Date received");
  return gaps;
}

export function formSubmitGaps(templateCode: string, schema: FormSchema, data: FormData): string[] {
  if (templateCode === DAILY_EXPENSE_TEMPLATE_CODE) return dailyExpenseGaps(data);
  if (templateCode === "purchase_order") {
    const gaps = purchaseOrderGaps(data);
    for (const section of schema.sections) {
      if (isLineItems(section)) continue;
      for (const field of section.fields ?? []) {
        if (field.key === "supplier") continue;
        if (field.required && !filled(data[field.key])) gaps.push(field.label);
      }
    }
    return gaps;
  }
  if (templateCode === "goods_received_note") {
    const gaps = goodsReceivedNoteGaps(data);
    for (const section of schema.sections) {
      if (isLineItems(section)) {
        const rows = lineRows(data, section.key);
        section.columns
          .filter((c) => c.required)
          .forEach((column) => {
            rows.forEach((row, index) => {
              if (!filled(row[column.key])) gaps.push(`${section.title} row ${index + 1}: ${column.label}`);
            });
          });
        continue;
      }
      for (const field of section.fields ?? []) {
        if (["poNumber", "supplier", "receivedAt"].includes(field.key)) continue;
        if (field.required && !filled(data[field.key])) gaps.push(field.label);
      }
    }
    return gaps;
  }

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
        const rowLabel = `${section.title} row ${index + 1}`;
        requiredColumns.forEach((column) => {
          if (!filled(row[column.key])) gaps.push(`${rowLabel}: ${column.label}`);
        });
      });
    } else {
      for (const field of section.fields ?? []) {
        if (field.required && !filled(data[field.key])) gaps.push(field.label);
      }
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