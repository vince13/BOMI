import { parseFormSchema } from "../../apps/web/src/lib/forms-schema";
import {
  dailyExpenseMarkPaidGaps,
  formIsReadyToSubmit,
  formSubmitGaps,
} from "../../apps/web/src/lib/form-submit-readiness";
import {
  formAccessChips,
  formAccessKind,
  formOwnerLabel,
} from "../../apps/web/src/lib/form-access";

const schema = parseFormSchema({
  sections: [
    {
      key: "header",
      title: "Order",
      fields: [
        { key: "supplier", label: "Supplier", required: true },
        { key: "orderDate", label: "Order date", type: "date", required: true },
      ],
    },
    {
      key: "items",
      title: "Items",
      type: "line_items",
      columns: [
        { key: "description", label: "Item", required: true },
        { key: "qty", label: "Qty", type: "number" },
      ],
    },
  ],
});

describe("form submit readiness", () => {
  it("lists missing required header and line fields", () => {
    const gaps = formSubmitGaps("purchase_order", schema, { items: [{}] });
    expect(gaps).toEqual(
      expect.arrayContaining(["Supplier (select from list)", "Order date", "Line 1: stock item"]),
    );
    expect(formIsReadyToSubmit("purchase_order", schema, { items: [{}] })).toBe(false);
  });

  it("allows draft with itemized scaffold but blocks submit until children exist", () => {
    const draft = {
      purchaseDate: "2026-12-20",
      shopName: "Mile 12",
      shopAddress: "Market road",
      vendorPhone: "08010001000",
      items: [{ id: "1", description: "Payment", breakdown: [], paid: false }],
    };
    const gaps = formSubmitGaps("daily_expense", schema, draft);
    expect(gaps.some((g) => g.includes("itemized line"))).toBe(true);
    expect(formIsReadyToSubmit("daily_expense", schema, draft)).toBe(false);
    expect(
      formIsReadyToSubmit("daily_expense", schema, {
        ...draft,
        items: [
          {
            id: "1",
            breakdown: [{ description: "Rice", quantity: "2", unitPrice: "1500" }],
            paid: false,
          },
        ],
      }),
    ).toBe(true);
  });

  it("keeps a public daily expense incomplete until vendor and items are filled", () => {
    expect(
      formIsReadyToSubmit("daily_expense", schema, {
        purchaseDate: "2026-12-20",
        items: [],
      }),
    ).toBe(false);
    expect(
      formIsReadyToSubmit("daily_expense", schema, {
        purchaseDate: "2026-12-20",
        shopName: "Mile 12",
        shopAddress: "Market road",
        vendorPhone: "08010001000",
        items: [{ description: "Rice", quantity: "2", unitPrice: "1500" }],
      }),
    ).toBe(true);
  });

  it("is ready when supplier, items, and header fields are filled", () => {
    expect(
      formIsReadyToSubmit("purchase_order", schema, {
        supplierId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        orderDate: "2026-12-20",
        items: [
          {
            itemId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
            description: "Rice",
            qty: "10",
          },
        ],
      }),
    ).toBe(true);
  });

  it("blocks purchase order submit without selected supplier and items", () => {
    const gaps = formSubmitGaps("purchase_order", schema, {
      supplier: "Free text only",
      orderDate: "2026-12-20",
      items: [{ description: "Rice", qty: "1" }],
    });
    expect(gaps).toEqual(
      expect.arrayContaining(["Supplier (select from list)", "Line 1: stock item"]),
    );
  });
});

describe("form owner labels", () => {
  it("shows You for the signed-in creator", () => {
    expect(
      formOwnerLabel({
        createdBy: "user-a",
        currentUserId: "user-a",
        creatorName: "Ada",
      }),
    ).toBe("You");
  });

  it("marks another person's draft as view only", () => {
    expect(
      formAccessKind({
        status: "draft",
        isCreator: false,
        canSubmit: true,
        canApprove: true,
      }),
    ).toBe("view");
  });

  it("lets the creator edit a returned clarification", () => {
    expect(
      formAccessKind({
        status: "clarification_required",
        isCreator: true,
        canSubmit: true,
        canApprove: false,
      }),
    ).toBe("edit");
  });

  it("requires vendor before mark paid in per-line mode", () => {
    const gaps = dailyExpenseMarkPaidGaps(
      { vendorMode: "per_line", items: [] },
      {
        description: "Rice",
        quantity: "2",
        unitPrice: "10",
        transactionNumber: "TX1",
      },
      0,
    );
    expect(gaps.some((g) => g.includes("vendor"))).toBe(true);
  });

  it("adds You approved and Shared with you markers", () => {
    const chips = formAccessChips({
      status: "approved",
      isCreator: false,
      canSubmit: false,
      canApprove: true,
      currentUserId: "user-1",
      reviewedBy: "user-1",
      approvedBy: "user-1",
      sharedWithActor: true,
    });
    expect(chips.map((chip) => chip.label)).toEqual([
      "View only",
      "You approved",
      "Shared with you",
    ]);
  });
});
