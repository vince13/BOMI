import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { requireAccessManageGrants, type PermissionScopeType } from "./require-permission";
import type { ModuleActivationMutationResult } from "./create-module-activation";

export type ModuleActivationStatus = "active" | "withdrawn";

export type ModuleActivationRow = {
  id: string;
  module_code: string;
  scope_type: string;
  scope_id: string;
  status: string;
  updated_at: string | Date;
};

async function findModuleActivation(
  client: SessionQueryClient,
  activationId: string,
): Promise<ModuleActivationRow | null> {
  const result = await client.query<ModuleActivationRow>(
    `SELECT id, module_code, scope_type, scope_id, status, updated_at
       FROM industry_module_activations
      WHERE id = $1::uuid
        AND tenant_id = bomi.current_tenant_id()`,
    [activationId],
  );
  return result.rows[0] ?? null;
}

function toIso(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

export async function updateModuleActivationStatus(
  client: SessionQueryClient,
  activationId: string,
  targetStatus: ModuleActivationStatus,
): Promise<ModuleActivationMutationResult> {
  const row = await findModuleActivation(client, activationId);
  if (!row) {
    throw new ApiException(404, "module_activation_not_found", "Registered activity was not found.");
  }
  await requireAccessManageGrants(
    client,
    row.scope_type as PermissionScopeType,
    row.scope_id,
  );
  const actorResult = await client.query<{ actor: string | null }>(
    `SELECT bomi.current_user_account_id()::text AS actor`,
  );
  const actor = actorResult.rows[0]?.actor ?? null;
  if (row.status === targetStatus) {
    return {
      id: row.id,
      moduleCode: row.module_code,
      scopeType: row.scope_type,
      scopeId: row.scope_id,
      status: targetStatus,
      previousStatus: null,
      alreadyApplied: true,
      actorUserAccountId: actor,
      changedAt: toIso(row.updated_at),
    };
  }
  const allowedFrom =
    targetStatus === "withdrawn"
      ? row.status === "active"
      : row.status === "withdrawn";
  if (!allowedFrom) {
    throw new ApiException(
      400,
      "module_activation_status_invalid",
      `Cannot transition from ${row.status} to ${targetStatus}.`,
    );
  }

  try {
    const updated = await client.query<{ id: string; updated_at: string | Date }>(
      `UPDATE industry_module_activations
          SET status = $2, updated_at = now()
        WHERE id = $1::uuid
          AND tenant_id = bomi.current_tenant_id()
          AND status = $3
        RETURNING id, updated_at`,
      [activationId, targetStatus, row.status],
    );
    if (!updated.rows[0]) {
      throw new ApiException(
        409,
        "module_activation_conflict",
        "The activity status changed concurrently. Refresh and try again.",
      );
    }
    return {
      id: row.id,
      moduleCode: row.module_code,
      scopeType: row.scope_type,
      scopeId: row.scope_id,
      status: targetStatus,
      previousStatus: row.status as ModuleActivationStatus,
      alreadyApplied: false,
      actorUserAccountId: actor,
      changedAt: toIso(updated.rows[0]?.updated_at),
    };
  } catch (error: unknown) {
    if (error instanceof ApiException) throw error;
    const pgCode = (error as { code?: string })?.code;
    if (pgCode === "23505") {
      throw new ApiException(
        409,
        "module_activation_conflict",
        "An active registration already exists for this module at this scope. Reactivate the withdrawn row instead of adding a duplicate.",
      );
    }
    const message = error instanceof Error ? error.message : "";
    if (message.includes("organisation scope")) {
      throw new ApiException(400, "scope_not_found", "Organisation scope was not found.");
    }
    if (
      message.includes("owner is not an active member") ||
      message.includes("owner is not active")
    ) {
      throw new ApiException(
        400,
        "owner_inactive",
        "The administrator account is not active in this tenant.",
      );
    }
    throw error;
  }
}
