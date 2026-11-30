import type { CrossModuleAccessFailure, CrossModuleAccessRequest, CrossModuleAccessSuccess } from "@bomi/contracts";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

/**
 * Performs one protected cross-module operation.
 * The database trigger checks the session actor's grant. This argument has no actor id.
 * A refusal is a database rejection, not a result the caller can skip past.
 */
export async function authoriseCrossModuleAccess(
  client: SessionQueryClient,
  request: CrossModuleAccessRequest,
): Promise<CrossModuleAccessSuccess | CrossModuleAccessFailure> {
  try {
    const result = await client.query<{ id: string }>(
      `INSERT INTO cross_module_operations (tenant_id, source_module, target_module, action, scope_type, scope_id)
       SELECT bomi.current_tenant_id(), $1, $2, $3, $4, $5::uuid
       RETURNING id`,
      [request.sourceModule, request.targetModule, request.action, request.scopeType, request.scopeId],
    );
    if (!result.rows[0]?.id) {
      return { ok: false, reason: "module_access_not_granted" };
    }
    return { ok: true };
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? error.code : undefined;
    if (code === "42501") {
      return { ok: false, reason: "module_access_not_granted" };
    }
    throw error;
  }
}
