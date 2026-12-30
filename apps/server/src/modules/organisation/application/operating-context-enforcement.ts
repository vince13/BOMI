import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import type { PermissionScopeType } from "./require-permission";

export async function currentOperatingBusinessId(
  client: SessionQueryClient,
): Promise<string | null> {
  const result = await client.query<{ id: string | null }>(
    `SELECT NULLIF(btrim(current_setting('bomi.operating_business_id', true)), '')::uuid AS id`,
  );
  return result.rows[0]?.id ?? null;
}

/** When a session operating business is set, scoped API work must stay within that business subtree. */
export async function assertScopeWithinOperatingBusiness(
  client: SessionQueryClient,
  scopeType: PermissionScopeType,
  scopeId: string | null,
): Promise<void> {
  if (scopeType === "tenant" || !scopeId) {
    const operating = await currentOperatingBusinessId(client);
    if (operating) {
      throw new ApiException(
        403,
        "operating_context_scope_mismatch",
        "This request scope does not match the selected operating business.",
      );
    }
    return;
  }
  if (scopeType === "legal_entity") {
    const operating = await currentOperatingBusinessId(client);
    if (operating) {
      throw new ApiException(
        403,
        "operating_context_scope_mismatch",
        "Legal-entity scope is not valid for the selected operating business.",
      );
    }
    return;
  }
  const allowed = await client.query<{ ok: boolean }>(
    `SELECT bomi.scope_within_operating_business($1, $2::uuid) AS ok`,
    [scopeType, scopeId],
  );
  if (!allowed.rows[0]?.ok) {
    throw new ApiException(
      403,
      "operating_context_scope_mismatch",
      "This request scope does not match the selected operating business.",
    );
  }
}

export async function assertActorMayViewGroupReporting(client: SessionQueryClient): Promise<void> {
  const result = await client.query<{ ok: boolean }>(
    `SELECT bomi.actor_may_view_group_reporting() AS ok`,
  );
  if (!result.rows[0]?.ok) {
    throw new ApiException(
      403,
      "permission_denied",
      "Group reporting is not authorised for this session.",
    );
  }
}