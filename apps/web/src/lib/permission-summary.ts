export type PermissionCategory = "read" | "change" | "approve" | "admin";

export interface SummaryPermission {
  code: string;
  name: string;
}

export const PERMISSION_CATEGORY_LABELS: Record<PermissionCategory, string> = {
  read: "Read-only",
  change: "Can create or change",
  approve: "Can approve or review",
  admin: "Administrative",
};

export function permissionCategory(code: string): PermissionCategory {
  if (
    code === "access.manage_grants" ||
    code === "shared.manage_organisation" ||
    code === "shared.grant_module_access"
  ) {
    return "admin";
  }
  if (code === "audit.read" || code.endsWith(".read")) return "read";
  if (
    code.includes("approve") ||
    code.includes("review") ||
    code.includes("verify") ||
    code === "procurement.match_invoice"
  ) {
    return "approve";
  }
  return "change";
}

export function groupPermissionsByCategory(
  permissions: readonly SummaryPermission[],
): Record<PermissionCategory, SummaryPermission[]> {
  const grouped: Record<PermissionCategory, SummaryPermission[]> = {
    read: [],
    change: [],
    approve: [],
    admin: [],
  };
  for (const permission of permissions) {
    grouped[permissionCategory(permission.code)].push(permission);
  }
  return grouped;
}
