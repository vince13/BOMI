import { INDUSTRY_MODULE_OPTIONS } from "./access-admin.server";

const PREFIX_TO_MODULE: readonly [string, string][] = [
  ["food_and_beverage.", "food_and_beverage"],
  ["fb.", "food_and_beverage"],
  ["hospitality.", "hospitality"],
  ["construction.", "construction"],
];

export function industryModuleForPermissionCode(code: string): string | null {
  for (const [prefix, moduleCode] of PREFIX_TO_MODULE) {
    if (code.startsWith(prefix)) {
      return moduleCode;
    }
  }
  return null;
}

export function activeModulesForBusiness(
  activations: readonly { scope_type?: unknown; scope_id?: unknown; module_code?: unknown; status?: unknown }[],
  businessId: string,
): Set<string> {
  const active = new Set<string>();
  for (const row of activations) {
    if (row.status !== "active") continue;
    if (row.scope_type !== "business") continue;
    if (String(row.scope_id) !== businessId) continue;
    active.add(String(row.module_code));
  }
  return active;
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

export function eligibleIndustryModuleIds(
  activations: readonly { scope_type?: unknown; scope_id?: unknown; module_code?: unknown; status?: unknown }[],
  businessId: string,
): string[] {
  const active = activeModulesForBusiness(activations, businessId);
  return INDUSTRY_MODULE_OPTIONS.map((option) => option.id).filter((id) => active.has(id));
}