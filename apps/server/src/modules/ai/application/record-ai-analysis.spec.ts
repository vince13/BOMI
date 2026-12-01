import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { recordAiAnalysis } from "./record-ai-analysis";

describe("ai analyses", () => {
  it("cites records through the ai function and sends no actor", async () => {
    let sql = "";
    const client = {
      query: async (text: string) => {
        sql = text;
        return { rows: [{ analysis_id: "e4444444-4444-4444-8444-444444444444" }] };
      },
    } as SessionQueryClient;
    await expect(
      recordAiAnalysis(client, {
        analysisKind: "explanation",
        scopeType: "business",
        scopeId: "c2222222-2222-4222-8222-222222222222",
        modelVersionId: "a1111111-1111-4111-8111-111111111111",
        promptVersionId: "a2222222-2222-4222-8222-222222222222",
        assumptions: "The month is closed",
        uncertainty: "The count may move",
        interpretation: "The journal is the cited expense",
        sources: [
          {
            sourceModule: "finance",
            sourceKind: "finance_journal",
            sourceId: "f3333333-3333-4333-8333-333333333333",
          },
        ],
      }),
    ).resolves.toEqual({ ok: true, id: "e4444444-4444-4444-8444-444444444444" });
    expect(sql).toContain("bomi.record_ai_analysis");
    expect(sql).not.toContain("actor");
    expect(sql).not.toContain("finance_journals");
    expect(sql).not.toContain("inventory_movements");
    expect(sql).not.toContain("departments");
  });
});
