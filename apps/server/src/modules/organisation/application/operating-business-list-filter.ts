import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  assertScopeWithinOperatingBusiness,
  currentOperatingBusinessId,
} from "./operating-context-enforcement";
import type { PermissionScopeType } from "./require-permission";

export type ScopedListScopeFilter = {
  scopeType: string;
  scopeId: string;
};

/**
 * Resolves optional explicit scope query params against the session operating business.
 * When operating business is set and list filters are omitted, returns a SQL fragment
 * restricting rows to the operating business subtree.
 */
export async function operatingBusinessListSql(
  client: SessionQueryClient,
  params: unknown[],
  options: {
    explicitScopeType?: string;
    explicitScopeId?: string;
    typeColumn: string;
    idColumn: string;
  },
): Promise<string> {
  const operating = await currentOperatingBusinessId(client);
  if (options.explicitScopeType && options.explicitScopeId) {
    await assertScopeWithinOperatingBusiness(
      client,
      options.explicitScopeType as PermissionScopeType,
      options.explicitScopeId,
    );
    params.push(options.explicitScopeType, options.explicitScopeId);
    return `${options.typeColumn} = $${params.length - 1} AND ${options.idColumn} = $${params.length}::uuid`;
  }
  if (!operating) {
    return "";
  }
  void operating;
  return `bomi.scope_within_operating_business(${options.typeColumn}, ${options.idColumn})`;
}

export async function requireOperatingBusinessForScopedMutation(
  client: SessionQueryClient,
  scopeType: PermissionScopeType,
  scopeId: string | null,
): Promise<void> {
  const operating = await currentOperatingBusinessId(client);
  if (!operating) {
    return;
  }
  if (!scopeId || scopeType === "tenant" || scopeType === "legal_entity") {
    throw new ApiException(
      403,
      "operating_context_scope_mismatch",
      "A business-scoped operating context is required for this operation.",
    );
  }
  await assertScopeWithinOperatingBusiness(client, scopeType, scopeId);
}