import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  permissionEligibleForActiveModules,
  type IndustryModuleCode,
} from "./module-eligibility";
import { requireAccessManageGrants, type PermissionScopeType } from "./require-permission";
import { INDUSTRY_MODULE_PERMISSION_GRANT_TABLES } from "./module-permission-grant-tables";

const IMPACT_LIST_CAP = 25;

export type ModuleActivationImpactPreviewInput = {
  scopeType: PermissionScopeType;
  scopeId: string | null;
  withdrawModuleCode?: IndustryModuleCode;
};

export type IneligibleGrantSample = {
  id: string;
  grantTable: string;
  permissionCode: string;
};

export type ModuleActivationImpactPreview = {
  scopeType: string;
  scopeId: string | null;
  currentActiveModules: string[];
  proposedActiveModules: string[];
  withdrawModuleCode: string | null;
  ineligibleActiveGrants: {
    industryModulePermissionGrants: { count: number; samples: IneligibleGrantSample[] };
    accessPermissionGrants: { count: number; samples: IneligibleGrantSample[] };
    moduleAccessGrants: { count: number; samples: IneligibleGrantSample[] };
  };
};

type ActivationRow = {
  id: string;
  module_code: string;
  scope_type: string;
  scope_id: string;
};

type ScopedGrantRow = {
  id: string;
  scope_type: string;
  scope_id: string;
  owning_business_id: string | null;
  code: string;
  duty_scope: string | null;
};

type ScopedModuleAccessRow = {
  id: string;
  scope_type: string;
  scope_id: string;
  owning_business_id: string | null;
  source_module: string;
  target_module: string;
};

function scopeKey(scopeType: string, scopeId: string): string {
  return `${scopeType}:${scopeId}`;
}

/**
 * Mirrors `bomi.module_active_for_grant_scope`: exact scope plus the owning
 * business for brand/branch/location. Tenant/non-business scopes fail closed.
 */
function activeModulesForScope(
  activations: readonly ActivationRow[],
  scopeType: string,
  scopeId: string | null,
  owningBusinessId?: string | null,
): Set<string> {
  const active = new Set<string>();
  if (scopeType === "tenant" || !scopeId) return active;
  const keys = new Set<string>([scopeKey(scopeType, scopeId)]);
  if (
    (scopeType === "brand" || scopeType === "branch" || scopeType === "location") &&
    owningBusinessId
  ) {
    keys.add(scopeKey("business", owningBusinessId));
  }
  for (const row of activations) {
    if (keys.has(scopeKey(row.scope_type, row.scope_id))) {
      active.add(row.module_code);
    }
  }
  return active;
}

function affectedScopeClause(
  scopeType: PermissionScopeType,
  scopeId: string | null,
): { sql: string; params: unknown[] } {
  if (scopeType === "tenant" || !scopeId) {
    return { sql: " AND false", params: [] };
  }
  if (scopeType === "business") {
    return {
      sql: ` AND (
        (g.scope_type = 'business' AND g.scope_id = $1::uuid)
        OR (
          g.scope_type IN ('brand', 'branch', 'location')
          AND bomi.scope_business_id(
            bomi.current_tenant_id(),
            g.scope_type,
            g.scope_id
          ) = $1::uuid
        )
      )`,
      params: [scopeId],
    };
  }
  return {
    sql: ` AND g.scope_type = $1 AND g.scope_id = $2::uuid`,
    params: [scopeType, scopeId],
  };
}

async function loadActiveActivations(client: SessionQueryClient): Promise<ActivationRow[]> {
  const result = await client.query<ActivationRow>(
    `SELECT id::text, module_code, scope_type, scope_id::text
       FROM industry_module_activations
      WHERE tenant_id = bomi.current_tenant_id()
        AND status = 'active'`,
  );
  return result.rows;
}

async function countIneligiblePermissionGrants(
  client: SessionQueryClient,
  table: string,
  scopeType: PermissionScopeType,
  scopeId: string | null,
  activationsBefore: readonly ActivationRow[],
  activationsAfter: readonly ActivationRow[],
): Promise<{ count: number; samples: IneligibleGrantSample[] }> {
  const affected = affectedScopeClause(scopeType, scopeId);
  const result = await client.query<ScopedGrantRow>(
    `SELECT g.id::text,
            g.scope_type,
            g.scope_id::text,
            bomi.scope_business_id(
              bomi.current_tenant_id(),
              g.scope_type,
              g.scope_id
            )::text AS owning_business_id,
            p.code,
            p.duty_scope
       FROM ${table} AS g
       JOIN permissions AS p ON p.id = g.permission_id
      WHERE g.tenant_id = bomi.current_tenant_id()
        AND g.status = 'active'${affected.sql}`,
    affected.params,
  );
  const samples: IneligibleGrantSample[] = [];
  let count = 0;
  for (const row of result.rows) {
    const before = activeModulesForScope(
      activationsBefore,
      row.scope_type,
      row.scope_id,
      row.owning_business_id,
    );
    const after = activeModulesForScope(
      activationsAfter,
      row.scope_type,
      row.scope_id,
      row.owning_business_id,
    );
    const wasEligible = permissionEligibleForActiveModules(row.code, before, row.duty_scope);
    const stillEligible = permissionEligibleForActiveModules(row.code, after, row.duty_scope);
    if (wasEligible && !stillEligible) {
      count += 1;
      if (samples.length < IMPACT_LIST_CAP) {
        samples.push({ id: row.id, grantTable: table, permissionCode: row.code });
      }
    }
  }
  return { count, samples };
}

async function countIneligibleModuleAccessGrants(
  client: SessionQueryClient,
  scopeType: PermissionScopeType,
  scopeId: string | null,
  activationsBefore: readonly ActivationRow[],
  activationsAfter: readonly ActivationRow[],
): Promise<{ count: number; samples: IneligibleGrantSample[] }> {
  const affected = affectedScopeClause(scopeType, scopeId);
  const result = await client.query<ScopedModuleAccessRow>(
    `SELECT g.id::text,
            g.scope_type,
            g.scope_id::text,
            bomi.scope_business_id(
              bomi.current_tenant_id(),
              g.scope_type,
              g.scope_id
            )::text AS owning_business_id,
            g.source_module,
            g.target_module
       FROM module_access_grants AS g
      WHERE g.tenant_id = bomi.current_tenant_id()
        AND g.status = 'active'${affected.sql}`,
    affected.params,
  );
  const samples: IneligibleGrantSample[] = [];
  let count = 0;
  for (const row of result.rows) {
    const before = activeModulesForScope(
      activationsBefore,
      row.scope_type,
      row.scope_id,
      row.owning_business_id,
    );
    const after = activeModulesForScope(
      activationsAfter,
      row.scope_type,
      row.scope_id,
      row.owning_business_id,
    );
    const wasEligible = before.has(row.source_module) && before.has(row.target_module);
    const stillEligible = after.has(row.source_module) && after.has(row.target_module);
    if (wasEligible && !stillEligible) {
      count += 1;
      if (samples.length < IMPACT_LIST_CAP) {
        samples.push({
          id: row.id,
          grantTable: "module_access_grants",
          permissionCode: `${row.source_module}→${row.target_module}`,
        });
      }
    }
  }
  return { count, samples };
}

async function owningBusinessIdForScope(
  client: SessionQueryClient,
  scopeType: PermissionScopeType,
  scopeId: string | null,
): Promise<string | null> {
  if (!scopeId || scopeType === "tenant" || scopeType === "legal_entity") return null;
  if (scopeType === "business") return scopeId;
  const result = await client.query<{ id: string | null }>(
    `SELECT bomi.scope_business_id(
       bomi.current_tenant_id(),
       $1,
       $2::uuid
     )::text AS id`,
    [scopeType, scopeId],
  );
  return result.rows[0]?.id ?? null;
}

export async function previewModuleActivationImpact(
  client: SessionQueryClient,
  input: ModuleActivationImpactPreviewInput,
): Promise<ModuleActivationImpactPreview> {
  if (input.scopeType !== "tenant" && !input.scopeId) {
    throw new ApiException(400, "scope_required", "Choose an organisational scope.");
  }
  await requireAccessManageGrants(client, input.scopeType, input.scopeId);

  const scopeExists = await client.query<{ ok: boolean }>(
    `SELECT bomi.organisation_scope_exists(bomi.current_tenant_id(), $1, $2::uuid) AS ok`,
    [input.scopeType, input.scopeType === "tenant" ? null : input.scopeId],
  );
  if (scopeExists.rows[0]?.ok !== true) {
    throw new ApiException(400, "scope_not_found", "Organisation scope was not found.");
  }

  const owningBusinessId = await owningBusinessIdForScope(
    client,
    input.scopeType,
    input.scopeId,
  );
  const activationsBefore = await loadActiveActivations(client);
  const current = activeModulesForScope(
    activationsBefore,
    input.scopeType,
    input.scopeId,
    owningBusinessId,
  );
  if (input.withdrawModuleCode) {
    const exactActive = activationsBefore.some(
      (row) =>
        row.module_code === input.withdrawModuleCode &&
        row.scope_type === input.scopeType &&
        row.scope_id === input.scopeId,
    );
    if (!exactActive) {
      throw new ApiException(
        400,
        "module_not_active",
        "The module is not actively registered at this scope.",
      );
    }
  }
  const activationsAfter = input.withdrawModuleCode
    ? activationsBefore.filter(
        (row) =>
          !(
            row.module_code === input.withdrawModuleCode &&
            row.scope_type === input.scopeType &&
            row.scope_id === input.scopeId
          ),
      )
    : activationsBefore;
  const proposed = activeModulesForScope(
    activationsAfter,
    input.scopeType,
    input.scopeId,
    owningBusinessId,
  );

  const industryResults = await Promise.all(
    INDUSTRY_MODULE_PERMISSION_GRANT_TABLES.map((table) =>
      countIneligiblePermissionGrants(
        client,
        table,
        input.scopeType,
        input.scopeId,
        activationsBefore,
        activationsAfter,
      ),
    ),
  );
  const industry = industryResults.reduce(
    (acc, part) => ({
      count: acc.count + part.count,
      samples: [...acc.samples, ...part.samples].slice(0, IMPACT_LIST_CAP),
    }),
    { count: 0, samples: [] as IneligibleGrantSample[] },
  );
  const access = await countIneligiblePermissionGrants(
    client,
    "access_permission_grants",
    input.scopeType,
    input.scopeId,
    activationsBefore,
    activationsAfter,
  );
  const moduleAccess = await countIneligibleModuleAccessGrants(
    client,
    input.scopeType,
    input.scopeId,
    activationsBefore,
    activationsAfter,
  );

  return {
    scopeType: input.scopeType,
    scopeId: input.scopeId,
    currentActiveModules: [...current].sort(),
    proposedActiveModules: [...proposed].sort(),
    withdrawModuleCode: input.withdrawModuleCode ?? null,
    ineligibleActiveGrants: {
      industryModulePermissionGrants: industry,
      accessPermissionGrants: access,
      moduleAccessGrants: moduleAccess,
    },
  };
}
