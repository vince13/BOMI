import type { TenantAccessFailure, TenantAccessSuccess } from "@bomi/contracts";
import { resolveAuthorisedTenant, type TenantMembership } from "@bomi/permissions";

export interface MembershipLookup {
  listForUser(userAccountId: string): Promise<readonly TenantMembership[]>;
}

export class MembershipLookupNotConfiguredError extends Error {
  constructor() {
    super(
      "Tenant membership lookup is not configured. No database has been provisioned for this process.",
    );
    this.name = "MembershipLookupNotConfiguredError";
  }
}

export interface IdentityVerifier {
  verify(token: string): Promise<{ userAccountId: string } | null>;
}

export class IdentityVerifierNotConfiguredError extends Error {
  constructor() {
    super("Supabase Auth verification is not configured.");
    this.name = "IdentityVerifierNotConfiguredError";
  }
}

/**
 * Pure tenant decision for a caller-supplied verifier and membership list.
 * It does not check a JWT, open a transaction, or read the database.
 * Tenant data goes through openAuthorisedSession.
 */
export async function authoriseTenantRequest(input: {
  authorizationHeader: string | undefined;
  requestedTenantId?: string | null;
  verifier: IdentityVerifier;
  memberships: MembershipLookup;
}): Promise<TenantAccessSuccess | TenantAccessFailure> {
  const token = readBearerToken(input.authorizationHeader);
  if (!token) {
    return { ok: false, reason: "unauthenticated" };
  }

  let identity: { userAccountId: string } | null;
  try {
    identity = await input.verifier.verify(token);
  } catch (error) {
    if (error instanceof IdentityVerifierNotConfiguredError) {
      return { ok: false, reason: "identity_not_configured" };
    }
    throw error;
  }
  if (!identity) {
    return { ok: false, reason: "unauthenticated" };
  }

  let records: readonly TenantMembership[];
  try {
    records = await input.memberships.listForUser(identity.userAccountId);
  } catch (error) {
    if (error instanceof MembershipLookupNotConfiguredError) {
      return { ok: false, reason: "membership_lookup_not_configured" };
    }
    throw error;
  }

  return resolveAuthorisedTenant({
    authenticatedUserAccountId: identity.userAccountId,
    requestedTenantId: input.requestedTenantId,
    memberships: records,
  });
}

function readBearerToken(header: string | undefined): string | null {
  if (!header) {
    return null;
  }
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) {
    return null;
  }
  return token;
}
