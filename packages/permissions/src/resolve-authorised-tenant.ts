export type MembershipStatus = "active" | "suspended" | "revoked";

export interface TenantMembership {
  tenantId: string;
  userAccountId: string;
  status: MembershipStatus;
}

export type TenantAccessDenial =
  | "unauthenticated"
  | "no_active_membership"
  | "tenant_not_authorised"
  | "tenant_selection_required";

export type TenantAccessDecision =
  { ok: true; tenantId: string } | { ok: false; reason: TenantAccessDenial };

/**
 * Decides which tenant a request may act in.
 * The requested tenant id is a selection, not proof of membership.
 * A missing authenticated user never falls through to a client-supplied tenant.
 */
export function resolveAuthorisedTenant(input: {
  authenticatedUserAccountId: string | null;
  requestedTenantId?: string | null;
  memberships: readonly TenantMembership[];
}): TenantAccessDecision {
  if (!input.authenticatedUserAccountId) {
    return { ok: false, reason: "unauthenticated" };
  }

  const active = input.memberships.filter(
    (membership) =>
      membership.userAccountId === input.authenticatedUserAccountId &&
      membership.status === "active",
  );

  if (active.length === 0) {
    return { ok: false, reason: "no_active_membership" };
  }

  const requested = input.requestedTenantId?.trim() || null;
  if (!requested) {
    if (active.length === 1) {
      return { ok: true, tenantId: active[0].tenantId };
    }
    return { ok: false, reason: "tenant_selection_required" };
  }

  const match = active.find((membership) => membership.tenantId === requested);
  if (!match) {
    return { ok: false, reason: "tenant_not_authorised" };
  }
  return { ok: true, tenantId: match.tenantId };
}
