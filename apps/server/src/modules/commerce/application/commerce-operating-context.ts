import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import { currentOperatingBusinessId } from "../../organisation/application/operating-context-enforcement";

/** When a session operating business is set, commerce operator APIs stay on that business. */
export async function operatingBusinessIdColumnFilterSql(
  client: SessionQueryClient,
  params: unknown[],
  businessIdColumn: string,
): Promise<string> {
  const operating = await currentOperatingBusinessId(client);
  if (!operating) {
    return "";
  }
  params.push(operating);
  return ` AND ${businessIdColumn} = $${params.length}::uuid`;
}

export async function assertCommerceBusinessMatchesOperating(
  client: SessionQueryClient,
  businessId: string,
): Promise<void> {
  const operating = await currentOperatingBusinessId(client);
  if (operating && operating !== businessId) {
    throw new ApiException(
      403,
      "operating_context_scope_mismatch",
      "This record does not belong to the selected operating business.",
    );
  }
}