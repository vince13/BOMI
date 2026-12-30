import type { VendorProcurementPromotionScope } from "./forms-schema";
import { can, type EffectivePermission, type NodeChoice } from "./organisation.server";

export function vendorProcurementPromotionScopes(
  permissions: readonly EffectivePermission[],
  nodes: readonly NodeChoice[],
): VendorProcurementPromotionScope[] {
  return nodes
    .filter((node) => can(permissions, "procurement.manage_suppliers", node))
    .map((node) => ({
      scopeType: node.scopeType,
      scopeId: node.id,
      label: `${node.name} (${node.scopeType.replaceAll("_", " ")})`,
    }));
}