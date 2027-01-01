import { INDUSTRY_MODULE_OPTIONS } from "./access-admin.server";

const PREFIX_TO_MODULE: readonly [string, string][] = [
  ["food_and_beverage.", "food_and_beverage"],
  ["fb.", "food_and_beverage"],
  ["hospitality.", "hospitality"],
  ["construction.", "construction"],
];

export type ModuleActivationLike = {
  scope_type?: unknown;
  scope_id?: unknown;
  module_code?: unknown;
  status?: unknown;
};

export function industryModuleForPermissionCode(code: string): string | null {
  for (const [prefix, moduleCode] of PREFIX_TO_MODULE) {
    if (code.startsWith(prefix)) {
      return moduleCode;
    }
  }
  return null;
}

/**
 * Mirrors `bomi.module_active_for_grant_scope`: exact scope for business and
 * legal_entity; exact node or owning business for brand/branch/location;
 * tenant scope fails closed for module-gated duties.
 */
export function activeModulesForScope(
  activations: readonly ModuleActivationLike[],
  scopeType: string | null | undefined,
  scopeId: string | null | undefined,
  owningBusinessId?: string | null,
): Set<string> {
  const active = new Set<string>();
  if (!scopeType || !scopeId || scopeType === "tenant") {
    return active;
  }
  const keys = new Set<string>([`${scopeType}:${scopeId}`]);
  if (
    (scopeType === "brand" || scopeType === "branch" || scopeType === "location") &&
    owningBusinessId
  ) {
    keys.add(`business:${owningBusinessId}`);
  }
  for (const row of activations) {
    if (row.status !== "active") continue;
    if (keys.has(`${String(row.scope_type)}:${String(row.scope_id)}`)) {
      active.add(String(row.module_code));
    }
  }
  return active;
}

export function activeModulesForBusiness(
  activations: readonly ModuleActivationLike[],
  businessId: string,
): Set<string> {
  return activeModulesForScope(activations, "business", businessId);
}

export function permissionEligibleForBusinessActivities(
  code: string,
  activeModules: ReadonlySet<string>,
  dutyScope?: string,
): boolean {
  const industryFromDuty =
    dutyScope &&
    dutyScope !== "shared" &&
    INDUSTRY_MODULE_OPTIONS.some((option) => option.id === dutyScope)
      ? dutyScope
      : null;
  const industryModule = industryFromDuty ?? industryModuleForPermissionCode(code);
  if (!industryModule) {
    return true;
  }
  return activeModules.has(industryModule);
}

export const permissionEligibleForScopeActivities = permissionEligibleForBusinessActivities;

export function moduleAccessEligibleForScope(
  sourceModule: string,
  targetModule: string,
  activations: readonly ModuleActivationLike[],
  scopeType: string | null | undefined,
  scopeId: string | null | undefined,
  owningBusinessId?: string | null,
): boolean {
  const active = activeModulesForScope(activations, scopeType, scopeId, owningBusinessId);
  return active.has(sourceModule) && active.has(targetModule);
}

export function eligibleIndustryModuleIds(
  activations: readonly ModuleActivationLike[],
  businessId: string,
): string[] {
  const active = activeModulesForBusiness(activations, businessId);
  return INDUSTRY_MODULE_OPTIONS.map((option) => option.id).filter((id) => active.has(id));
}
