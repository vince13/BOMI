/** Named permission bundles for IMPL-018 access administration (catalogue codes only). */

export type RoleTemplateScopeKind = "tenant" | "business";

export interface RoleTemplateDefinition {
  id: string;
  label: string;
  description: string;
  scopeKind: RoleTemplateScopeKind;
  permissionCodes: readonly string[];
}

/** Tenant-level grants for the initial business administrator after activation. */
export const TENANT_BOOTSTRAP_ADMIN_ACCESS_CODES = [
  "access.manage_grants",
  "workflow.read",
  "workflow.submit",
  "workflow.approve",
  "workforce.read",
  "workforce.manage_structure",
  "workforce.manage_employment",
  "audit.read",
] as const;

/** Business-scoped operational grants for F&B pilot administrator. */
export const BUSINESS_BOOTSTRAP_FB_ADMIN_CODES = [
  "access.manage_grants",
  "food_and_beverage.read",
  "food_and_beverage.manage_catalogue",
  "food_and_beverage.record_service",
  "food_and_beverage.manage_production",
  "food_and_beverage.record_waste",
  "food_and_beverage.record_dispatch",
  "food_and_beverage.record_return",
  "inventory.read",
  "inventory.manage",
  "inventory.move",
  "inventory.adjust",
  "procurement.read",
  "procurement.request",
  "procurement.order",
  "procurement.receive",
  "finance.read",
  "finance.manage_accounts",
  "finance.post",
  "finance.record_invoice",
] as const;

const BUSINESS_FB_KITCHEN_OPERATOR_CODES = [
  "food_and_beverage.read",
  "food_and_beverage.record_service",
  "food_and_beverage.manage_production",
  "food_and_beverage.record_waste",
  "inventory.read",
  "inventory.move",
] as const;

const BUSINESS_FB_SERVICE_CODES = [
  "food_and_beverage.read",
  "food_and_beverage.record_service",
  "food_and_beverage.record_dispatch",
  "food_and_beverage.record_return",
] as const;

export const ROLE_TEMPLATES: readonly RoleTemplateDefinition[] = [
  {
    id: "tenant_bootstrap_admin",
    label: "Tenant bootstrap administrator",
    description:
      "Tenant-wide access administration, workflow, workforce structure, and audit read. Matches post-activation bootstrap for the first administrator.",
    scopeKind: "tenant",
    permissionCodes: TENANT_BOOTSTRAP_ADMIN_ACCESS_CODES,
  },
  {
    id: "business_fb_operations_admin",
    label: "F&B operations administrator",
    description:
      "Full food & beverage, inventory, procurement, and finance operational permissions at one business node. Matches activation bootstrap for a pilot site.",
    scopeKind: "business",
    permissionCodes: BUSINESS_BOOTSTRAP_FB_ADMIN_CODES,
  },
  {
    id: "business_fb_kitchen_operator",
    label: "F&B kitchen operator",
    description: "Kitchen service, production, waste, and stock movement at one business.",
    scopeKind: "business",
    permissionCodes: BUSINESS_FB_KITCHEN_OPERATOR_CODES,
  },
  {
    id: "business_fb_service_staff",
    label: "F&B service staff",
    description: "Service orders, dispatch, and returns at one business.",
    scopeKind: "business",
    permissionCodes: BUSINESS_FB_SERVICE_CODES,
  },
] as const;

export function getRoleTemplate(templateId: string): RoleTemplateDefinition | undefined {
  return ROLE_TEMPLATES.find((template) => template.id === templateId);
}

export function listRoleTemplateSummaries() {
  return ROLE_TEMPLATES.map(({ id, label, description, scopeKind, permissionCodes }) => ({
    id,
    label,
    description,
    scopeKind,
    permissionCount: permissionCodes.length,
    permissionCodes: [...permissionCodes],
  }));
}