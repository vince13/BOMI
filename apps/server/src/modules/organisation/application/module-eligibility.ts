import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { grantTableForPermissionCode } from "./permission-grant-table";
import type { PermissionScopeType } from "./require-permission";

export const INDUSTRY_MODULE_CODES = [
  "food_and_beverage",
  "hospitality",
  "construction",
] as const;

export type IndustryModuleCode = (typeof INDUSTRY_MODULE_CODES)[number];

const INDUSTRY_MODULE_SET = new Set<string>(INDUSTRY_MODULE_CODES);

const PREFIX_TO_INDUSTRY_MODULE: readonly [string, IndustryModuleCode][] = [
  ["food_and_beverage.", "food_and_beverage"],
  ["fb.", "food_and_beverage"],
  ["hospitality.", "hospitality"],
  ["construction.", "construction"],
];

export function industryModuleForPermissionCode(code: string): IndustryModuleCode | null {
  for (const [prefix, moduleCode] of PREFIX_TO_INDUSTRY_MODULE) {
    if (code.startsWith(prefix)) {
      return moduleCode;
    }
  }
  return null;
}

export function industryModuleForDutyScope(dutyScope: string | null | undefined): IndustryModuleCode | null {
  if (!dutyScope || dutyScope === "shared") {
    return null;
  }
  if (INDUSTRY_MODULE_SET.has(dutyScope)) {
    return dutyScope as IndustryModuleCode;
  }
  return null;
}

export function moduleEligibilityEnforced(): boolean {
  return process.env.BOMI_ENFORCE_MODULE_ELIGIBILITY !== "0";
}

/** Core operational permissions are not gated by industry module activation (MB-WP10 §6). */
export function isCorePermissionCode(code: string): boolean {
  if (industryModuleForPermissionCode(code)) {
    return false;
  }
  try {
    grantTableForPermissionCode(code);
    return true;
  } catch {
    return false;
  }
}

export function permissionEligibleForActiveModules(
  permissionCode: string,
  activeModules: ReadonlySet<string>,
  dutyScope?: string | null,
): boolean {
  const fromDuty = industryModuleForDutyScope(dutyScope);
  const fromPrefix = industryModuleForPermissionCode(permissionCode);
  const industryModule = fromDuty ?? fromPrefix;
  if (!industryModule) {
    return isCorePermissionCode(permissionCode);
  }
  return activeModules.has(industryModule);
}

export async function activeIndustryModulesAtBusiness(
  client: SessionQueryClient,
  businessId: string,
): Promise<Set<string>> {
  const result = await client.query<{ module_code: string }>(
    `SELECT module_code
       FROM industry_module_activations
      WHERE tenant_id = bomi.current_tenant_id()
        AND scope_type = 'business'
        AND scope_id = $1::uuid
        AND status = 'active'`,
    [businessId],
  );
  return new Set(result.rows.map((row) => row.module_code));
}

export async function assertPermissionsEligibleAtScope(
  client: SessionQueryClient,
  scopeType: PermissionScopeType,
  scopeId: string | null,
  permissionCodes: readonly string[],
  dutyScopesByCode?: ReadonlyMap<string, string | null>,
): Promise<void> {
  if (!moduleEligibilityEnforced()) {
    return;
  }
  if (scopeType !== "business" || !scopeId) {
    return;
  }
  const active = await activeIndustryModulesAtBusiness(client, scopeId);
  const ineligible: string[] = [];
  for (const code of permissionCodes) {
    const dutyScope = dutyScopesByCode?.get(code);
    if (!permissionEligibleForActiveModules(code, active, dutyScope)) {
      ineligible.push(code);
    }
  }
  if (ineligible.length === 0) {
    return;
  }
  throw new ApiException(
    400,
    "permission_not_eligible",
    `These permissions are not eligible for the business activities registered at this scope: ${ineligible.join(", ")}.`,
  );
}