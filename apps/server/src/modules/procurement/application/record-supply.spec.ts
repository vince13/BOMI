import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { recordGoodsReceipt, recordStockMovement } from "./record-supply";

const scopeId = "c2222222-2222-4222-8222-222222222222";

describe("procurement and stock", () => {
  it("receives goods through the receipt function and sends no actor", async () => {
    let sql = "";
    const client = {
      query: async (text: string) => {
        sql = text;
        return { rows: [{ receipt_id: "p6666666-6666-4666-8666-666666666666" }] };
      },
    } as SessionQueryClient;
    await expect(
      recordGoodsReceipt(client, {
        orderId: "p6666666-6666-4666-8666-666666666666",
        locationId: "p4444444-4444-4444-8444-444444444444",
      }),
    ).resolves.toEqual({ ok: true, id: "p6666666-6666-4666-8666-666666666666" });
    expect(sql).toContain("bomi.record_goods_receipt");
    expect(sql).not.toContain("actor");
    expect(sql).not.toContain("finance_journals");
    expect(sql).not.toContain("finance_payments");
  });

  it("moves stock through the stock function and sends no actor", async () => {
    let sql = "";
    const client = {
      query: async (text: string) => {
        sql = text;
        return { rows: [{ movement_id: "p7777777-7777-4777-8777-777777777777" }] };
      },
    } as SessionQueryClient;
    await expect(
      recordStockMovement(client, {
        scopeType: "business",
        scopeId,
        itemId: "p3333333-3333-4333-8333-333333333333",
        kind: "issue",
        quantity: "1.0000",
        sourceLocationId: "p4444444-4444-4444-8444-444444444444",
        reason: "waste",
      }),
    ).resolves.toEqual({ ok: true, id: "p7777777-7777-4777-8777-777777777777" });
    expect(sql).toContain("bomi.record_stock_movement");
    expect(sql).not.toContain("actor");
  });

  it("maps a negative stock refusal", async () => {
    const client = {
      query: async () => {
        const error = new Error("stock on hand cannot be negative");
        Object.assign(error, { code: "23514" });
        throw error;
      },
    } as SessionQueryClient;
    await expect(
      recordStockMovement(client, {
        scopeType: "business",
        scopeId,
        itemId: "p3333333-3333-4333-8333-333333333333",
        kind: "issue",
        quantity: "99.0000",
        sourceLocationId: "p4444444-4444-4444-8444-444444444444",
        reason: "waste",
      }),
    ).resolves.toEqual({ ok: false, reason: "stock_on_hand_invalid" });
  });
});
