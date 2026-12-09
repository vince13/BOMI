/**
 * G-INDUSTRY post-flight: F&B + hospitality + construction operational grants
 * at assurance business — separate from G-C4 (12 finance/procurement/inventory codes).
 */
import {
  G_C4_BUSINESS,
  G_C4_TENANT,
  G_C4_ADMIN_USER_ACCOUNT,
  verifyEffectivePermissionsAtBusiness,
  verifySqlGrantCodes,
  fetchEffectivePermissionsApi,
} from "./g-c4-postflight.mjs";

export { G_C4_BUSINESS, G_C4_TENANT, G_C4_ADMIN_USER_ACCOUNT };
export { verifyEffectivePermissionsAtBusiness, verifySqlGrantCodes, fetchEffectivePermissionsApi };

export const G_INDUSTRY_EXPECTED_PERMISSION_CODES = [
  "food_and_beverage.read",
  "food_and_beverage.manage_catalogue",
  "food_and_beverage.record_service",
  "food_and_beverage.manage_production",
  "food_and_beverage.record_waste",
  "food_and_beverage.record_dispatch",
  "food_and_beverage.record_return",
  "hospitality.read",
  "hospitality.manage_rooms",
  "hospitality.record_reservation",
  "hospitality.record_stay",
  "hospitality.record_guest",
  "hospitality.record_housekeeping",
  "construction.read",
  "construction.manage_projects",
  "construction.manage_sites",
  "construction.manage_scope",
  "construction.record_progress",
  "construction.verify_progress",
  "construction.record_delay",
  "construction.manage_boq",
  "construction.manage_budget",
];

export const G_INDUSTRY_SQL_GRANT_CODES_QUERY = `
SELECT p.code
FROM fb_permission_grants AS g
JOIN permissions AS p ON p.id = g.permission_id
WHERE g.tenant_id = $1::uuid AND g.actor_user_account_id = $2::uuid
  AND g.scope_type = 'business' AND g.scope_id = $3::uuid AND g.status = 'active'
UNION
SELECT p.code
FROM hospitality_permission_grants AS g
JOIN permissions AS p ON p.id = g.permission_id
WHERE g.tenant_id = $1::uuid AND g.actor_user_account_id = $2::uuid
  AND g.scope_type = 'business' AND g.scope_id = $3::uuid AND g.status = 'active'
UNION
SELECT p.code
FROM construction_permission_grants AS g
JOIN permissions AS p ON g.permission_id = p.id
WHERE g.tenant_id = $1::uuid AND g.actor_user_account_id = $2::uuid
  AND g.scope_type = 'business' AND g.scope_id = $3::uuid AND g.status = 'active'
ORDER BY 1;
`;

/**
 * @param {import('pg').Client} client
 */
export async function runIndustrySqlGrantCodesPostflight(
  client,
  tenantId = G_C4_TENANT,
  adminUserAccountId = G_C4_ADMIN_USER_ACCOUNT,
  businessId = G_C4_BUSINESS,
) {
  const result = await client.query(G_INDUSTRY_SQL_GRANT_CODES_QUERY, [
    tenantId,
    adminUserAccountId,
    businessId,
  ]);
  const codes = result.rows.map((row) => row.code);
  const verification = verifySqlGrantCodes(codes, G_INDUSTRY_EXPECTED_PERMISSION_CODES);
  return { codes, verification };
}

/**
 * @param {{ apiBaseUrl: string; bearerToken: string; tenantId: string; businessId?: string }} opts
 */
export async function runIndustryApiEffectivePermissionsPostflight(opts) {
  const rows = await fetchEffectivePermissionsApi(opts);
  const verification = verifyEffectivePermissionsAtBusiness(
    rows,
    opts.businessId ?? G_C4_BUSINESS,
    G_INDUSTRY_EXPECTED_PERMISSION_CODES,
  );
  return { rows, verification };
}