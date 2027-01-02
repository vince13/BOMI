import type { NavGroup } from "../components/app-frame/nav-config";

export interface PermissionCodeLike {
  code: string;
  scope_type?: string;
  scope_id?: string | null;
}

/**
 * Module visibility is any-of: a user who holds a permission at any scope sees
 * the module. Exact-scope behaviour is still enforced by the API and RLS.
 */
export const MODULE_ACCESS: ReadonlyArray<{
  prefix: string;
  anyOf: readonly string[];
  tenantScope?: boolean;
}> = [
  { prefix: "/", anyOf: [] },
  {
    prefix: "/moments",
    anyOf: [
      "moments.events.manage",
      "moments.media.moderate",
      "moments.gallery.manage",
      "moments.media.download",
    ],
  },
  {
    prefix: "/apps",
    anyOf: [
      "apps.catalogue.read",
      "apps.install",
      "apps.manage",
      "apps.configure",
      "apps.placements.manage",
      "apps.publish",
      "apps.uninstall",
    ],
  },
  {
    prefix: "/management",
    anyOf: [
      "workforce.read",
      "access.manage_grants",
      "shared.manage_organisation",
      "recruitment.read",
      "recruitment.manage",
    ],
  },
  {
    prefix: "/management/organisation",
    anyOf: ["workforce.read", "access.manage_grants", "shared.manage_organisation"],
  },
  {
    prefix: "/management/people",
    anyOf: ["workforce.read", "workforce.manage_employment", "access.manage_grants"],
  },
  { prefix: "/management/access", anyOf: ["access.manage_grants"], tenantScope: true },
  {
    prefix: "/management/recruitment",
    anyOf: ["recruitment.read", "recruitment.manage", "recruitment.hire"],
  },
  { prefix: "/workflow", anyOf: ["workflow.read", "workflow.submit", "workflow.approve"] },
  { prefix: "/forms", anyOf: ["workflow.read", "workflow.submit", "workflow.approve"] },
  { prefix: "/evidence", anyOf: ["evidence.read", "audit.read"] },
  { prefix: "/reporting", anyOf: ["reporting.read"] },
  {
    prefix: "/intelligence",
    anyOf: [
      "ai.read",
      "ai.manage_providers",
      "ai.run_task",
      "ai.review_output",
      "ai.register_model",
      "ai.record_analysis",
      "ai.test_providers",
      "ai.manage_budgets",
      "ai.manage_schedules",
      "ai.submit_workflow",
      "ai.view_usage",
    ],
  },
  { prefix: "/finance", anyOf: ["finance.read"] },
  { prefix: "/procurement", anyOf: ["procurement.read"] },
  { prefix: "/inventory", anyOf: ["inventory.read"] },
  { prefix: "/assets", anyOf: ["asset.read"] },
  {
    prefix: "/storefront",
    anyOf: [
      "commerce.storefront.write",
      "commerce.catalogue.read",
      "commerce.delivery.write",
      "commerce.order.read",
      "commerce.notification.read",
      "commerce.payment.read",
    ],
  },
  { prefix: "/orders", anyOf: ["commerce.order.read", "commerce.order.manage"] },
  { prefix: "/food-and-beverage", anyOf: ["food_and_beverage.read"] },
  { prefix: "/hospitality", anyOf: ["hospitality.read"] },
  { prefix: "/construction", anyOf: ["construction.read"] },
  {
    prefix: "/onboarding",
    anyOf: [
      "access.manage_grants",
      "shared.manage_organisation",
      "shared.initiate_business_activation",
    ],
    tenantScope: true,
  },
  {
    prefix: "/businesses/add",
    anyOf: ["access.manage_grants", "shared.initiate_business_activation"],
    tenantScope: true,
  },
];

export function permissionCodeSet(
  permissions: readonly PermissionCodeLike[] | null | undefined,
): Set<string> {
  return new Set((permissions ?? []).map((permission) => permission.code));
}

function matchesPrefix(pathname: string, prefix: string): boolean {
  if (prefix === "/") return pathname === "/";
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** The most specific module rule for a path; unknown paths are allowed by the UI. */
export function moduleAccessFor(
  pathname: string,
): { prefix: string; anyOf: readonly string[]; tenantScope?: boolean } | undefined {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return [...MODULE_ACCESS]
    .filter((rule) => matchesPrefix(clean, rule.prefix))
    .sort((a, b) => b.prefix.length - a.prefix.length)[0];
}

export function canAccessPath(
  pathname: string,
  permissions: readonly PermissionCodeLike[] | null | undefined,
  available = true,
): boolean {
  if (!available) return true;
  const rule = moduleAccessFor(pathname);
  if (!rule || rule.anyOf.length === 0) return true;
  const list = permissions ?? [];
  return rule.anyOf.some((code) =>
    list.some(
      (permission) =>
        permission.code === code &&
        (!rule.tenantScope || (permission.scope_type === "tenant" && permission.scope_id === null)),
    ),
  );
}

export function filterNavGroups(
  groups: readonly NavGroup[],
  permissions: readonly PermissionCodeLike[] | null | undefined,
  available = true,
): NavGroup[] {
  if (!available) return [...groups];
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canAccessPath(item.href, permissions, available)),
    }))
    .filter((group) => group.items.length > 0);
}
