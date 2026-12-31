import type { PermissionGrantTable } from "./require-permission";

/** Industry module grant tables created via POST permission-grants (not access/module-access routes). */
export const INDUSTRY_MODULE_PERMISSION_GRANT_TABLES = [
  "fb_permission_grants",
  "hospitality_permission_grants",
  "construction_permission_grants",
] as const satisfies readonly PermissionGrantTable[];

export type IndustryModulePermissionGrantTable =
  (typeof INDUSTRY_MODULE_PERMISSION_GRANT_TABLES)[number];

export function isIndustryModulePermissionGrantTable(
  table: string,
): table is IndustryModulePermissionGrantTable {
  return (INDUSTRY_MODULE_PERMISSION_GRANT_TABLES as readonly string[]).includes(table);
}