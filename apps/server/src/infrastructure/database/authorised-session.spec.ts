import { createHmac } from "node:crypto";
import { openAuthorisedSession, type SessionQueryClient } from "./authorised-session";

const secret = "local-test-secret";
const subject = "44444444-4444-4444-8444-444444444444";
const userAccountId = "11111111-1111-4111-8111-111111111111";
const tenantId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function token(): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify({ sub: subject, exp: 4_000_000_000 })).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

function client(mappedId: string | null): SessionQueryClient & { sql: string[] } {
  const sql: string[] = [];
  return {
    sql,
    async query<Row extends Record<string, unknown>>(statement: string, params?: readonly unknown[]) {
      sql.push(statement);
      if (statement.includes("user_account_for_subject")) {
        return { rows: [{ id: mappedId }] as unknown as Row[] };
      }
      if (statement.includes("FROM tenant_memberships")) {
        return {
          rows: [
            {
              tenant_id: tenantId,
              user_account_id: userAccountId,
              status: "active",
            },
          ] as unknown as Row[],
        };
      }
      if (statement.startsWith("SELECT set_config")) {
        expect(params?.[0]).toBe(userAccountId);
        expect(statement).toContain("true");
      }
      return { rows: [] as Row[] };
    },
  };
}

describe("openAuthorisedSession", () => {
  it("fails closed when the signing secret is missing", async () => {
    const database = client(userAccountId);
    const decision = await openAuthorisedSession(database, {
      authorizationHeader: `Bearer ${token()}`,
      jwtSecret: "  ",
    });
    expect(decision).toEqual({ ok: false, reason: "identity_not_configured" });
    expect(database.sql).toEqual([]);
  });

  it("sets the mapped account inside a local transaction and commits", async () => {
    const database = client(userAccountId);
    const decision = await openAuthorisedSession(database, {
      authorizationHeader: `Bearer ${token()}`,
      jwtSecret: secret,
    });
    expect(decision).toEqual({ ok: true, tenantId });
    expect(database.sql[0]).toBe("BEGIN");
    expect(database.sql).toContain("SET LOCAL ROLE bomi_app");
    expect(database.sql.at(-1)).toBe("COMMIT");
    expect(database.sql.some((statement) => statement.includes("set_config") && statement.includes("false"))).toBe(
      false,
    );
  });

  it("does not set an actor when the subject has no active account", async () => {
    const database = client(null);
    const decision = await openAuthorisedSession(database, {
      authorizationHeader: `Bearer ${token()}`,
      requestedTenantId: tenantId,
      jwtSecret: secret,
    });
    expect(decision).toEqual({ ok: false, reason: "unauthenticated" });
    expect(database.sql.some((statement) => statement.includes("set_config"))).toBe(false);
    expect(database.sql).toContain("ROLLBACK");
  });
});
