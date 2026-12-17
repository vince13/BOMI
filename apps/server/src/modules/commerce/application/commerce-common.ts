import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

export type CommercePermissionCode =
  | "commerce.catalogue.read"
  | "commerce.catalogue.write"
  | "commerce.catalogue.publish"
  | "commerce.price.write"
  | "commerce.availability.write"
  | "commerce.media.write"
  | "commerce.delivery.write"
  | "commerce.storefront.write"
  | "commerce.order.read"
  | "commerce.order.manage"
  | "commerce.notification.read"
  | "commerce.notification.operate"
  | "commerce.payment.read"
  | "commerce.payment.configure"
  | "commerce.payment.operate"
  | "commerce.payment.connect"
  | "commerce.payment.exception";

export async function requireCommercePermission(
  client: SessionQueryClient,
  permissionCode: CommercePermissionCode,
  businessId: string | null,
): Promise<void> {
  const result = await client.query<{ allowed: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM commerce_permission_grants AS access_grant
       JOIN permissions AS permission ON permission.id = access_grant.permission_id
       WHERE access_grant.tenant_id = bomi.current_tenant_id()
         AND access_grant.actor_user_account_id = bomi.current_user_account_id()
         AND permission.code = $1
         AND access_grant.status = 'active'
         AND (
           (access_grant.scope_type = 'tenant' AND access_grant.scope_id IS NULL)
           OR (access_grant.scope_type = 'business' AND access_grant.scope_id = $2::uuid)
         )
     ) AS allowed`,
    [permissionCode, businessId],
  );
  if (result.rows[0]?.allowed !== true) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
}

export async function currentActorId(client: SessionQueryClient): Promise<string> {
  const result = await client.query<{ actor: string | null }>(
    "SELECT bomi.current_user_account_id() AS actor",
  );
  const actor = result.rows[0]?.actor;
  if (!actor) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  return actor;
}

export async function currentTenantId(client: SessionQueryClient): Promise<string> {
  const result = await client.query<{ tenant: string | null }>(
    "SELECT bomi.current_tenant_id() AS tenant",
  );
  const tenant = result.rows[0]?.tenant;
  if (!tenant) {
    throw new ApiException(503, "tenant_context_missing", "Tenant context is not available.");
  }
  return tenant;
}

export async function recordAudit(
  client: SessionQueryClient,
  input: {
    action: string;
    objectType: string;
    objectId: string | null;
    payload?: Record<string, unknown>;
    actorUserAccountId?: string | null;
  },
): Promise<void> {
  await client.query("SELECT bomi.record_commerce_audit($1, $2, $3::uuid, $4::jsonb)", [
    input.action,
    input.objectType,
    input.objectId,
    JSON.stringify(input.payload ?? {}),
  ]);
}

export function commerceDatabaseError(error: unknown, fallbackMessage: string): never {
  const record =
    typeof error === "object" && error !== null ? (error as Record<string, unknown>) : {};
  const code = typeof record.code === "string" ? record.code : "";
  const message = typeof record.message === "string" ? record.message : "";
  if (code === "42501") {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  if (code === "23505") {
    throw new ApiException(409, "commerce_conflict", "A conflicting record already exists.");
  }
  if (code === "23503" || code === "23514" || code === "23502" || code === "22P02") {
    throw new ApiException(400, "validation_failed", fallbackMessage);
  }
  if (code === "40001") {
    throw new ApiException(409, "commerce_conflict", "The record changed. Reload and retry.");
  }
  if (message.includes("storefront")) {
    throw new ApiException(400, "validation_failed", fallbackMessage);
  }
  throw error;
}

export function iso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export function isoRequired(value: unknown): string {
  return iso(value) ?? new Date(0).toISOString();
}

export function numberOrZero(value: unknown): number {
  return typeof value === "number" ? value : Number(value ?? 0);
}

export function objectOrEmpty(value: unknown): Record<string, unknown> {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

export function toMinor(value: unknown): number {
  return Math.round(Number(value ?? 0));
}
