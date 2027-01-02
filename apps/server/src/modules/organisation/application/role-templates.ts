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
  "finance.record_payment",
  "inventory.count",
  "procurement.match_invoice",
  "reporting.read",
  "reporting.record_exception",
  "reporting.review_exception",
  "evidence.read",
  "evidence.capture",
] as const;

/** M6 pilot: finance/procurement clerk (payment + match; no journal post). */
export const BUSINESS_PILOT_FINANCE_CLERK_CODES = [
  "finance.read",
  "finance.record_invoice",
  "finance.record_payment",
  "procurement.read",
  "procurement.match_invoice",
] as const;

/** M6 pilot: physical stock counter (count only; adjustments separate). */
export const BUSINESS_PILOT_INVENTORY_COUNTER_CODES = [
  "inventory.read",
  "inventory.count",
] as const;

/** M6 pilot: exception recorder (not reviewer). */
export const BUSINESS_PILOT_EXCEPTION_RECORDER_CODES = [
  "reporting.read",
  "reporting.record_exception",
] as const;

/** M6 pilot: independent exception reviewer. */
export const BUSINESS_PILOT_EXCEPTION_REVIEWER_CODES = [
  "reporting.read",
  "reporting.review_exception",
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

/** Construction C1–C3 operational bootstrap (not C4–C12 deferred capabilities). */
export const BUSINESS_CONSTRUCTION_OPERATIONS_ADMIN_CODES = [
  "construction.read",
  "construction.manage_projects",
  "construction.manage_sites",
  "construction.manage_scope",
  "construction.manage_schedule",
  "construction.record_progress",
  "construction.verify_progress",
  "construction.record_delay",
  "workflow.read",
  "workflow.submit",
  "workforce.read",
  "evidence.read",
  "evidence.capture",
  "reporting.read",
] as const;

const BUSINESS_HOSPITALITY_READ_CODES = ["hospitality.read", "reporting.read"] as const;

/** Business-scoped App Hub administration bundle. */
export const BUSINESS_APPS_ADMIN_CODES = [
  "apps.catalogue.read",
  "apps.install",
  "apps.manage",
  "apps.configure",
  "apps.placements.manage",
  "apps.publish",
  "apps.uninstall",
] as const;

/** Business-scoped BOMI Moments administration bundle. */
export const BUSINESS_MOMENTS_ADMIN_CODES = [
  "moments.events.manage",
  "moments.media.moderate",
  "moments.gallery.manage",
  "moments.media.download",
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
  {
    id: "business_pilot_finance_clerk",
    label: "Pilot finance clerk",
    description:
      "Record invoices and payments and link receipts to invoices. Does not post journals or approve workflow.",
    scopeKind: "business",
    permissionCodes: BUSINESS_PILOT_FINANCE_CLERK_CODES,
  },
  {
    id: "business_pilot_inventory_counter",
    label: "Pilot inventory counter",
    description: "Record stock counts at one business. Counts do not change on-hand stock.",
    scopeKind: "business",
    permissionCodes: BUSINESS_PILOT_INVENTORY_COUNTER_CODES,
  },
  {
    id: "business_pilot_exception_recorder",
    label: "Pilot exception recorder",
    description: "Record operational exceptions against existing records.",
    scopeKind: "business",
    permissionCodes: BUSINESS_PILOT_EXCEPTION_RECORDER_CODES,
  },
  {
    id: "business_pilot_exception_reviewer",
    label: "Pilot exception reviewer",
    description: "Review exceptions recorded by a different actor.",
    scopeKind: "business",
    permissionCodes: BUSINESS_PILOT_EXCEPTION_REVIEWER_CODES,
  },
  {
    id: "business_construction_operations_admin",
    label: "Construction operations administrator",
    description:
      "Construction C1–C3 project, site, scope, schedule, and progress duties at one business. Does not include deferred C4–C12 product depth.",
    scopeKind: "business",
    permissionCodes: BUSINESS_CONSTRUCTION_OPERATIONS_ADMIN_CODES,
  },
  {
    id: "business_hospitality_read",
    label: "Hospitality read access",
    description: "Read hospitality records at one business where the module is active.",
    scopeKind: "business",
    permissionCodes: BUSINESS_HOSPITALITY_READ_CODES,
  },
  {
    id: "business_apps_admin",
    label: "App Hub administrator",
    description:
      "Install, configure, manage, place, publish and uninstall BOMI applications at one business.",
    scopeKind: "business",
    permissionCodes: BUSINESS_APPS_ADMIN_CODES,
  },
  {
    id: "business_moments_admin",
    label: "BOMI Moments administrator",
    description:
      "Manage BOMI Moments events, guest upload access, moderation and galleries at one business.",
    scopeKind: "business",
    permissionCodes: BUSINESS_MOMENTS_ADMIN_CODES,
  },
] as const;

/** Permission codes added in M6 for idempotent grant backfill on existing pilot admins. */
export const M6_PILOT_ADMIN_GRANT_DELTA_CODES = [
  "finance.record_payment",
  "inventory.count",
  "procurement.match_invoice",
  "reporting.read",
  "reporting.record_exception",
  "reporting.review_exception",
  "evidence.read",
  "evidence.capture",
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