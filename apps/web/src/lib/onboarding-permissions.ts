import type { EffectivePermission } from "./organisation.server";

export function hasManageGrantsAtTenant(permissions: readonly EffectivePermission[]): boolean {
  return permissions.some(
    (p) => p.code === "access.manage_grants" && p.scope_type === "tenant" && p.scope_id == null,
  );
}

export function hasAuditReadAtTenant(permissions: readonly EffectivePermission[]): boolean {
  return permissions.some(
    (p) => p.code === "audit.read" && p.scope_type === "tenant" && p.scope_id == null,
  );
}

export function hasWorkforceManageEmploymentAtTenant(
  permissions: readonly EffectivePermission[],
): boolean {
  return permissions.some(
    (p) =>
      p.code === "workforce.manage_employment" &&
      p.scope_type === "tenant" &&
      p.scope_id == null,
  );
}

export function mayProvisionTenantLogins(permissions: readonly EffectivePermission[]): boolean {
  if (hasManageGrantsAtTenant(permissions) || hasWorkforceManageEmploymentAtTenant(permissions)) {
    return true;
  }
  return permissions.some((p) => p.code === "workforce.manage_employment" && p.scope_type === "business");
}

export function hasWorkflowOnScope(
  permissions: readonly EffectivePermission[],
  code: "workflow.submit" | "workflow.approve",
  scopeType: string,
  scopeId: string | null,
): boolean {
  return permissions.some(
    (permission) =>
      permission.code === code &&
      permission.scope_type === scopeType &&
      (scopeType === "tenant" ? permission.scope_id == null : permission.scope_id === scopeId),
  );
}
