import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { recordFoodProduction, settleFoodService } from "./record-fb-operation";

describe("food and beverage operations", () => {
  it("produces a batch through the food function and sends no actor", async () => {
    let sql = "";
    const client = {
      query: async (text: string) => {
        sql = text;
        return { rows: [{ batch_id: "b1111111-1111-4111-8111-111111111111" }] };
      },
    } as SessionQueryClient;
    await expect(
      recordFoodProduction(client, {
        productId: "b1111111-1111-4111-8111-111111111111",
        locationId: "a3333333-3333-4333-8333-333333333333",
        yieldQuantity: "2.0000",
      }),
    ).resolves.toEqual({ ok: true, id: "b1111111-1111-4111-8111-111111111111" });
    expect(sql).toContain("bomi.record_fb_production");
    expect(sql).not.toContain("actor");
    expect(sql).not.toContain("finance_journals");
  });

  it("settles a service through the shared journal and sends no actor", async () => {
    let sql = "";
    const client = {
      query: async (text: string) => {
        sql = text;
        return { rows: [{ settlement_id: "b5555555-5555-4555-8555-555555555555" }] };
      },
    } as SessionQueryClient;
    await expect(
      settleFoodService(client, {
        orderId: "b5555555-5555-4555-8555-555555555555",
        currencyCode: "NGN",
        lines: [
          { accountId: "f1111111-1111-4111-8111-111111111111", debit: "100.0000", credit: "0.0000" },
          { accountId: "f2222222-2222-4222-8222-222222222222", debit: "0.0000", credit: "100.0000" },
        ],
      }),
    ).resolves.toEqual({ ok: true, id: "b5555555-5555-4555-8555-555555555555" });
    expect(sql).toContain("bomi.settle_fb_service");
    expect(sql).not.toContain("actor");
  });
});
