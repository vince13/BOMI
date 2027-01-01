import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { ApiException } from "../../../api/api-exception";
import { grantTableForPermissionCode } from "./permission-grant-table";
import type { PermissionGrantTable, PermissionScopeType } from "./require-permission";
import { requireAccessManageGrants } from "./require-permission";
import { insertIdempotentGrant } from "./apply-role-template";
import { assertPermissionsEligibleAtScope } from "./module-eligibility";

export interface CustomGrantInput {
  actorUserAccountId: string;
  permissionCodes: readonly string[];
  scopeType: PermissionScopeType;
  scopeId: string | null;
  anchorBusinessScopeId?: string | null;
}

export interface CustomGrantPlan {
  code: string;
  table: PermissionGrantTable;
  scopeType: PermissionScopeType;
  scopeId: string | null;
}

export interface CustomGrantResult {
  inserted: number;
  skipped: number;
  permissionCodes: string[];
}

/** Tables whose check constraints allow tenant-level grants. */
const TENANT_TABLES = new Set<PermissionGrantTable>([
  "access_permission_grants",
  "evidence_permission_grants",
  "workflow_permission_grants",
  "commerce_permission_grants",
]);

/**
 * Resolve every requested permission to its grant table and exact scope before
 * writing anything. Tenant-level operational permissions are refused instead of
 * being silently filed at the wrong level; workforce grants use the anchor business.
 */
export function planCustomGrants(input: CustomGrantInput): CustomGrantPlan[] {
  const codes = [...new Set(input.permissionCodes.map((code) => code.trim()).filter(Boolean))];
  if (codes.length === 0) {
    throw new ApiException(400, "no_permissions", "Select at least one permission.");
  }
  if (input.scopeType !== "tenant" && !input.scopeId) {
    throw new ApiException(400, "scope_required", "Choose an organisational scope.");
  }
  const plans: CustomGrantPlan[] = [];
  for (const code of codes) {
    let table: PermissionGrantTable;
    try {
      table = grantTableForPermissionCode(code);
    } catch {
      if (code.startsWith("shared.")) {
        throw new ApiException(
          400,
          "permission_not_assignable",
          `${code} is a shared authority duty, not a module permission. It cannot be assigned here.`,
        );
      }
      throw new ApiException(400, "permission_unknown", `Unknown permission: ${code}.`);
    }
    if (code === "audit.read") {
      plans.push({ code, table, scopeType: "tenant", scopeId: null });
      continue;
    }
    if (input.scopeType === "tenant") {
      if (TENANT_TABLES.has(table)) {
        plans.push({ code, table, scopeType: "tenant", scopeId: null });
        continue;
      }
      if (table === "workforce_permission_grants" || table === "recruitment_permission_grants") {
        if (!input.anchorBusinessScopeId) {
          throw new ApiException(
            400,
            "anchor_business_required",
            "Workforce and recruitment permissions need a business to attach to when granted tenant-wide.",
          );
        }
        plans.push({
          code,
          table,
          scopeType: "business",
          scopeId: input.anchorBusinessScopeId,
        });
        continue;
      }
      throw new ApiException(
        400,
        "tenant_scope_not_supported",
        `${code} must be granted at a business or lower level, not tenant-wide.`,
      );
    }
    plans.push({ code, table, scopeType: input.scopeType, scopeId: input.scopeId });
  }
  return plans;
}

async function scopeExists(
  client: SessionQueryClient,
  scopeType: PermissionScopeType,
  scopeId: string | null,
): Promise<boolean> {
  const result = await client.query<{ ok: boolean }>(
    `SELECT bomi.organisation_scope_exists(bomi.current_tenant_id(), $1, $2::uuid) AS ok`,
    [scopeType, scopeId],
  );
  return result.rows[0]?.ok === true;
}

export async function grantCustomPermissions(
  client: SessionQueryClient,
  input: CustomGrantInput,
  ownerUserAccountId: string,
): Promise<CustomGrantResult> {
  const plans = planCustomGrants(input);

  const member = await client.query<{ ok: boolean }>(
    `SELECT bomi.account_is_active_member(bomi.current_tenant_id(), $1::uuid) AS ok`,
    [input.actorUserAccountId],
  );
  if (member.rows[0]?.ok !== true) {
    throw new ApiException(
      400,
      "directory_user_not_found",
      "User is not an active member of this tenant.",
    );
  }
  if (input.actorUserAccountId === ownerUserAccountId) {
    throw new ApiException(
      400,
      "grant_self_refused",
      "Grants cannot be applied to your own account.",
    );
  }

  const scopes = new Map<string, { scopeType: PermissionScopeType; scopeId: string | null }>();
  for (const plan of plans) {
    scopes.set(`${plan.scopeType}:${plan.scopeId ?? ""}`, {
      scopeType: plan.scopeType,
      scopeId: plan.scopeId,
    });
  }
  for (const scope of scopes.values()) {
    if (!(await scopeExists(client, scope.scopeType, scope.scopeId))) {
      throw new ApiException(400, "scope_not_found", "Organisation scope was not found.");
    }
    await requireAccessManageGrants(client, scope.scopeType, scope.scopeId);
  }

  const dutyScopes = await client.query<{ code: string; duty_scope: string }>(
    `SELECT code, duty_scope FROM permissions WHERE code = ANY($1::text[])`,
    [plans.map((plan) => plan.code)],
  );
  const dutyScopeByCode = new Map(dutyScopes.rows.map((row) => [row.code, row.duty_scope]));
  for (const scope of scopes.values()) {
    const codesForScope = plans
      .filter(
        (plan) =>
          plan.scopeType === scope.scopeType &&
          (plan.scopeId ?? "") === (scope.scopeId ?? ""),
      )
      .map((plan) => plan.code);
    await assertPermissionsEligibleAtScope(
      client,
      scope.scopeType,
      scope.scopeId,
      codesForScope,
      dutyScopeByCode,
    );
  }

  let inserted = 0;
  let skipped = 0;
  for (const plan of plans) {
    try {
      const created = await insertIdempotentGrant(
        client,
        plan.table,
        input.actorUserAccountId,
        plan.code,
        plan.scopeType,
        plan.scopeId,
        ownerUserAccountId,
      );
      if (created) inserted += 1;
      else skipped += 1;
    } catch (error) {
      const code = typeof error === "object" && error && "code" in error ? String(error.code) : "";
      const message = error instanceof Error ? error.message : "";
      if (code === "23505") {
        skipped += 1;
        continue;
      }
      if (message.includes("organisation scope")) {
        throw new ApiException(
          400,
          "scope_not_visible",
          "The selected scope is not available in this tenant.",
        );
      }
      if (message.includes("owner is not an active member")) {
        throw new ApiException(
          400,
          "owner_inactive",
          "The administrator account is not active in this tenant.",
        );
      }
      if (message.includes("conflicting duties")) {
        throw new ApiException(
          400,
          "conflicting_duties",
          "These permissions conflict with duties already held by this user.",
        );
      }
      if (message.includes("permission is outside")) {
        throw new ApiException(
          400,
          "permission_not_assignable",
          "This permission does not belong to the selected module grant table.",
        );
      }
      console.error(
        JSON.stringify({
          event: "form_grant_insert_failed",
          table: plan.table,
          code,
          message: message.slice(0, 300),
        }),
      );
      throw error;
    }
  }
  return {
    inserted,
    skipped,
    permissionCodes: plans.map((plan) => plan.code),
  };
}
