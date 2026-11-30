import type { TenantAccessFailure, TenantAccessSuccess } from "@bomi/contracts";
import { resolveAuthorisedTenant, type TenantMembership } from "@bomi/permissions";
import { IdentityVerifierNotConfiguredError } from "../../modules/tenants/application/authorise-tenant-request";
import { verifySupabaseAccessToken } from "../auth/verify-supabase-jwt";

export interface SessionQueryClient {
  query<Row extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[],
  ): Promise<{ rows: Row[]; rowCount?: number | null }>;
}

/**
 * Verifies the bearer token, then opens one transaction as bomi_app.
 * The actor id comes from bomi.user_account_for_subject, not from the client.
 * set_config uses the transaction-local form. The role change is LOCAL too.
 */
export async function openAuthorisedSession(
  client: SessionQueryClient,
  input: {
    authorizationHeader: string | undefined;
    requestedTenantId?: string | null;
    jwtSecret: string | undefined;
  },
): Promise<TenantAccessSuccess | TenantAccessFailure> {
  const secret = input.jwtSecret?.trim();
  if (!secret) {
    return { ok: false, reason: "identity_not_configured" };
  }
  const token = readBearerToken(input.authorizationHeader);
  if (!token) {
    return { ok: false, reason: "unauthenticated" };
  }
  const verified = verifySupabaseAccessToken(token, secret);
  if (!verified) {
    return { ok: false, reason: "unauthenticated" };
  }

  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL ROLE bomi_app");
    const mapped = await client.query<{ id: string | null }>(
      "SELECT bomi.user_account_for_subject($1::uuid) AS id",
      [verified.subject],
    );
    const userAccountId = mapped.rows[0]?.id ?? null;
    if (!userAccountId) {
      await client.query("ROLLBACK");
      return { ok: false, reason: "unauthenticated" };
    }
    await client.query("SELECT set_config('bomi.user_account_id', $1, true)", [userAccountId]);
    const memberships = await client.query<{
      tenant_id: string;
      user_account_id: string;
      status: TenantMembership["status"];
    }>("SELECT tenant_id, user_account_id, status FROM tenant_memberships");
    const decision = resolveAuthorisedTenant({
      authenticatedUserAccountId: userAccountId,
      requestedTenantId: input.requestedTenantId,
      memberships: memberships.rows.map((row) => ({
        tenantId: row.tenant_id,
        userAccountId: row.user_account_id,
        status: row.status,
      })),
    });
    await client.query("COMMIT");
    return decision;
  } catch (error) {
    await client.query("ROLLBACK");
    if (error instanceof IdentityVerifierNotConfiguredError) {
      return { ok: false, reason: "identity_not_configured" };
    }
    throw new Error("Authorised session failed");
  }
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
