import { resolveAuthorisedTenant } from "./resolve-authorised-tenant";

const user = "user-a";
const tenantA = "tenant-a";
const tenantB = "tenant-b";

describe("resolveAuthorisedTenant", () => {
  it("rejects a tenant id when nobody is authenticated", () => {
    const decision = resolveAuthorisedTenant({
      authenticatedUserAccountId: null,
      requestedTenantId: tenantA,
      memberships: [{ tenantId: tenantA, userAccountId: user, status: "active" }],
    });
    expect(decision).toEqual({ ok: false, reason: "unauthenticated" });
  });

  it("uses the only active membership when the client names no tenant", () => {
    const decision = resolveAuthorisedTenant({
      authenticatedUserAccountId: user,
      requestedTenantId: null,
      memberships: [{ tenantId: tenantA, userAccountId: user, status: "active" }],
    });
    expect(decision).toEqual({ ok: true, tenantId: tenantA });
  });

  it("refuses to guess when the user belongs to more than one tenant", () => {
    const decision = resolveAuthorisedTenant({
      authenticatedUserAccountId: user,
      memberships: [
        { tenantId: tenantA, userAccountId: user, status: "active" },
        { tenantId: tenantB, userAccountId: user, status: "active" },
      ],
    });
    expect(decision).toEqual({ ok: false, reason: "tenant_selection_required" });
  });

  it("accepts a requested tenant only when membership is active", () => {
    const decision = resolveAuthorisedTenant({
      authenticatedUserAccountId: user,
      requestedTenantId: tenantB,
      memberships: [
        { tenantId: tenantA, userAccountId: user, status: "active" },
        { tenantId: tenantB, userAccountId: user, status: "suspended" },
      ],
    });
    expect(decision).toEqual({ ok: false, reason: "tenant_not_authorised" });
  });

  it("ignores another user's memberships", () => {
    const decision = resolveAuthorisedTenant({
      authenticatedUserAccountId: user,
      requestedTenantId: tenantB,
      memberships: [{ tenantId: tenantB, userAccountId: "someone-else", status: "active" }],
    });
    expect(decision).toEqual({ ok: false, reason: "no_active_membership" });
  });
});
