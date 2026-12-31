import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { assertScopeWithinOperatingBusiness } from "./operating-context-enforcement";
import {
  INDUSTRY_MODULE_PERMISSION_GRANT_TABLES,
  type IndustryModulePermissionGrantTable,
} from "./module-permission-grant-tables";
import { requireAccessManageGrants, type PermissionScopeType } from "./require-permission";

export type ModulePermissionGrantRow = {
  id: string;
  tenant_id: string;
  actor_user_account_id: string;
  permission_id: string;
  scope_type: string;
  scope_id: string;
  status: string;
  owner_user_account_id: string;
  grant_table: IndustryModulePermissionGrantTable;
};

async function findModulePermissionGrant(
  client: SessionQueryClient,
  grantId: string,
): Promise<ModulePermissionGrantRow | null> {
  for (const table of INDUSTRY_MODULE_PERMISSION_GRANT_TABLES) {
    const result = await client.query<ModulePermissionGrantRow>(
      `SELECT id, tenant_id, actor_user_account_id, permission_id, scope_type, scope_id,
              status, owner_user_account_id, '${table}' AS grant_table
         FROM ${table}
        WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
      [grantId],
    );
    if (result.rows[0]) {
      return result.rows[0];
    }
  }
  return null;
}

export async function revokeModulePermissionGrant(
  client: SessionQueryClient,
  grantId: string,
): Promise<{ id: string; status: "revoked"; alreadyRevoked: boolean; grantTable: string }> {
  const row = await findModulePermissionGrant(client, grantId);
  if (!row) {
    throw new ApiException(404, "grant_not_found", "Grant not found.");
  }
  await requireAccessManageGrants(
    client,
    row.scope_type as "tenant" | "legal_entity" | "business" | "brand" | "branch" | "location",
    row.scope_id,
  );
  if (row.status === "revoked") {
    return {
      id: row.id,
      status: "revoked",
      alreadyRevoked: true,
      grantTable: row.grant_table,
    };
  }
  if (row.status !== "active") {
    throw new ApiException(400, "grant_not_active", "Only active grants can be revoked.");
  }

  await client.query(
    `UPDATE ${row.grant_table}
        SET status = 'revoked', updated_at = now()
      WHERE id = $1::uuid
        AND tenant_id = bomi.current_tenant_id()
        AND status = 'active'`,
    [grantId],
  );

  return {
    id: row.id,
    status: "revoked",
    alreadyRevoked: false,
    grantTable: row.grant_table,
  };
}

export async function listModulePermissionGrantsForSession(
  client: SessionQueryClient,
  scopeFilterSql: string,
): Promise<
  Array<
    ModulePermissionGrantRow & {
      permission_code: string;
    }
  >
> {
  const parts = INDUSTRY_MODULE_PERMISSION_GRANT_TABLES.map(
    (table) =>
      `SELECT g.id, g.tenant_id, g.actor_user_account_id, g.permission_id, g.scope_type,
              g.scope_id, g.status, g.owner_user_account_id, '${table}' AS grant_table,
              p.code AS permission_code
         FROM ${table} AS g
         JOIN permissions AS p ON p.id = g.permission_id
        WHERE g.tenant_id = bomi.current_tenant_id()${scopeFilterSql}`,
  );
  const result = await client.query(
    `${parts.join(" UNION ALL ")} ORDER BY actor_user_account_id, permission_code, status, id`,
  );
  return result.rows as Array<ModulePermissionGrantRow & { permission_code: string }>;
}