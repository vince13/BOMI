import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { currentOperatingBusinessId } from "../../organisation/application/operating-context-enforcement";

/**
 * When the session has an operating business, recruitment list/overview endpoints
 * must use that business and reject a conflicting explicit businessId query param.
 */
export async function resolveRecruitmentBusinessFilter(
  client: SessionQueryClient,
  explicitBusinessId?: string,
): Promise<string | null> {
  const operating = await currentOperatingBusinessId(client);
  if (operating) {
    if (explicitBusinessId && explicitBusinessId !== operating) {
      throw new ApiException(
        403,
        "operating_context_scope_mismatch",
        "The requested business does not match the selected operating business.",
      );
    }
    return operating;
  }
  return explicitBusinessId ?? null;
}

/** Detail and mutation paths: sibling-business rows are denied when operating context is set. */
export async function assertRecruitmentBusinessWithinOperatingContext(
  client: SessionQueryClient,
  businessId: string,
): Promise<void> {
  const operating = await currentOperatingBusinessId(client);
  if (!operating) {
    return;
  }
  if (businessId !== operating) {
    throw new ApiException(
      403,
      "operating_context_scope_mismatch",
      "This recruitment record does not belong to the selected operating business.",
    );
  }
}