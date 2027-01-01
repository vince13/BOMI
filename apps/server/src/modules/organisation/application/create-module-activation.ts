import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { requireAccessManageGrants, type PermissionScopeType } from "./require-permission";

export interface CreateModuleActivationInput {
  moduleCode: string;
  scopeType: PermissionScopeType;
  scopeId: string;
}

export interface ModuleActivationMutationResult {
  id: string;
  moduleCode: string;
  scopeType: string;
  scopeId: string;
  status: "active" | "withdrawn";
  previousStatus: "active" | "withdrawn" | null;
  alreadyApplied: boolean;
  actorUserAccountId: string | null;
  changedAt: string | null;
}

type ActivationRow = {
  id: string;
  module_code: string;
  scope_type: string;
  scope_id: string;
  status: string;
  updated_at: string | Date;
};

async function currentActor(client: SessionQueryClient): Promise<string | null> {
  const result = await client.query<{ actor: string | null }>(
    `SELECT bomi.current_user_account_id()::text AS actor`,
  );
  return result.rows[0]?.actor ?? null;
}

async function findScopeActivation(
  client: SessionQueryClient,
  moduleCode: string,
  scopeType: string,
  scopeId: string,
): Promise<ActivationRow | null> {
  const result = await client.query<ActivationRow>(
    `SELECT id, module_code, scope_type, scope_id, status, updated_at
       FROM industry_module_activations
      WHERE tenant_id = bomi.current_tenant_id()
        AND module_code = $1
        AND scope_type = $2
        AND scope_id = $3::uuid
      ORDER BY (status = 'active') DESC, created_at DESC, id DESC
      LIMIT 1`,
    [moduleCode, scopeType, scopeId],
  );
  return result.rows[0] ?? null;
}

export async function createModuleActivation(
  client: SessionQueryClient,
  input: CreateModuleActivationInput,
): Promise<ModuleActivationMutationResult> {
  if (input.scopeType === "tenant") {
    throw new ApiException(
      400,
      "scope_not_supported",
      "Registered activities must be attached to a legal entity, business or lower node.",
    );
  }
  // Authorization is identical to PATCH: exact scope administration or tenant-root delegation.
  await requireAccessManageGrants(client, input.scopeType, input.scopeId);

  const scopeOk = await client.query<{ ok: boolean }>(
    `SELECT bomi.organisation_scope_exists(bomi.current_tenant_id(), $1, $2::uuid) AS ok`,
    [input.scopeType, input.scopeId],
  );
  if (scopeOk.rows[0]?.ok !== true) {
    throw new ApiException(400, "scope_not_found", "Organisation scope was not found.");
  }

  const actor = await currentActor(client);
  const existing = await findScopeActivation(
    client,
    input.moduleCode,
    input.scopeType,
    input.scopeId,
  );
  if (existing) {
    if (existing.status === "active") {
      return {
        id: existing.id,
        moduleCode: existing.module_code,
        scopeType: existing.scope_type,
        scopeId: existing.scope_id,
        status: "active",
        previousStatus: null,
        alreadyApplied: true,
        actorUserAccountId: actor,
        changedAt: existing.updated_at ? new Date(existing.updated_at).toISOString() : null,
      };
    }
    throw new ApiException(
      409,
      "module_activation_withdrawn_exists",
      "A withdrawn registration already exists for this module at this scope. Reactivate the withdrawn row instead of adding a duplicate.",
    );
  }

  try {
    const inserted = await client.query<ActivationRow>(
      `INSERT INTO industry_module_activations
         (tenant_id, module_code, scope_type, scope_id, status, owner_user_account_id)
       VALUES (bomi.current_tenant_id(), $1, $2, $3::uuid, 'active', bomi.current_user_account_id())
       RETURNING id, module_code, scope_type, scope_id, status, updated_at`,
      [input.moduleCode, input.scopeType, input.scopeId],
    );
    const row = inserted.rows[0];
    if (!row) {
      throw new ApiException(503, "module_activation_failed", "The activity could not be registered.");
    }
    return {
      id: row.id,
      moduleCode: row.module_code,
      scopeType: row.scope_type,
      scopeId: row.scope_id,
      status: "active",
      previousStatus: null,
      alreadyApplied: false,
      actorUserAccountId: actor,
      changedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
    };
  } catch (error: unknown) {
    if (error instanceof ApiException) throw error;
    const pgCode = (error as { code?: string })?.code;
    if (pgCode === "23505") {
      const raced = await findScopeActivation(
        client,
        input.moduleCode,
        input.scopeType,
        input.scopeId,
      );
      if (raced && raced.status === "active") {
        return {
          id: raced.id,
          moduleCode: raced.module_code,
          scopeType: raced.scope_type,
          scopeId: raced.scope_id,
          status: "active",
          previousStatus: null,
          alreadyApplied: true,
          actorUserAccountId: actor,
          changedAt: raced.updated_at ? new Date(raced.updated_at).toISOString() : null,
        };
      }
      throw new ApiException(
        409,
        "module_activation_conflict",
        "The activity registration changed concurrently. Refresh and try again.",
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
