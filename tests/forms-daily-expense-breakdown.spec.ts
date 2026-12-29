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

  it("preserves empty breakdown as intentional itemized scaffold", () => {
    const row = normalizeDailyExpenseParentRow({
      breakdown: [],
      quantity: "2",
      unitPrice: "10",
      description: "Payment",
    });
    expect(dailyExpenseRowInItemizedMode(row)).toBe(true);
    expect(Array.isArray(row.breakdown)).toBe(true);
    expect(row.breakdown).toHaveLength(0);
    expect(row.quantity).toBe("2");
    expect(row.unitPrice).toBe("10");
  });

  it("repeated normalization keeps empty breakdown", () => {
    const once = normalizeDailyExpenseParentRow({ breakdown: [] });
    const twice = normalizeDailyExpenseParentRow(once);
    expect(dailyExpenseRowInItemizedMode(twice)).toBe(true);
    expect(twice.breakdown).toEqual([]);
  });
});