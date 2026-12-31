import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { requirePermission } from "./require-permission";

function client(allowed: boolean, scopeWithinOperating = true): SessionQueryClient {
  return {
    async query<Row extends Record<string, unknown>>(sql: string) {
      if (sql.includes("scope_within_operating_business")) {
        return { rows: [{ ok: scopeWithinOperating }] as unknown as Row[] };
      }
      if (sql.includes("bomi.operating_business_id")) {
        return { rows: [{ id: null }] as unknown as Row[] };
      }
      return { rows: [{ allowed }] as unknown as Row[] };
    },
  };
}

describe("requirePermission", () => {
  it("allows only an active exact-node grant for the session actor", async () => {
    await expect(
      requirePermission(client(true), {
        permissionCode: "workforce.read",
        table: "workforce_permission_grants",
        scopeType: "business",
        scopeId: "b",
      }),
    ).resolves.toBeUndefined();
  });

  it("fails closed when no grant is visible", async () => {
    await expect(
      requirePermission(client(false), {
        permissionCode: "workforce.read",
        table: "workforce_permission_grants",
        scopeType: "business",
        scopeId: "b",
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("refuses an unknown grant table", async () => {
    await expect(
      requirePermission(client(true), {
        permissionCode: "x",
        table: "user_accounts" as never,
        scopeType: "tenant",
        scopeId: null,
      }),
    ).rejects.toBeInstanceOf(ApiException);
  });
});
