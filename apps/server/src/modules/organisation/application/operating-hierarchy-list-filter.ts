import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { currentOperatingBusinessId } from "./operating-context-enforcement";

/** Restrict hierarchy list endpoints to the session operating business when set. */
export async function operatingBusinessRowFilter(
  client: SessionQueryClient,
  params: unknown[],
  options:
    | { kind: "business_id"; column: string }
    | { kind: "scope"; typeColumn: string; idColumn: string },
): Promise<string> {
  const operating = await currentOperatingBusinessId(client);
  if (!operating) {
    return "";
  }
  if (options.kind === "business_id") {
    params.push(operating);
    return ` AND ${options.column} = $${params.length}::uuid`;
  }
  params.push(operating);
  void params[params.length - 1];
  return ` AND bomi.scope_within_operating_business(${options.typeColumn}, ${options.idColumn})`;
}

/** Users with workforce or access grants scoped within the operating business. */
export async function operatingBusinessDirectoryFilterSql(
  client: SessionQueryClient,
  params: unknown[],
  userAccountColumn = "ua.id",
): Promise<string> {
  const operating = await currentOperatingBusinessId(client);
  if (!operating) {
    return "";
  }
  params.push(operating);
  void params[params.length - 1];
  return ` AND (
    EXISTS (
      SELECT 1 FROM workforce_members AS wm
       WHERE wm.tenant_id = bomi.current_tenant_id()
         AND wm.user_account_id = ${userAccountColumn}
         AND wm.status = 'active'
         AND bomi.scope_within_operating_business(wm.scope_type, wm.scope_id)
    )
    OR EXISTS (
      SELECT 1 FROM access_permission_grants AS g
       WHERE g.tenant_id = bomi.current_tenant_id()
         AND g.actor_user_account_id = ${userAccountColumn}
         AND g.status = 'active'
         AND bomi.scope_within_operating_business(g.scope_type, g.scope_id)
    )
  )`;
}

/** Tenant-wide grant rows stay visible; business-scoped rows must sit under the operating business. */
export async function operatingBusinessGrantScopeFilterSql(
  client: SessionQueryClient,
  scopeTypeColumn: string,
  scopeIdColumn: string,
): Promise<string> {
  const operating = await currentOperatingBusinessId(client);
  if (!operating) {
    return "";
  }
  void operating;
  return ` AND (
    (${scopeTypeColumn} = 'tenant' AND ${scopeIdColumn} IS NULL)
    OR bomi.scope_within_operating_business(${scopeTypeColumn}, ${scopeIdColumn})
  )`;
}

const GRANT_AUDIT_OBJECT_TYPES_SQL = `
  'access_permission_grants',
  'module_access_grants',
  'industry_module_activations',
  'workforce_permission_grants',
  'workflow_permission_grants',
  'evidence_permission_grants',
  'finance_permission_grants',
  'procurement_permission_grants',
  'inventory_permission_grants',
  'asset_permission_grants',
  'fb_permission_grants',
  'reporting_permission_grants',
  'ai_permission_grants',
  'hospitality_permission_grants',
  'construction_permission_grants',
  'commerce_permission_grants',
  'recruitment_permission_grants',
  'apps_permission_grants',
  'moments_permission_grants'
`;

export async function operatingBusinessGrantAuditFilterSql(
  client: SessionQueryClient,
): Promise<string> {
  const operating = await currentOperatingBusinessId(client);
  if (!operating) {
    return "";
  }
  void operating;
  return ` AND (
    object_type NOT IN (${GRANT_AUDIT_OBJECT_TYPES_SQL})
    OR (COALESCE(payload->>'scope_type', '') = 'tenant' AND NULLIF(payload->>'scope_id', '') IS NULL)
    OR bomi.scope_within_operating_business(
      COALESCE(NULLIF(payload->>'scope_type', ''), 'tenant'),
      CASE
        WHEN payload->>'scope_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          THEN (payload->>'scope_id')::uuid
        ELSE NULL
      END
    )
  )`;
}