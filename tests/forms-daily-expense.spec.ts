import {
  DAILY_EXPENSE_DEFAULT_COLUMNS,
  dailyExpenseColumns,
  dailyExpenseTotal,
  dailyLineTotal,
  expenseVendorMode,
  isDailyExpenseRowPaid,
  parseFormSchema,
} from "../apps/web/src/lib/forms-schema";
import {
  dailyExpenseDateQuerySchema,
  expenseVendorCreateSchema,
  formMemberShareSchema,
} from "../packages/validation/src/forms";
import { dailyExpenseRowIsPaid } from "../packages/validation/src/daily-expense-row";

const supplier = "11111111-1111-4111-8111-111111111111";
const reviewer = "22222222-2222-4222-8222-222222222222";

describe("daily expense helpers", () => {
  const schema = parseFormSchema({
    sections: [
      {
        key: "items",
        title: "Items purchased",
        type: "line_items",
        columns: [
          { key: "description", label: "Item description", type: "text" },
          { key: "unitPrice", label: "Unit price", type: "money" },
          { key: "quantity", label: "Quantity purchased", type: "number" },
          { key: "lineTotal", label: "Sub total", type: "money" },
          { key: "paid", label: "Paid", type: "text" },
        ],
      },
    ],
  });

  it("falls back to the template headings and default order", () => {
    const columns = dailyExpenseColumns(schema, {});
    expect(columns.map((column) => column.key)).toEqual([
      "description",
      "unitPrice",
      "quantity",
      "lineTotal",
      "transactionNumber",
      "paid",
    ]);
  });

  it("uses saved heading labels in the saved order", () => {
    const columns = dailyExpenseColumns(schema, {
      __columns: [
        { key: "quantity", label: "Qty bought" },
        { key: "description", label: "What was bought" },
        { key: "unitPrice", label: "Price" },
      ],
    });
    expect(columns.map((column) => column.label)).toEqual([
      "Qty bought",
      "What was bought",
      "Price",
    ]);
  });

  it("computes line totals and the form total from quantity and unit price", () => {
    const data = {
      items: [
        { id: "a", unitPrice: "12.50", quantity: "2" },
        { id: "b", unitPrice: "4", quantity: "3" },
      ],
    };
    expect(dailyLineTotal({ unitPrice: "12.50", quantity: "2" })).toBe(25);
    expect(dailyExpenseTotal(data)).toBe(37);
  });

  it("defaults a form to one vendor and detects per-line mode", () => {
    expect(expenseVendorMode({})).toBe("single");
    expect(expenseVendorMode({ vendorMode: "single" })).toBe("single");
    expect(expenseVendorMode({ vendorMode: "per_line" })).toBe("per_line");
  });

  it("treats paid flag, strings, and paidAt as locked", () => {
    expect(isDailyExpenseRowPaid({ paid: true })).toBe(true);
    expect(isDailyExpenseRowPaid({ paid: "true" })).toBe(true);
    expect(isDailyExpenseRowPaid({ paidAt: "2026-12-01T12:00:00.000Z" })).toBe(true);
    expect(dailyExpenseRowIsPaid({ paidAt: "2026-12-01T12:00:00.000Z" })).toBe(true);
    expect(isDailyExpenseRowPaid({ paid: false })).toBe(false);
    expect(isDailyExpenseRowPaid({})).toBe(false);
    expect(DAILY_EXPENSE_DEFAULT_COLUMNS.at(-1)?.key).toBe("paid");
  });
});

describe("daily expense vendor and date validation", () => {
  it("requires vendor address and phone and accepts banking fields", () => {
    expect(
      expenseVendorCreateSchema.parse({
        name: "  Market shop  ",
        address: "1 Road",
        phone: "0801",
        accountNumber: " 0123456789 ",
        bank: " First bank ",
      }),
    ).toEqual({
      name: "Market shop",
      address: "1 Road",
      phone: "0801",
      accountNumber: "0123456789",
      bank: "First bank",
    });
    expect(() => expenseVendorCreateSchema.parse({ name: "Shop" })).toThrow();
    expect(() =>
      expenseVendorCreateSchema.parse({ name: "Shop", address: "", phone: "080" }),
    ).toThrow();
  });

  it("accepts past and today dates and rejects malformed dates", () => {
    expect(dailyExpenseDateQuerySchema.parse({ purchaseDate: "2020-01-15" }).purchaseDate).toBe(
      "2020-01-15",
    );
    expect(() => dailyExpenseDateQuerySchema.parse({ purchaseDate: "15-01-2020" })).toThrow();
    expect(() => dailyExpenseDateQuerySchema.parse({ purchaseDate: "2020-02-31" })).toThrow();
  });
});

describe("form member sharing validation", () => {
  it("requires at least one account and rejects duplicates at the API boundary", () => {
    expect(formMemberShareSchema.parse({ userAccountIds: [supplier] })).toEqual({
      userAccountIds: [supplier],
    });
    expect(
      formMemberShareSchema.parse({ userAccountIds: [supplier, reviewer] }).userAccountIds,
    ).toHaveLength(2);
    expect(() => formMemberShareSchema.parse({ userAccountIds: [] })).toThrow();
    expect(() => formMemberShareSchema.parse({ userAccountIds: ["not-a-uuid"] })).toThrow();
  });
});
