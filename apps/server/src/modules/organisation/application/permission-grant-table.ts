import type { PermissionGrantTable } from "./require-permission";
import type { PermissionScopeType } from "./require-permission";

/** Shared authority duties are catalogue entries, not module grants. */
export function isGrantablePermissionCode(code: string): boolean {
  try {
    grantTableForPermissionCode(code);
    return true;
  } catch {
    return false;
  }
}

export function grantTableForPermissionCode(code: string): PermissionGrantTable {
  if (code.startsWith("access.")) return "access_permission_grants";
  if (code.startsWith("workflow.")) return "workflow_permission_grants";
  if (code.startsWith("workforce.")) return "workforce_permission_grants";
  if (code.startsWith("evidence.") || code === "audit.read") return "evidence_permission_grants";
  if (code.startsWith("finance.")) return "finance_permission_grants";
  if (code.startsWith("procurement.")) return "procurement_permission_grants";
  if (code.startsWith("inventory.")) return "inventory_permission_grants";
  if (code.startsWith("asset.")) return "asset_permission_grants";
  if (code.startsWith("food_and_beverage.")) return "fb_permission_grants";
  if (code.startsWith("reporting.")) return "reporting_permission_grants";
  if (code.startsWith("ai.")) return "ai_permission_grants";
  if (code.startsWith("hospitality.")) return "hospitality_permission_grants";
  if (code.startsWith("construction.")) return "construction_permission_grants";
  if (code.startsWith("commerce.")) return "commerce_permission_grants";
  if (code.startsWith("recruitment.")) return "recruitment_permission_grants";
  if (code.startsWith("apps.")) return "apps_permission_grants";
  if (code.startsWith("moments.")) return "moments_permission_grants";
  throw new Error(`No grant table mapping for permission code: ${code}`);
}

/** Resolve scope for a catalogue code within a role template application. */
export function resolveGrantScopeForCode(
  code: string,
  templateScopeKind: "tenant" | "business",
  businessScopeId: string | null,
  anchorBusinessScopeId: string | null = null,
): { scopeType: PermissionScopeType; scopeId: string | null } {
  if (code === "audit.read") {
    return { scopeType: "tenant", scopeId: null };
  }
  if (
    templateScopeKind === "tenant" &&
    (code.startsWith("workforce.") || code.startsWith("recruitment.")) &&
    anchorBusinessScopeId
  ) {
    return { scopeType: "business", scopeId: anchorBusinessScopeId };
  }
  if (templateScopeKind === "tenant") {
    return { scopeType: "tenant", scopeId: null };
  }
  if (!businessScopeId) {
    throw new Error("Business scope id is required for this template.");
  }
  return { scopeType: "business", scopeId: businessScopeId };
}
