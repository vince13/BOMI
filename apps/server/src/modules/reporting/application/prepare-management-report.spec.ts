import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { prepareManagementReport } from "./prepare-management-report";

describe("management reports", () => {
  it("cites records through the reporting function and sends no actor", async () => {
    let sql = "";
    const client = {
      query: async (text: string) => {
        sql = text;
        return { rows: [{ report_id: "e3333333-3333-4333-8333-333333333333" }] };
      },
    } as SessionQueryClient;
    await expect(
      prepareManagementReport(client, {
        reportKind: "expense",
        scopeType: "business",
        scopeId: "c2222222-2222-4222-8222-222222222222",
        periodStart: "2026-11-01",
        periodEnd: "2026-11-30",
        title: "November expense",
        sources: [
          {
            sourceModule: "finance",
            sourceKind: "finance_journal",
            sourceId: "f3333333-3333-4333-8333-333333333333",
          },
        ],
      }),
    ).resolves.toEqual({ ok: true, id: "e3333333-3333-4333-8333-333333333333" });
    expect(sql).toContain("bomi.prepare_management_report");
    expect(sql).not.toContain("actor");
    expect(sql).not.toContain("finance_journals");
    expect(sql).not.toContain("inventory_movements");
  });
});
