import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { recordConstructionProgress } from "./record-construction-progress";

describe("construction progress", () => {
  it("records reported progress through the database and sends no actor", async () => {
    let sql = "";
    const client = {
      query: async (text: string) => {
        sql = text;
        return { rows: [{ report_id: "a1000000-0000-4000-8000-000000000010" }] };
      },
    } as SessionQueryClient;
    await expect(
      recordConstructionProgress(client, {
        activityId: "a1000000-0000-4000-8000-000000000009",
        reportedOn: "2027-01-15",
        quantity: 40,
        percentage: 40,
        method: "percentage",
        note: "Excavation started",
      }),
    ).resolves.toEqual({ ok: true, id: "a1000000-0000-4000-8000-000000000010" });
    expect(sql).toContain("bomi.record_construction_progress");
    expect(sql).not.toContain("actor");
    expect(sql).not.toContain("construction_progress_verifications");
  });

  it("keeps the activity method mismatch separate from an access refusal", async () => {
    const client = {
      query: async () => {
        throw Object.assign(new Error("progress must use the activity method"), { code: "23514" });
      },
    } as unknown as SessionQueryClient;
    await expect(
      recordConstructionProgress(client, {
        activityId: "a1000000-0000-4000-8000-000000000009",
        reportedOn: "2027-01-15",
        quantity: 40,
        percentage: 40,
        method: "quantity",
      }),
    ).resolves.toEqual({ ok: false, reason: "construction_progress_method_mismatch" });
  });
});
