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