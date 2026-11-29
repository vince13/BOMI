import { authoriseTenantRequest } from "./authorise-tenant-request";

const user = "user-a";
const tenantA = "tenant-a";

describe("authoriseTenantRequest", () => {
  it("does not treat a tenant header as authentication", async () => {
    const decision = await authoriseTenantRequest({
      authorizationHeader: undefined,
      requestedTenantId: tenantA,
      verifier: { verify: async () => ({ userAccountId: user }) },
      memberships: {
        listForUser: async () => [{ tenantId: tenantA, userAccountId: user, status: "active" }],
      },
    });
    expect(decision).toEqual({ ok: false, reason: "unauthenticated" });
  });

  it("rejects a valid user who asks for a tenant they do not belong to", async () => {
    const decision = await authoriseTenantRequest({
      authorizationHeader: "Bearer good-token",
      requestedTenantId: "tenant-b",
      verifier: { verify: async () => ({ userAccountId: user }) },
      memberships: {
        listForUser: async () => [{ tenantId: tenantA, userAccountId: user, status: "active" }],
      },
    });
    expect(decision).toEqual({ ok: false, reason: "tenant_not_authorised" });
  });
});
