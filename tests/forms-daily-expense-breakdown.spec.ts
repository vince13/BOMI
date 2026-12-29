import {
  dailyExpenseBreakdownSum,
  dailyExpenseParentLineTotal,
  dailyExpenseRowInItemizedMode,
  normalizeDailyExpenseParentRow,
} from "../packages/validation/src/daily-expense-breakdown";

describe("daily expense breakdown", () => {
  it("detects itemized mode only when breakdown array exists", () => {
    expect(dailyExpenseRowInItemizedMode({ quantity: 1, unitPrice: 10 })).toBe(false);
    expect(dailyExpenseRowInItemizedMode({ breakdown: [] })).toBe(true);
    expect(
      dailyExpenseRowInItemizedMode({
        breakdown: [{ description: "Rice", quantity: 2, unitPrice: 500 }],
      }),
    ).toBe(true);
  });

  it("sums children into parent line total", () => {
    const row = normalizeDailyExpenseParentRow({
      breakdown: [
        { description: "A", quantity: 2, unitPrice: 100 },
        { description: "B", quantity: 1, unitPrice: 50 },
      ],
    });
    expect(dailyExpenseBreakdownSum(row)).toBe(250);
    expect(dailyExpenseParentLineTotal(row)).toBe(250);
    expect(row.lineTotal).toBe("250.00");
    expect(row.quantity).toBe("");
  });

  it("returns to simple mode when breakdown is emptied", () => {
    const row = normalizeDailyExpenseParentRow({ breakdown: [] });
    expect(dailyExpenseRowInItemizedMode(row)).toBe(false);
    expect(row.breakdown).toBeUndefined();
  });
});