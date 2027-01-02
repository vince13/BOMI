import { createHmac } from "node:crypto";
import {
  listAuthorisedTenants,
  openAuthorisedSession,
  type SessionQueryClient,
} from "./authorised-session";

const secret = "local-test-secret";
const issuer = "https://project-ref.supabase.co/auth/v1";
const audience = "authenticated";
const subject = "44444444-4444-4444-8444-444444444444";
const userAccountId = "11111111-1111-4111-8111-111111111111";
const tenantId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const otherTenantId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const jwt = { secret, issuer, audience };

function token(
  claims: Record<string, unknown> = {
    sub: subject,
    iss: issuer,
    aud: audience,
    exp: 4_000_000_000,
  },
): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const signature = createHmac("sha256", secret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${signature}`;
}

function client(options: {
  mappedId?: string | null;
  memberships?: Array<{
    tenant_id: string;
    user_account_id: string;
    status: "active" | "suspended" | "revoked";
  }>;
  tenantLabels?: Array<{ tenant_id: string; legal_name: string }>;
  tenantStatus?: "active" | "suspended";
  superuser?: boolean;
  failOn?: string;
}): SessionQueryClient & { sql: string[]; params: unknown[][] } {
  const sql: string[] = [];
  const params: unknown[][] = [];
  return {
    sql,
    params,
    async query<Row extends Record<string, unknown>>(
      statement: string,
      values?: readonly unknown[],
    ) {
      sql.push(statement);
      params.push([...(values ?? [])]);
      if (options.failOn && statement.includes(options.failOn)) {
        throw new Error("database detail that must stay internal");
      }
      if (statement.includes("pg_roles")) {
        return {
          rows: [{ rolsuper: options.superuser === true, rolbypassrls: false }] as unknown as Row[],
        };
      }
      if (statement.includes("user_account_for_subject")) {
        return { rows: [{ id: options.mappedId ?? null }] as unknown as Row[] };
      }
      if (statement.includes("authorised_tenant_labels")) {
        return { rows: (options.tenantLabels ?? []) as unknown as Row[] };
      }
      if (statement.includes("FROM tenant_memberships")) {
        return { rows: (options.memberships ?? []) as unknown as Row[] };
      }
      if (statement.includes("FROM public.tenants")) {
        return {
          rows: [{ status: options.tenantStatus ?? "active" }] as unknown as Row[],
        };
      }
      return { rows: [] as Row[] };
    },
  };
}

const activeMembership = {
  tenant_id: tenantId,
  user_account_id: userAccountId,
  status: "active" as const,
};

describe("openAuthorisedSession", () => {
  it("fails closed when issuer, audience, or secret is missing and runs no SQL", async () => {
    const database = client({ mappedId: userAccountId, memberships: [activeMembership] });
    const decision = await openAuthorisedSession(
      database,
      { authorizationHeader: `Bearer ${token()}`, jwt: { secret: "  ", issuer: "", audience } },
      async () => "ran",
    );
    expect(decision).toEqual({ ok: false, reason: "identity_not_configured" });
    expect(database.sql).toEqual([]);
  });

  it("runs no SQL for an invalid token", async () => {
    const database = client({ mappedId: userAccountId, memberships: [activeMembership] });
    const decision = await openAuthorisedSession(
      database,
      { authorizationHeader: "Bearer not-a-token", jwt },
      async () => "ran",
    );
    expect(decision).toEqual({ ok: false, reason: "unauthenticated" });
    expect(database.sql).toEqual([]);
  });

  it("refuses a superuser connection before opening a transaction", async () => {
    const database = client({
      mappedId: userAccountId,
      memberships: [activeMembership],
      superuser: true,
    });
    const decision = await openAuthorisedSession(
      database,
      { authorizationHeader: `Bearer ${token()}`, jwt },
      async () => "ran",
    );
    expect(decision).toEqual({ ok: false, reason: "request_role_not_permitted" });
    expect(database.sql).toEqual([
      "SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = session_user",
    ]);
  });

  it("runs protected work inside the transaction and clears the connection afterwards", async () => {
    const database = client({ mappedId: userAccountId, memberships: [activeMembership] });
    let sawClient = false;
    const decision = await openAuthorisedSession(
      database,
      { authorizationHeader: `Bearer ${token()}`, jwt },
      async (context) => {
        sawClient = context.client === database;
        await context.client.query("SELECT name FROM organisations");
        return context.authority;
      },
    );
    expect(decision).toEqual({ ok: true, tenantId });
    expect(sawClient).toBe(true);
    const workAt = database.sql.indexOf("SELECT name FROM organisations");
    const commitAt = database.sql.indexOf("COMMIT");
    expect(database.sql[1]).toBe("BEGIN");
    expect(database.sql).toContain("SET LOCAL ROLE bomi_app");
    expect(workAt).toBeGreaterThan(0);
    expect(commitAt).toBeGreaterThan(workAt);
    const actorWrite = database.params.find(
      (values, index) =>
        database.sql[index].includes("bomi.user_account_id") &&
        database.sql[index].includes(", true)"),
    );
    const tenantWrite = database.params.find(
      (values, index) =>
        database.sql[index].includes("bomi.tenant_id") && database.sql[index].includes(", true)"),
    );
    expect(actorWrite).toEqual([userAccountId]);
    expect(tenantWrite).toEqual([tenantId]);
    expect(database.sql.at(-1)).toBe("RESET ROLE");
    expect(
      database.params.filter((values) => values.length === 1 && values[0] === "").length,
    ).toBeGreaterThan(0);
  });

  it("does not set an actor when the subject has no provisioned account", async () => {
    const database = client({ mappedId: null, memberships: [activeMembership] });
    let ran = false;
    const decision = await openAuthorisedSession(
      database,
      { authorizationHeader: `Bearer ${token()}`, requestedTenantId: tenantId, jwt },
      async () => {
        ran = true;
        return "ran";
      },
    );
    expect(decision).toEqual({ ok: false, reason: "account_not_provisioned" });
    expect(ran).toBe(false);
    expect(database.sql).toContain("ROLLBACK");
    expect(database.params.some((values) => values.includes(userAccountId))).toBe(false);
  });

  it("rejects a suspended membership and an unauthorised tenant without calling work", async () => {
    const suspended = client({
      mappedId: userAccountId,
      memberships: [{ ...activeMembership, status: "suspended" }],
    });
    const suspendedDecision = await openAuthorisedSession(
      suspended,
      { authorizationHeader: `Bearer ${token()}`, jwt },
      async () => "ran",
    );
    expect(suspendedDecision).toEqual({ ok: false, reason: "no_active_membership" });
    expect(suspended.sql).toContain("ROLLBACK");

    const wrongTenant = client({ mappedId: userAccountId, memberships: [activeMembership] });
    const wrongDecision = await openAuthorisedSession(
      wrongTenant,
      { authorizationHeader: `Bearer ${token()}`, requestedTenantId: otherTenantId, jwt },
      async () => "ran",
    );
    expect(wrongDecision).toEqual({ ok: false, reason: "tenant_not_authorised" });
  });

  it("rejects a revoked membership", async () => {
    const revoked = client({
      mappedId: userAccountId,
      memberships: [{ ...activeMembership, status: "revoked" }],
    });
    let ran = false;
    const decision = await openAuthorisedSession(
      revoked,
      { authorizationHeader: `Bearer ${token()}`, jwt },
      async () => {
        ran = true;
        return "ran";
      },
    );
    expect(decision).toEqual({ ok: false, reason: "no_active_membership" });
    expect(ran).toBe(false);
    expect(revoked.sql).toContain("ROLLBACK");
  });

  it("requires an explicit tenant when several memberships are active", async () => {
    const database = client({
      mappedId: userAccountId,
      memberships: [activeMembership, { ...activeMembership, tenant_id: otherTenantId }],
    });
    const decision = await openAuthorisedSession(
      database,
      { authorizationHeader: `Bearer ${token()}`, jwt },
      async () => "ran",
    );
    expect(decision).toEqual({ ok: false, reason: "tenant_selection_required" });
    expect(database.sql).not.toContain("COMMIT");
  });

  it("blocks an ordinary session when the tenant is suspended", async () => {
    const database = client({
      mappedId: userAccountId,
      memberships: [activeMembership],
      tenantStatus: "suspended",
    });
    let ran = false;
    const decision = await openAuthorisedSession(
      database,
      { authorizationHeader: `Bearer ${token()}`, jwt },
      async () => {
        ran = true;
        return "ran";
      },
    );
    expect(decision).toEqual({ ok: false, reason: "tenant_suspended" });
    expect(ran).toBe(false);
    expect(database.sql).toContain("ROLLBACK");
    expect(database.sql).not.toContain("COMMIT");
  });

  it("allows an explicit recovery session when the tenant is suspended", async () => {
    const database = client({
      mappedId: userAccountId,
      memberships: [activeMembership],
      tenantStatus: "suspended",
    });
    const decision = await openAuthorisedSession(
      database,
      {
        authorizationHeader: `Bearer ${token()}`,
        requestedOperatingBusinessId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        allowSuspendedTenant: true,
        jwt,
      },
      async (context) => context.tenantStatus,
    );
    expect(decision).toBe("suspended");
    expect(database.sql).toContain("COMMIT");
    expect(database.sql.some((statement) => statement.includes("actor_may_operate_business"))).toBe(
      false,
    );
  });

  it("rolls back a failed statement and hides database detail", async () => {
    const database = client({
      mappedId: userAccountId,
      memberships: [activeMembership],
      failOn: "tenant_memberships",
    });
    await expect(
      openAuthorisedSession(
        database,
        { authorizationHeader: `Bearer ${token()}`, jwt },
        async () => "ran",
      ),
    ).rejects.toThrow("Authorised session failed");
    expect(database.sql).toContain("ROLLBACK");
    expect(database.sql.join("\n")).not.toContain("database detail");
  });
});

describe("listAuthorisedTenants", () => {
  it("returns provision-only failure when subject is not mapped", async () => {
    const database = client({ mappedId: null });
    const result = await listAuthorisedTenants(database, {
      authorizationHeader: `Bearer ${token()}`,
      jwt,
    });
    expect(result).toEqual({ ok: false, reason: "account_not_provisioned" });
    expect(database.sql).not.toContain("authorised_tenant_labels");
  });

  it("returns legal names for active memberships without selecting a tenant", async () => {
    const database = client({
      mappedId: userAccountId,
      tenantLabels: [{ tenant_id: tenantId, legal_name: "Assurance Legal Ltd" }],
    });
    const result = await listAuthorisedTenants(database, {
      authorizationHeader: `Bearer ${token()}`,
      jwt,
    });
    expect(result).toEqual({
      ok: true,
      tenants: [{ tenantId, legalName: "Assurance Legal Ltd" }],
    });
    expect(database.sql.some((statement) => statement.includes("authorised_tenant_labels"))).toBe(
      true,
    );
  });
});
