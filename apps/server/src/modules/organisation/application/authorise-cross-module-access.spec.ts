import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { authoriseCrossModuleAccess } from "./authorise-cross-module-access";

const request = {
  sourceModule: "hospitality" as const,
  targetModule: "food_and_beverage" as const,
  action: "read" as const,
  scopeType: "business" as const,
  scopeId: "c2222222-2222-4222-8222-222222222222",
};

describe("authoriseCrossModuleAccess", () => {
  it("fails closed when the database rejects the protected operation", async () => {
    const denied = Object.assign(new Error("module access is not granted"), { code: "42501" });
    const client: SessionQueryClient = {
      query: async () => {
        throw denied;
      },
    };
    await expect(authoriseCrossModuleAccess(client, request)).resolves.toEqual({
      ok: false,
      reason: "module_access_not_granted",
    });
  });

  it("records the operation without sending an actor id", async () => {
    let sql = "";
    const client: SessionQueryClient = {
      query: async <Row extends Record<string, unknown>>(text: string) => {
        sql = text;
        return { rows: [{ id: "operation" } as unknown as Row] };
      },
    };
    await expect(authoriseCrossModuleAccess(client, request)).resolves.toEqual({ ok: true });
    expect(sql).toContain("INSERT INTO cross_module_operations");
    expect(sql).toContain("bomi.current_tenant_id()");
    expect(sql).not.toContain("actor");
  });
});
