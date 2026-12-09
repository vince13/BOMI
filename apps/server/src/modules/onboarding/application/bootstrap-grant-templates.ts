/** Role templates for IMPL-018 activation — existing permission codes only. */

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