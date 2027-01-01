import type { EffectivePermission } from "./organisation.server";

export function hasManageGrantsAtTenant(permissions: readonly EffectivePermission[]): boolean {
  return permissions.some(
    (p) => p.code === "access.manage_grants" && p.scope_type === "tenant" && p.scope_id == null,
  );
}

/** True when the actor holds access.manage_grants at any exact scope (tenant or node). */
export function hasManageGrantsAtAnyScope(permissions: readonly EffectivePermission[]): boolean {
  return permissions.some((p) => p.code === "access.manage_grants");
}

/** Exact-scope or tenant-root delegation, matching backend requireAccessManageGrants. */
export function canManageGrantsAtScope(
  permissions: readonly EffectivePermission[],
  scopeType: string,
  scopeId: string | null,
): boolean {
  return permissions.some(
    (p) =>
      p.code === "access.manage_grants" &&
      ((p.scope_type === "tenant" && p.scope_id == null) ||
        (p.scope_type === scopeType && p.scope_id === scopeId)),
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
      p.code === "workforce.manage_employment" && p.scope_type === "tenant" && p.scope_id == null,
  );
}

/** Matches DB `bomi.actor_may_provision_tenant_membership()` – tenant scope only. */
export function mayProvisionTenantLogins(permissions: readonly EffectivePermission[]): boolean {
  return hasManageGrantsAtTenant(permissions) || hasWorkforceManageEmploymentAtTenant(permissions);
}

function workflowGrantMatchesScope(
  permission: EffectivePermission,
  code: "workflow.submit" | "workflow.approve",
  scopeType: string,
  scopeId: string | null,
): boolean {
  if (permission.code !== code) return false;
  if (permission.scope_type === scopeType) {
    return scopeType === "tenant" ? permission.scope_id == null : permission.scope_id === scopeId;
  }
  if (scopeType !== "tenant" && permission.scope_type === "tenant" && permission.scope_id == null) {
    return true;
  }
  return false;
}

export function hasWorkflowOnScope(
  permissions: readonly EffectivePermission[],
  code: "workflow.submit" | "workflow.approve",
  scopeType: string,
  scopeId: string | null,
): boolean {
  return permissions.some((permission) =>
    workflowGrantMatchesScope(permission, code, scopeType, scopeId),
  );
}
