import { Injectable } from "@nestjs/common";
import type { TenantAccessFailure, TenantAccessFailureReason } from "@bomi/contracts";
import { ApiException, DatabaseNotConfiguredError } from "../../api/api-exception";
import {
  listAuthorisedOperatingContexts,
  listAuthorisedTenants,
  openAuthorisedSession,
  type AuthorisedOperatingContextSummary,
  type AuthorisedTenantSummary,
  type AuthorisedWorkContext,
  type SessionQueryClient,
} from "./authorised-session";
import { DatabasePool } from "./database-pool";

const TENANT_FAILURES = new Set<TenantAccessFailureReason>([
  "unauthenticated",
  "account_not_provisioned",
  "no_active_membership",
  "tenant_not_authorised",
  "tenant_selection_required",
  "tenant_suspended",
  "operating_business_not_authorised",
  "identity_not_configured",
  "membership_lookup_not_configured",
  "request_role_not_permitted",
]);

export interface RequestLike {
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, unknown>;
}

export interface AuthorisedSessionOptions {
  allowSuspendedTenant?: boolean;
}

@Injectable()
export class AuthorisedRequestRunner {
  constructor(private readonly database: DatabasePool) {}

  async withSession<T>(
    request: RequestLike,
    work: (context: AuthorisedWorkContext) => Promise<T>,
    options?: AuthorisedSessionOptions,
  ): Promise<T> {
    let connection: Awaited<ReturnType<DatabasePool["acquire"]>> | null = null;
    let destroy = false;
    try {
      connection = await this.database.acquire();
      const result = await openAuthorisedSession(
        connection.client,
        {
          authorizationHeader: headerValue(request.headers["authorization"]),
          requestedTenantId: requestedTenantId(request),
          requestedOperatingBusinessId: requestedOperatingBusinessId(request),
          allowSuspendedTenant: options?.allowSuspendedTenant === true,
          jwt: jwtSettings(),
        },
        work,
      );
      if (isTenantAccessFailure(result)) {
        throw mapTenantFailure(result);
      }
      return result;
    } catch (error) {
      destroy = true;
      if (error instanceof ApiException) {
        throw error;
      }
      if (error instanceof DatabaseNotConfiguredError) {
        throw new ApiException(503, "database_not_configured", "Database is not configured.");
      }
      throw error;
    } finally {
      connection?.release(destroy);
    }
  }

  async listOperatingContexts(
    request: RequestLike,
  ): Promise<readonly AuthorisedOperatingContextSummary[]> {
    let connection: Awaited<ReturnType<DatabasePool["acquire"]>> | null = null;
    let destroy = false;
    try {
      connection = await this.database.acquire();
      const result = await listAuthorisedOperatingContexts(connection.client, {
        authorizationHeader: headerValue(request.headers["authorization"]),
        jwt: jwtSettings(),
      });
      if (!result.ok) {
        throw mapTenantFailure(result);
      }
      return result.contexts;
    } catch (error) {
      destroy = true;
      if (error instanceof ApiException) {
        throw error;
      }
      if (error instanceof DatabaseNotConfiguredError) {
        throw new ApiException(503, "database_not_configured", "Database is not configured.");
      }
      throw error;
    } finally {
      connection?.release(destroy);
    }
  }

  async listTenants(request: RequestLike): Promise<readonly AuthorisedTenantSummary[]> {
    let connection: Awaited<ReturnType<DatabasePool["acquire"]>> | null = null;
    let destroy = false;
    try {
      connection = await this.database.acquire();
      const result = await listAuthorisedTenants(connection.client, {
        authorizationHeader: headerValue(request.headers["authorization"]),
        jwt: jwtSettings(),
      });
      if (!result.ok) {
        throw mapTenantFailure(result);
      }
      return result.tenants;
    } catch (error) {
      destroy = true;
      if (error instanceof ApiException) {
        throw error;
      }
      if (error instanceof DatabaseNotConfiguredError) {
        throw new ApiException(503, "database_not_configured", "Database is not configured.");
      }
      throw error;
    } finally {
      connection?.release(destroy);
    }
  }
}

export function headerValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

function requestedTenantId(request: RequestLike): string | null {
  const header = headerValue(request.headers["x-tenant-id"]);
  if (header?.trim()) {
    return header.trim();
  }
  const query = request.query?.tenantId;
  if (typeof query === "string" && query.trim()) {
    return query.trim();
  }
  return null;
}

function requestedOperatingBusinessId(request: RequestLike): string | null {
  const header = headerValue(request.headers["x-operating-business-id"]);
  if (header?.trim()) {
    return header.trim();
  }
  const query = request.query?.operatingBusinessId;
  if (typeof query === "string" && query.trim()) {
    return query.trim();
  }
  return null;
}

function jwtSettings() {
  return {
    secret: process.env.SUPABASE_JWT_SECRET,
    issuer: process.env.SUPABASE_JWT_ISSUER,
    audience: process.env.SUPABASE_JWT_AUDIENCE ?? "authenticated",
  };
}

function isTenantAccessFailure(value: unknown): value is TenantAccessFailure {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as { ok?: unknown; reason?: unknown };
  return (
    record.ok === false &&
    typeof record.reason === "string" &&
    TENANT_FAILURES.has(record.reason as TenantAccessFailureReason)
  );
}

function mapTenantFailure(failure: TenantAccessFailure): ApiException {
  if (failure.reason === "unauthenticated") {
    return new ApiException(401, "unauthenticated", "Authentication is required.");
  }
  if (failure.reason === "account_not_provisioned") {
    return new ApiException(
      403,
      "account_not_provisioned",
      "This sign-in is not linked to an active BOMI account. Contact your administrator.",
    );
  }
  if (failure.reason === "identity_not_configured") {
    return new ApiException(503, "identity_not_configured", "Authentication is not configured.");
  }
  if (failure.reason === "membership_lookup_not_configured") {
    return new ApiException(
      503,
      "membership_lookup_not_configured",
      "Membership lookup is not configured.",
    );
  }
  if (failure.reason === "no_active_membership" || failure.reason === "tenant_selection_required") {
    return new ApiException(403, failure.reason, "No active membership for this request.");
  }
  if (failure.reason === "tenant_not_authorised") {
    return new ApiException(403, "tenant_not_authorised", "The selected tenant is not authorised.");
  }
  if (failure.reason === "tenant_suspended") {
    return new ApiException(
      403,
      "tenant_suspended",
      "This organisation is currently suspended. Contact your organisation administrator.",
    );
  }
  if (failure.reason === "operating_business_not_authorised") {
    return new ApiException(
      403,
      "operating_business_not_authorised",
      "The selected business is not authorised for this session.",
    );
  }
  return new ApiException(403, failure.reason, "The request role is not permitted.");
}

export type { SessionQueryClient };
