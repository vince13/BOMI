import type { EffectivePermission } from "./organisation.server";

/** Tenant-root lifecycle authority: tenant-scoped access.manage_grants or shared.manage_organisation. */
export function hasTenantRootLifecycleAuthority(
  permissions: readonly EffectivePermission[],
): boolean {
  return permissions.some(
    (p) =>
      (p.code === "access.manage_grants" || p.code === "shared.manage_organisation") &&
      p.scope_type === "tenant" &&
      p.scope_id == null,
  );
}

export function hasManageGrantsAtTenant(permissions: readonly EffectivePermission[]): boolean {
  return permissions.some(
    (p) => p.code === "access.manage_grants" && p.scope_type === "tenant" && p.scope_id == null,
  );
}

export function hasInitiateBusinessActivationAtTenant(
  permissions: readonly EffectivePermission[],
): boolean {
  return permissions.some(
    (p) =>
      p.code === "shared.initiate_business_activation" &&
      p.scope_type === "tenant" &&
      p.scope_id == null,
  );
}

/**
 * Option A (BL01-PROD-001): Tenant-root `access.manage_grants` (or explicit tenant-root
 * `shared.initiate_business_activation`) authorises initiating Model A and Model B
 * business activations. Business-scoped `access.manage_grants` does not qualify.
 */
export function canInitiateBusinessActivationAtTenant(
  permissions: readonly EffectivePermission[],
): boolean {
  return (
    hasManageGrantsAtTenant(permissions) ||
    hasInitiateBusinessActivationAtTenant(permissions)
  );
}

export interface LinkedBusinessActivationSummary {
  id: string;
  arrangement: string;
  status: string;
  initiator_user_account_id: string;
  owner_confirmed_at: string | null;
  provisioned_tenant_id: string | null;
}

/**
 * Mirrors server `assertMayActivateOnboarding`: either tenant-root `access.manage_grants`,
 * or the confirmed Model A initiating owner holding `shared.initiate_business_activation`.
 */
export function canActivateOnboardingSession(
  permissions: readonly EffectivePermission[],
  context: {
    ownUserAccountId: string;
    linkedActivation?: LinkedBusinessActivationSummary | null;
  },
): boolean {
  if (hasManageGrantsAtTenant(permissions)) return true;
  const linked = context.linkedActivation;
  if (
    linked &&
    linked.arrangement === "model_a" &&
    Boolean(linked.owner_confirmed_at) &&
    Boolean(context.ownUserAccountId) &&
    linked.initiator_user_account_id === context.ownUserAccountId &&
    hasInitiateBusinessActivationAtTenant(permissions)
  ) {
    return true;
  }
  return false;
}

/** D-3 scoped profile administration check mirroring `bomi.current_actor_may_manage_organisation_profile`. */
export function canManageOrganisationProfileAtScope(
  permissions: readonly EffectivePermission[],
  scopeType: string,
  scopeId: string | null,
  owningBusinessId?: string | null,
): boolean {
  return permissions.some(
    (p) =>
      (p.code === "access.manage_grants" || p.code === "shared.manage_organisation") &&
      ((p.scope_type === "tenant" && p.scope_id == null) ||
        (scopeType !== "tenant" && p.scope_type === scopeType && p.scope_id === scopeId) ||
        ((scopeType === "brand" || scopeType === "branch" || scopeType === "location") &&
          Boolean(owningBusinessId) &&
          p.scope_type === "business" &&
          p.scope_id === owningBusinessId)),
  );
}

export function hasOrganisationProfileAdminAnywhere(
  permissions: readonly EffectivePermission[],
): boolean {
  return permissions.some(
    (p) => p.code === "access.manage_grants" || p.code === "shared.manage_organisation",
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
