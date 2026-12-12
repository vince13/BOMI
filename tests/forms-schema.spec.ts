import {
  deriveTotals,
  isLineItems,
  lineRows,
  parseFormSchema,
  recalcLineItems,
  statusLabel,
} from "../apps/web/src/lib/forms-schema";

const schema = parseFormSchema({
  sections: [
    {
      key: "header",
      title: "Order",
      fields: [
        { key: "supplier", label: "Supplier", required: true },
        { key: "orderDate", label: "Order date", type: "date" },
      ],
    },
    {
      key: "items",
      title: "Items",
      type: "line_items",
      columns: [
        { key: "description", label: "Item", required: true },
        { key: "qty", label: "Qty", type: "number" },
        { key: "unitCost", label: "Unit cost", type: "money" },
        { key: "lineTotal", label: "Line total", type: "money" },
      ],
    },
    {
      key: "totals",
      title: "Totals",
      fields: [
        { key: "subtotal", label: "Subtotal", type: "money" },
        { key: "delivery", label: "Delivery", type: "money" },
        { key: "tax", label: "Tax", type: "money" },
        { key: "total", label: "Total", type: "money" },
      ],
    },
  ],
});

describe("forms schema", () => {
  it("parses sections, fields and line items", () => {
    expect(schema.sections).toHaveLength(3);
    expect(schema.sections[0].fields?.[0]).toMatchObject({ key: "supplier", required: true });
    const items = schema.sections[1];
    expect(isLineItems(items)).toBe(true);
    if (isLineItems(items))
      expect(items.columns.map((c) => c.key)).toEqual([
        "description",
        "qty",
        "unitCost",
        "lineTotal",
      ]);
  });

  it("ignores malformed templates instead of throwing", () => {
    expect(parseFormSchema(null).sections).toHaveLength(0);
    expect(parseFormSchema({ sections: [{ key: "", title: "x" }] }).sections).toHaveLength(0);
    expect(
      parseFormSchema({ sections: [{ key: "a", title: "A", fields: [{ key: "k" }] }] }).sections[0]
        .fields,
    ).toHaveLength(0);
  });

  it("computes line totals from qty and unit cost", () => {
    const items = schema.sections[1];
    if (!isLineItems(items)) throw new Error("expected line items");
    const rows = recalcLineItems(items, [
      { description: "Flour", qty: "10", unitCost: "2.50" },
      { description: "Sugar", qty: "2", unitCost: "3" },
    ]);
    expect(rows[0].lineTotal).toBe("25.00");
    expect(rows[1].lineTotal).toBe("6.00");
  });

  it("derives totals including delivery and tax", () => {
    expect(
      deriveTotals(schema, { subtotal: "100", delivery: "5", tax: "7.5", total: "112.50" }),
    ).toEqual({ subtotal: 100, tax: 7.5, total: 112.5 });
    expect(deriveTotals(schema, { subtotal: "100", delivery: "5", tax: "7.5" })).toEqual({
      subtotal: 100,
      tax: 7.5,
      total: 112.5,
    });
    expect(deriveTotals(schema, {})).toEqual({});
  });

  it("reads line rows defensively", () => {
    expect(lineRows({ items: "not-an-array" }, "items")).toEqual([]);
    expect(lineRows({ items: [{ a: 1 }, null] }, "items")).toEqual([{ a: 1 }, {}]);
  });

  it("labels every lifecycle status", () => {
    expect(statusLabel("draft")).toBe("Draft");
    expect(statusLabel("clarification_required")).toBe("Clarification required");
    expect(statusLabel("something_else")).toBe("something_else");
  });
});
