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

/**
 * Module eligibility enforcement is fail-closed in all non-test runtimes.
 * `BOMI_ENFORCE_MODULE_ELIGIBILITY=0` is honoured only when `NODE_ENV === "test"`
 * for controlled automated testing; production and staging cannot be weakened.
 * Database-layer RLS/trigger helpers in migration 0095 remain fail-closed.
 */
export function moduleEligibilityEnforced(): boolean {
  if (process.env.NODE_ENV !== "test") {
    return true;
  }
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

/**
 * Active industry modules governing a grant scope. Business and legal-entity scopes
 * are exact; brand/branch/location scopes use the exact node or the owning business;
 * tenant scope has no activation rows and therefore fails closed for module duties.
 */
export async function activeIndustryModulesAtScope(
  client: SessionQueryClient,
  scopeType: PermissionScopeType,
  scopeId: string | null,
): Promise<Set<string>> {
  if (scopeType === "tenant" || !scopeId) {
    return new Set();
  }
  if (scopeType === "business") {
    return activeIndustryModulesAtBusiness(client, scopeId);
  }
  const result = await client.query<{ module_code: string }>(
    `SELECT DISTINCT activation.module_code
       FROM industry_module_activations AS activation
      WHERE activation.tenant_id = bomi.current_tenant_id()
        AND activation.status = 'active'
        AND (
          (activation.scope_type = $1 AND activation.scope_id = $2::uuid)
          OR (
            $1 IN ('brand', 'branch', 'location')
            AND activation.scope_type = 'business'
            AND activation.scope_id = bomi.scope_business_id(
              bomi.current_tenant_id(),
              $1,
              $2::uuid
            )
          )
        )`,
    [scopeType, scopeId],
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
  if (!moduleEligibilityEnforced() || permissionCodes.length === 0) {
    return;
  }
  const active = await activeIndustryModulesAtScope(client, scopeType, scopeId);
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
