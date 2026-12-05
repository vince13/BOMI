import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { verifyConstructionProgress } from "./verify-construction-progress";

describe("construction progress verification", () => {
  it("records a verification through the database and sends no actor", async () => {
    let sql = "";
    const client = {
      query: async (text: string) => {
        sql = text;
        return { rows: [{ verification_id: "a1000000-0000-4000-8000-000000000011" }] };
      },
    } as SessionQueryClient;
    await expect(
      verifyConstructionProgress(client, {
        reportId: "a1000000-0000-4000-8000-000000000010",
        outcome: "accepted_with_observations",
        quantity: 38,
        percentage: 38,
        note: "Two metres remain",
      }),
    ).resolves.toEqual({ ok: true, id: "a1000000-0000-4000-8000-000000000011" });
    expect(sql).toContain("bomi.verify_construction_progress");
    expect(sql).not.toContain("actor");
    expect(sql).not.toContain("UPDATE");
  });

  it("names self-verification separately from an access refusal", async () => {
    const client = {
      query: async () => {
        throw Object.assign(new Error("the reporter cannot verify their own progress"), {
          code: "42501",
        });
      },
    } as unknown as SessionQueryClient;
    await expect(
      verifyConstructionProgress(client, {
        reportId: "a1000000-0000-4000-8000-000000000010",
        outcome: "accepted",
        quantity: 40,
        percentage: 40,
      }),
    ).resolves.toEqual({ ok: false, reason: "construction_verification_is_self" });
  });

  it("refuses a duplicate or conflicting verification of an already-verified report", async () => {
    const client = {
      query: async () => {
        throw Object.assign(
          new Error(
            'duplicate key value violates unique constraint "construction_progress_verifications_tenant_id_report_id_key"',
          ),
          { code: "23505" },
        );
      },
    } as unknown as SessionQueryClient;
    await expect(
      verifyConstructionProgress(client, {
        reportId: "a1000000-0000-4000-8000-000000000010",
        outcome: "rejected",
        quantity: 0,
        percentage: 0,
      }),
    ).resolves.toEqual({ ok: false, reason: "construction_progress_already_verified" });
  });
});
