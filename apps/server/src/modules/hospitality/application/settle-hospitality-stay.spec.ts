import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { settleHospitalityStay } from "./settle-hospitality-stay";

describe("hospitality stays", () => {
  it("settles a departure through the shared ledger and sends no actor", async () => {
    let sql = "";
    const client = {
      query: async (text: string) => {
        sql = text;
        return { rows: [{ settlement_id: "c7777777-7777-4777-8777-777777777770" }] };
      },
    } as SessionQueryClient;
    await expect(
      settleHospitalityStay(client, {
        departureId: "c7777777-7777-4777-8777-777777777777",
        currencyCode: "NGN",
        lines: [
          { accountId: "f1111111-1111-4111-8111-111111111111", debit: "80.0000", credit: "0.0000" },
          { accountId: "f2222222-2222-4222-8222-222222222222", debit: "0.0000", credit: "80.0000" },
        ],
      }),
    ).resolves.toEqual({ ok: true, id: "c7777777-7777-4777-8777-777777777770" });
    expect(sql).toContain("bomi.settle_hospitality_stay");
    expect(sql).not.toContain("actor");
    expect(sql).not.toContain("fb_service_orders");
    expect(sql).not.toContain("inventory_movements");
    expect(sql).not.toContain("departments");
  });
});
