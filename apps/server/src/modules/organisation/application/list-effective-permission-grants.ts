import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { moduleEligibilityEnforced } from "./module-eligibility";

const PERMISSION_GRANT_TABLES = [
  "access_permission_grants",
  "workforce_permission_grants",
  "workflow_permission_grants",
  "evidence_permission_grants",
  "finance_permission_grants",
  "procurement_permission_grants",
  "inventory_permission_grants",
  "asset_permission_grants",
  "fb_permission_grants",
  "reporting_permission_grants",
  "ai_permission_grants",
  "hospitality_permission_grants",
  "construction_permission_grants",
  "commerce_permission_grants",
  "recruitment_permission_grants",
  "apps_permission_grants",
  "moments_permission_grants",
] as const;

export type EffectivePermissionGrantRow = {
  code: string;
  scope_type: string;
  scope_id: string | null;
  source: string;
};

export interface EffectivePermissionGrantFilter {
  actorUserAccountId: string;
  scopeType?: string;
  scopeId?: string;
}

export async function listEffectivePermissionGrants(
  client: SessionQueryClient,
  filter: EffectivePermissionGrantFilter,
): Promise<EffectivePermissionGrantRow[]> {
  const scopeClause =
    filter.scopeType === "tenant"
      ? " AND access_grant.scope_type = 'tenant' AND access_grant.scope_id IS NULL"
      : filter.scopeType && filter.scopeId
        ? " AND access_grant.scope_type = $2 AND access_grant.scope_id = $3::uuid"
        : "";
  const params: unknown[] = [filter.actorUserAccountId];
  if (filter.scopeType && filter.scopeType !== "tenant" && filter.scopeId) {
    params.push(filter.scopeType, filter.scopeId);
  }
  const present = await client.query<{ table_name: string }>(
    `SELECT table_name
       FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = ANY($1::text[])`,
    [PERMISSION_GRANT_TABLES],
  );
  const tables = PERMISSION_GRANT_TABLES.filter((table) =>
    present.rows.some((row) => row.table_name === table),
  );
  if (tables.length === 0) return [];
  const eligibilityClause = moduleEligibilityEnforced()
    ? `
          AND bomi.permission_grant_eligible_at_scope(
            permission.code,
            permission.duty_scope,
            access_grant.scope_type,
            access_grant.scope_id
          )`
    : "";
  const union = tables
    .map(
      (table) =>
        `SELECT permission.code, access_grant.scope_type, access_grant.scope_id, '${table}' AS source
         FROM ${table} AS access_grant
         JOIN permissions AS permission ON permission.id = access_grant.permission_id
        WHERE access_grant.tenant_id = bomi.current_tenant_id()
          AND access_grant.actor_user_account_id = $1::uuid
          AND access_grant.status = 'active'${eligibilityClause}${scopeClause}`,
    )
    .join(" UNION ALL ");
  const result = await client.query<EffectivePermissionGrantRow>(
    `${union} ORDER BY code, scope_type, scope_id`,
    params,
  );
  return result.rows;
}

export async function effectivePermissionsForSessionActor(
  client: SessionQueryClient,
): Promise<EffectivePermissionGrantRow[]> {
  const actor = await client.query<{ id: string }>(
    `SELECT bomi.current_user_account_id()::text AS id`,
  );
  const actorUserAccountId = actor.rows[0]?.id;
  if (!actorUserAccountId) return [];
  return listEffectivePermissionGrants(client, { actorUserAccountId });
}
