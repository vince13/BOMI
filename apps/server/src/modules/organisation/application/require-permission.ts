import type { OrganisationNodeType } from "@bomi/contracts";
import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { assertScopeWithinOperatingBusiness } from "./operating-context-enforcement";
import { moduleEligibilityEnforced } from "./module-eligibility";

export type PermissionScopeType = "tenant" | OrganisationNodeType;
export type PermissionGrantTable =
  | "access_permission_grants"
  | "workforce_permission_grants"
  | "workflow_permission_grants"
  | "evidence_permission_grants"
  | "finance_permission_grants"
  | "procurement_permission_grants"
  | "inventory_permission_grants"
  | "asset_permission_grants"
  | "fb_permission_grants"
  | "hospitality_permission_grants"
  | "construction_permission_grants"
  | "ai_permission_grants"
  | "reporting_permission_grants"
  | "commerce_permission_grants"
  | "recruitment_permission_grants"
  | "apps_permission_grants"
  | "moments_permission_grants";

const allowedTables = new Set<PermissionGrantTable>([
  "access_permission_grants",
  "workforce_permission_grants",
  "workflow_permission_grants",
  "evidence_permission_grants",
  "finance_permission_grants",
  "procurement_permission_grants",
  "inventory_permission_grants",
  "asset_permission_grants",
  "fb_permission_grants",
  "hospitality_permission_grants",
  "construction_permission_grants",
  "ai_permission_grants",
  "reporting_permission_grants",
  "commerce_permission_grants",
  "recruitment_permission_grants",
  "apps_permission_grants",
  "moments_permission_grants",
]);

export interface PermissionRequirement {
  table?: PermissionGrantTable;
  permissionCode: string;
  scopeType: PermissionScopeType;
  scopeId: string | null;
}

function moduleEligibilitySql(enforced: boolean): string {
  return enforced
    ? ` AND bomi.permission_grant_eligible_at_scope(
            permission.code,
            permission.duty_scope,
            access_grant.scope_type,
            access_grant.scope_id
          )`
    : "";
}

/** Fail-closed API check. The database still enforces RLS and trigger checks. */
export async function requirePermission(
  client: SessionQueryClient,
  requirement: PermissionRequirement,
): Promise<void> {
  const table = requirement.table ?? "access_permission_grants";
  if (!allowedTables.has(table)) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  const result = await client.query<{ allowed: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM ${table} AS access_grant
       JOIN permissions AS permission ON permission.id = access_grant.permission_id
       WHERE access_grant.tenant_id = bomi.current_tenant_id()
         AND access_grant.actor_user_account_id = bomi.current_user_account_id()
         AND permission.code = $1
         AND access_grant.scope_type = $2
         AND access_grant.scope_id IS NOT DISTINCT FROM $3::uuid
         AND access_grant.status = 'active'${moduleEligibilitySql(moduleEligibilityEnforced())}
     ) AS allowed`,
    [requirement.permissionCode, requirement.scopeType, requirement.scopeId],
  );
  if (result.rows[0]?.allowed !== true) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  if (requirement.scopeType !== "tenant") {
    await assertScopeWithinOperatingBusiness(client, requirement.scopeType, requirement.scopeId);
  }
}

export async function permissionGranted(
  client: SessionQueryClient,
  requirement: PermissionRequirement,
): Promise<boolean> {
  const table = requirement.table ?? "access_permission_grants";
  if (!allowedTables.has(table)) return false;
  const result = await client.query<{ allowed: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM ${table} AS access_grant
       JOIN permissions AS permission ON permission.id = access_grant.permission_id
       WHERE access_grant.tenant_id = bomi.current_tenant_id()
         AND access_grant.actor_user_account_id = bomi.current_user_account_id()
         AND permission.code = $1
         AND access_grant.scope_type = $2
         AND access_grant.scope_id IS NOT DISTINCT FROM $3::uuid
         AND access_grant.status = 'active'${moduleEligibilitySql(moduleEligibilityEnforced())}
     ) AS allowed`,
    [requirement.permissionCode, requirement.scopeType, requirement.scopeId],
  );
  return result.rows[0]?.allowed === true;
}

export async function requireAllPermissions(
  client: SessionQueryClient,
  requirements: readonly PermissionRequirement[],
): Promise<void> {
  for (const requirement of requirements) {
    await requirePermission(client, requirement);
  }
}

/** workflow.approve / workflow.submit at node, or matching grant at tenant root for child scopes. */
export async function requireWorkflowPermission(
  client: SessionQueryClient,
  permissionCode: "workflow.approve" | "workflow.submit" | "workflow.read",
  scopeType: PermissionScopeType,
  scopeId: string | null,
): Promise<void> {
  const exact = await permissionGranted(client, {
    table: "workflow_permission_grants",
    permissionCode,
    scopeType,
    scopeId: scopeType === "tenant" ? null : scopeId,
  });
  if (exact) return;
  if (scopeType !== "tenant") {
    const tenant = await permissionGranted(client, {
      table: "workflow_permission_grants",
      permissionCode,
      scopeType: "tenant",
      scopeId: null,
    });
    if (tenant) return;
  }
  throw new ApiException(403, "permission_denied", "Permission is not granted.");
}

/** `access_permission_grants` administration allows exact-node or tenant-root appointment. */
export async function requireAccessManageGrants(
  client: SessionQueryClient,
  scopeType: PermissionScopeType,
  scopeId: string | null,
): Promise<void> {
  const result = await client.query<{ allowed: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM access_permission_grants AS access_grant
       JOIN permissions AS permission ON permission.id = access_grant.permission_id
       WHERE access_grant.tenant_id = bomi.current_tenant_id()
         AND access_grant.actor_user_account_id = bomi.current_user_account_id()
         AND permission.code = 'access.manage_grants'
         AND access_grant.status = 'active'${moduleEligibilitySql(moduleEligibilityEnforced())}
         AND (
           (access_grant.scope_type = $1 AND access_grant.scope_id IS NOT DISTINCT FROM $2::uuid)
           OR (
             $1 <> 'tenant'
             AND access_grant.scope_type = 'tenant'
             AND access_grant.scope_id IS NULL
           )
         )
     ) AS allowed`,
    [scopeType, scopeId],
  );
  if (result.rows[0]?.allowed !== true) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  if (scopeType !== "tenant" && scopeId) {
    await assertScopeWithinOperatingBusiness(client, scopeType, scopeId);
  }
}

/** True when the caller holds active grant administration anywhere in this tenant. */
export async function actorHasManageGrantsAnywhere(
  client: SessionQueryClient,
): Promise<boolean> {
  const result = await client.query<{ allowed: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM access_permission_grants AS access_grant
       JOIN permissions AS permission ON permission.id = access_grant.permission_id
       WHERE access_grant.tenant_id = bomi.current_tenant_id()
         AND access_grant.actor_user_account_id = bomi.current_user_account_id()
         AND permission.code = 'access.manage_grants'
         AND access_grant.status = 'active'${moduleEligibilitySql(moduleEligibilityEnforced())}
         AND (
           (access_grant.scope_type = 'tenant' AND access_grant.scope_id IS NULL)
           OR (
             access_grant.scope_type <> 'tenant'
             AND access_grant.scope_id IS NOT NULL
             AND (
               NULLIF(btrim(current_setting('bomi.operating_business_id', true)), '') IS NULL
               OR bomi.scope_within_operating_business(
                 access_grant.scope_type,
                 access_grant.scope_id
               )
             )
           )
         )
     ) AS allowed`,
  );
  return result.rows[0]?.allowed === true;
}

/** Fail-closed read authorization for grant administration surfaces. */
export async function requireAccessManageGrantsAnywhere(
  client: SessionQueryClient,
): Promise<void> {
  if (!(await actorHasManageGrantsAnywhere(client))) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
}
