import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { recordEmployment } from "./record-employment";

describe("recordEmployment", () => {
  it("records the employment from the session tenant and sends no actor", async () => {
    let sql = "";
    const client: SessionQueryClient = {
      query: (async (text: string) => {
        sql = text;
        return { rows: [{ id: "e5555555-5555-4555-8555-555555555555" }] };
      }) as SessionQueryClient["query"],
    };
    await expect(
      recordEmployment(client, {
        workforceMemberId: "d5555555-5555-4555-8555-555555555555",
        status: "active",
        scopeType: "business",
        scopeId: "c2222222-2222-4222-8222-222222222222",
        evidenceObjectId: null,
      }),
    ).resolves.toEqual({ ok: true, id: "e5555555-5555-4555-8555-555555555555" });
    expect(sql).toContain("INSERT INTO employments");
    expect(sql).toContain("bomi.current_tenant_id()");
    expect(sql).not.toContain("actor");
    expect(sql).not.toContain("owner_user_account_id");
  });

  it("fails closed when the database rejects the employment", async () => {
    const denied = Object.assign(new Error("workforce access is not granted"), { code: "42501" });
    const client: SessionQueryClient = {
      query: async () => {
        throw denied;
      },
    };
    await expect(
      recordEmployment(client, {
        workforceMemberId: "d5555555-5555-4555-8555-555555555555",
        status: "active",
        scopeType: "business",
        scopeId: "c2222222-2222-4222-8222-222222222222",
      }),
    ).resolves.toEqual({ ok: false, reason: "workforce_access_not_granted" });
  });
});
