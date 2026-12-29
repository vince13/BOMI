import { dailyExpenseRowIsPaid } from "./daily-expense-row";

export const DAILY_EXPENSE_BREAKDOWN_KEY = "breakdown";

const MONEY_EPSILON = 0.005;

export function dailyExpenseQtyUnitLineTotal(row: Record<string, unknown>): number | null {
  const unitPrice = Number(row.unitPrice);
  const quantity = Number(row.quantity);
  if (!Number.isFinite(unitPrice) || !Number.isFinite(quantity)) return null;
  if (quantity <= 0 || unitPrice < 0) return null;
  return Math.round(unitPrice * quantity * 100) / 100;
}

function breakdownArray(row: Record<string, unknown>): Record<string, unknown>[] | null {
  const raw = row[DAILY_EXPENSE_BREAKDOWN_KEY];
  if (raw === undefined || raw === null) return null;
  if (!Array.isArray(raw)) return null;
  return raw.map((item) =>
    typeof item === "object" && item !== null ? (item as Record<string, unknown>) : {},
  );
}

/** Parent is in itemized (payment + receipt) mode when `breakdown` is present as an array. */
export function dailyExpenseRowInItemizedMode(row: Record<string, unknown>): boolean {
  return breakdownArray(row) !== null;
}

export function dailyExpenseBreakdownRows(row: Record<string, unknown>): Record<string, unknown>[] {
  return breakdownArray(row) ?? [];
}

export function dailyExpenseBreakdownLineTotal(child: Record<string, unknown>): number | null {
  return dailyExpenseQtyUnitLineTotal(child);
}

export function dailyExpenseBreakdownSum(row: Record<string, unknown>): number {
  const lines = dailyExpenseBreakdownRows(row);
  if (lines.length === 0) return 0;
  return (
    Math.round(
      lines.reduce((sum, child) => sum + (dailyExpenseBreakdownLineTotal(child) ?? 0), 0) * 100,
    ) / 100
  );
}

/** Line total for a parent purchase row (simple qty×price or sum of breakdown). */
export function dailyExpenseParentLineTotal(row: Record<string, unknown>): number | null {
  if (dailyExpenseRowInItemizedMode(row)) {
    const sum = dailyExpenseBreakdownSum(row);
    if (dailyExpenseBreakdownRows(row).length === 0) return null;
    return sum;
  }
  return dailyExpenseQtyUnitLineTotal(row);
}

export function normalizeDailyExpenseParentRow(row: Record<string, unknown>): Record<string, unknown> {
  const next = { ...row };
  if (dailyExpenseRowIsPaid(next)) next.paid = true;

  const breakdown = breakdownArray(next);
  if (breakdown === null) return next;

  const normalizedChildren = breakdown.map((child) => {
    const lineTotal = dailyExpenseBreakdownLineTotal(child);
    const c = { ...child };
    if (lineTotal !== null) c.lineTotal = lineTotal.toFixed(2);
    return c;
  });

  if (normalizedChildren.length === 0) {
    const rest = { ...next };
    delete rest[DAILY_EXPENSE_BREAKDOWN_KEY];
    delete rest.quantity;
    delete rest.unitPrice;
    return rest;
  }

  const sum = dailyExpenseBreakdownSum({ ...next, [DAILY_EXPENSE_BREAKDOWN_KEY]: normalizedChildren });
  next[DAILY_EXPENSE_BREAKDOWN_KEY] = normalizedChildren;
  next.lineTotal = sum.toFixed(2);
  next.quantity = "";
  next.unitPrice = "";
  return next;
}

export function normalizeDailyExpenseItems(data: Record<string, unknown>): Record<string, unknown> {
  const raw = data.items;
  if (!Array.isArray(raw)) return data;
  const items = raw.map((item) => {
    const row =
      typeof item === "object" && item !== null ? (item as Record<string, unknown>) : {};
    return normalizeDailyExpenseParentRow(row);
  });
  return { ...data, items };
}

export type DailyExpenseBreakdownValidationIssue = {
  lineIndex: number;
  childIndex?: number;
  message: string;
};

function filled(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  return String(value).trim() !== "";
}

export function validateDailyExpenseBreakdownChild(
  child: Record<string, unknown>,
  label: string,
): string | null {
  const description = typeof child.description === "string" ? child.description.trim() : "";
  if (!description) return `${label}: item description`;
  const quantity = Number(child.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) return `${label}: quantity above zero`;
  const unitPrice = Number(child.unitPrice);
  if (!Number.isFinite(unitPrice) || unitPrice < 0) return `${label}: unit price`;
  return null;
}

export function dailyExpenseRowValidationIssues(
  row: Record<string, unknown>,
  lineIndex: number,
  options?: { requireItemizedComplete?: boolean; paidOnly?: boolean },
): DailyExpenseBreakdownValidationIssue[] {
  const issues: DailyExpenseBreakdownValidationIssue[] = [];
  const lineLabel = `Line ${lineIndex + 1}`;
  const itemized = dailyExpenseRowInItemizedMode(row);
  const paid = dailyExpenseRowIsPaid(row);
  if (options?.paidOnly && !paid) return issues;

  if (itemized) {
    const children = dailyExpenseBreakdownRows(row);
    if (children.length === 0) {
      issues.push({
        lineIndex,
        message: `${lineLabel}: add at least one itemized line or switch back to a simple line`,
      });
      return issues;
    }
    children.forEach((child, childIndex) => {
      const childLabel = `${lineLabel} item ${childIndex + 1}`;
      const err = validateDailyExpenseBreakdownChild(child, childLabel);
      if (err) issues.push({ lineIndex, childIndex, message: err });
    });
    const parentTotal = dailyExpenseParentLineTotal(row);
    const sum = dailyExpenseBreakdownSum(row);
    if (parentTotal === null || Math.abs(sum - parentTotal) > MONEY_EPSILON) {
      issues.push({
        lineIndex,
        message: `${lineLabel}: itemized amounts must sum to the payment total`,
      });
    }
    return issues;
  }

  if (options?.requireItemizedComplete !== false) {
    const description = typeof row.description === "string" ? row.description.trim() : "";
    if (!description) issues.push({ lineIndex, message: `${lineLabel}: item description` });
    const quantity = Number(row.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      issues.push({ lineIndex, message: `${lineLabel}: quantity above zero` });
    }
    const unitPrice = Number(row.unitPrice);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      issues.push({ lineIndex, message: `${lineLabel}: unit price` });
    }
  }
  return issues;
}