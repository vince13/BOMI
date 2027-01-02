import type { TenantAccessFailure, TenantAccessSuccess } from "@bomi/contracts";
import { resolveAuthorisedTenant, type TenantMembership } from "@bomi/permissions";
import { ApiException } from "../../api/api-exception";
import { readSupabaseJwtSettings, verifySupabaseAccessToken } from "../auth/verify-supabase-jwt";

const ACCOUNT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SessionQueryClient {
  query<Row extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[],
  ): Promise<{ rows: Row[]; rowCount?: number | null }>;
}

export class AuthorisedSessionError extends Error {
  constructor(
    readonly code?: string,
    message?: string,
  ) {
    super(message?.trim() || "Authorised session failed");
    this.name = "AuthorisedSessionError";
  }
}

export interface AuthorisedWorkContext {
  authority: TenantAccessSuccess;
  client: SessionQueryClient;
  tenantStatus: "active" | "suspended";
}

export interface AuthorisedSessionInput {
  authorizationHeader: string | undefined;
  requestedTenantId?: string | null;
  requestedOperatingBusinessId?: string | null;
  /**
   * Narrow recovery opt-in for BL-03 allow-listed routes only (session check and
   * tenant-root administrator recovery routes). Ordinary routes must NEVER set this.
   */
  allowSuspendedTenant?: boolean;
  jwt: {
    secret: string | undefined;
    issuer: string | undefined;
    audience: string | undefined;
  };
}

/**
 * Verifies the bearer token, then runs work inside one transaction as bomi_app.
 * The connection's session user must not be a superuser and must not bypass RLS.
 * The actor id comes from bomi.user_account_for_subject, not from the client.
 * set_config and SET ROLE are transaction-local. The connection is cleared before return.
 * Protected statements belong in work and must use the provided client.
 * If this function throws, discard the connection.
 */
export async function openAuthorisedSession<T>(
  client: SessionQueryClient,
  input: AuthorisedSessionInput,
  work: (context: AuthorisedWorkContext) => Promise<T>,
): Promise<T | TenantAccessFailure> {
  const settings = readSupabaseJwtSettings(input.jwt);
  if (!settings) {
    return { ok: false, reason: "identity_not_configured" };
  }
  const token = readBearerToken(input.authorizationHeader);
  if (!token) {
    return { ok: false, reason: "unauthenticated" };
  }
  const verified = await verifySupabaseAccessToken(token, settings);
  if (!verified) {
    return { ok: false, reason: "unauthenticated" };
  }

  const role = await client.query<{ rolsuper: boolean; rolbypassrls: boolean }>(
    "SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = session_user",
  );
  const sessionRole = role.rows[0];
  if (!sessionRole || sessionRole.rolsuper !== false || sessionRole.rolbypassrls !== false) {
    return { ok: false, reason: "request_role_not_permitted" };
  }

  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL ROLE bomi_app");
    const mapped = await client.query<{ id: string | null }>(
      "SELECT bomi.user_account_for_subject($1::uuid) AS id",
      [verified.subject],
    );
    const userAccountId = mapped.rows[0]?.id ?? null;
    if (!userAccountId || !ACCOUNT_ID.test(userAccountId)) {
      await client.query("ROLLBACK");
      return { ok: false, reason: "account_not_provisioned" };
    }
    await client.query("SELECT set_config('bomi.user_account_id', $1, false)", [""]);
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
    if (!decision.ok) {
      await client.query("ROLLBACK");
      return decision;
    }
    await client.query("SELECT set_config('bomi.tenant_id', $1, false)", [""]);
    await client.query("SELECT set_config('bomi.tenant_id', $1, true)", [decision.tenantId]);
    await client.query("SELECT set_config('bomi.operating_business_id', $1, false)", [""]);

    const tenantStatusRow = await client.query<{ status: string }>(
      "SELECT status FROM public.tenants WHERE id = bomi.current_tenant_id()",
    );
    const tenantStatus: "active" | "suspended" =
      tenantStatusRow.rows[0]?.status === "suspended" ? "suspended" : "active";
    if (tenantStatus === "suspended" && input.allowSuspendedTenant !== true) {
      await client.query("ROLLBACK");
      return { ok: false, reason: "tenant_suspended" };
    }

    const operatingBusinessId = readOperatingBusinessId(input.requestedOperatingBusinessId);
    if (operatingBusinessId && tenantStatus === "active") {
      const allowed = await client.query<{ ok: boolean }>(
        `SELECT bomi.actor_may_operate_business($1::uuid) AS ok`,
        [operatingBusinessId],
      );
      if (!allowed.rows[0]?.ok) {
        await client.query("ROLLBACK");
        return { ok: false, reason: "operating_business_not_authorised" };
      }
      await client.query("SELECT set_config('bomi.operating_business_id', $1, true)", [
        operatingBusinessId,
      ]);
    }
    const result = await work({ authority: decision, client, tenantStatus });
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // The transaction may already be aborted.
    }
    if (error instanceof ApiException) {
      throw error;
    }
    throw new AuthorisedSessionError(databaseErrorCode(error));
  } finally {
    await clearConnection(client);
  }
}

function readOperatingBusinessId(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed || !ACCOUNT_ID.test(trimmed)) {
    return null;
  }
  return trimmed;
}

async function clearConnection(client: SessionQueryClient): Promise<void> {
  try {
    await client.query("SELECT set_config('bomi.user_account_id', $1, false)", [""]);
    await client.query("SELECT set_config('bomi.tenant_id', $1, false)", [""]);
    await client.query("SELECT set_config('bomi.operating_business_id', $1, false)", [""]);
    await client.query("RESET ROLE");
  } catch {
    // Connection may still be aborted; pool will discard when destroy is set.
  }
}

function databaseErrorCode(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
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

export interface AuthorisedTenantSummary {
  tenantId: string;
  legalName: string;
}

export type AuthorisedTenantListResult =
  { ok: true; tenants: readonly AuthorisedTenantSummary[] } | TenantAccessFailure;

/**
 * Discovers active memberships without selecting a tenant. No domain table is
 * read. The same session-user safety check and actor mapping are used; tenant
 * selection remains explicit in openAuthorisedSession for every protected call.
 */
export type AuthorisedOperatingContextSummary = {
  tenantId: string;
  tenantLegalName: string;
  businessId: string;
  businessName: string;
  arrangement: "model_a" | "model_b";
  isBusinessOwner: boolean;
};

export type AuthorisedOperatingContextListResult =
  | { ok: true; contexts: readonly AuthorisedOperatingContextSummary[] }
  | TenantAccessFailure;

export async function listAuthorisedOperatingContexts(
  client: SessionQueryClient,
  input: Omit<AuthorisedSessionInput, "requestedTenantId" | "requestedOperatingBusinessId">,
): Promise<AuthorisedOperatingContextListResult> {
  const settings = readSupabaseJwtSettings(input.jwt);
  if (!settings) {
    return { ok: false, reason: "identity_not_configured" };
  }
  const token = readBearerToken(input.authorizationHeader);
  if (!token) {
    return { ok: false, reason: "unauthenticated" };
  }
  const verified = await verifySupabaseAccessToken(token, settings);
  if (!verified) {
    return { ok: false, reason: "unauthenticated" };
  }

  const role = await client.query<{ rolsuper: boolean; rolbypassrls: boolean }>(
    "SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = session_user",
  );
  const sessionRole = role.rows[0];
  if (!sessionRole || sessionRole.rolsuper !== false || sessionRole.rolbypassrls !== false) {
    return { ok: false, reason: "request_role_not_permitted" };
  }

  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL ROLE bomi_app");
    const mapped = await client.query<{ id: string | null }>(
      "SELECT bomi.user_account_for_subject($1::uuid) AS id",
      [verified.subject],
    );
    const userAccountId = mapped.rows[0]?.id ?? null;
    if (!userAccountId || !ACCOUNT_ID.test(userAccountId)) {
      await client.query("ROLLBACK");
      return { ok: false, reason: "account_not_provisioned" };
    }
    const rows = await client.query<{
      tenant_id: string;
      tenant_legal_name: string;
      business_id: string;
      business_name: string;
      arrangement: string;
      is_business_owner: boolean;
    }>(
      `SELECT tenant_id, tenant_legal_name, business_id, business_name, arrangement, is_business_owner
         FROM bomi.authorised_operating_contexts($1::uuid)`,
      [userAccountId],
    );
    const contexts = rows.rows.map((row) => ({
      tenantId: row.tenant_id,
      tenantLegalName: row.tenant_legal_name,
      businessId: row.business_id,
      businessName: row.business_name,
      arrangement: row.arrangement === "model_a" ? ("model_a" as const) : ("model_b" as const),
      isBusinessOwner: row.is_business_owner,
    }));
    await client.query("COMMIT");
    return { ok: true, contexts };
  } catch {
    try {
      await client.query("ROLLBACK");
    } catch {
      // The transaction may already be aborted.
    }
    throw new AuthorisedSessionError();
  } finally {
    await clearConnection(client);
  }
}

export async function listAuthorisedTenants(
  client: SessionQueryClient,
  input: Omit<AuthorisedSessionInput, "requestedTenantId" | "requestedOperatingBusinessId">,
): Promise<AuthorisedTenantListResult> {
  const settings = readSupabaseJwtSettings(input.jwt);
  if (!settings) {
    return { ok: false, reason: "identity_not_configured" };
  }
  const token = readBearerToken(input.authorizationHeader);
  if (!token) {
    return { ok: false, reason: "unauthenticated" };
  }
  const verified = await verifySupabaseAccessToken(token, settings);
  if (!verified) {
    return { ok: false, reason: "unauthenticated" };
  }

  const role = await client.query<{ rolsuper: boolean; rolbypassrls: boolean }>(
    "SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = session_user",
  );
  const sessionRole = role.rows[0];
  if (!sessionRole || sessionRole.rolsuper !== false || sessionRole.rolbypassrls !== false) {
    return { ok: false, reason: "request_role_not_permitted" };
  }

  await client.query("BEGIN");
  try {
    await client.query("SET LOCAL ROLE bomi_app");
    const mapped = await client.query<{ id: string | null }>(
      "SELECT bomi.user_account_for_subject($1::uuid) AS id",
      [verified.subject],
    );
    const userAccountId = mapped.rows[0]?.id ?? null;
    if (!userAccountId || !ACCOUNT_ID.test(userAccountId)) {
      await client.query("ROLLBACK");
      return { ok: false, reason: "account_not_provisioned" };
    }
    const labels = await client.query<{ tenant_id: string; legal_name: string }>(
      "SELECT tenant_id, legal_name FROM bomi.authorised_tenant_labels($1::uuid)",
      [userAccountId],
    );
    const tenants = labels.rows.map((row) => ({
      tenantId: row.tenant_id,
      legalName: row.legal_name,
    }));
    await client.query("COMMIT");
    return { ok: true, tenants };
  } catch {
    try {
      await client.query("ROLLBACK");
    } catch {
      // The transaction may already be aborted.
    }
    throw new AuthorisedSessionError();
  } finally {
    await clearConnection(client);
  }
}
