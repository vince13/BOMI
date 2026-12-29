import type { OrganisationNodeType } from "@bomi/contracts";
import { ApiException } from "../../../../api/api-exception";
import type { FormRow } from "../forms";

const ORG_SCOPES = new Set<OrganisationNodeType>([
  "legal_entity",
  "business",
  "brand",
  "branch",
  "location",
]);

export function resolveOperationalScope(form: FormRow): {
  scopeType: OrganisationNodeType;
  scopeId: string;
} {
  if (form.scope_type !== "tenant" && form.scope_id) {
    const scopeType = form.scope_type as OrganisationNodeType;
    if (!ORG_SCOPES.has(scopeType)) {
      throw new ApiException(400, "form_posting_scope", "Form scope is not valid for posting.");
    }
    return { scopeType, scopeId: form.scope_id };
  }
  const data =
    typeof form.data === "object" && form.data !== null ? (form.data as Record<string, unknown>) : {};
  const scopeType = typeof data.procurementScopeType === "string" ? data.procurementScopeType.trim() : "";
  const scopeId = typeof data.procurementScopeId === "string" ? data.procurementScopeId.trim() : "";
  if (!ORG_SCOPES.has(scopeType as OrganisationNodeType) || !scopeId) {
    throw new ApiException(
      400,
      "form_posting_scope",
      "Choose an organisational node for procurement or finance posting before submitting this form.",
    );
  }
  return { scopeType: scopeType as OrganisationNodeType, scopeId };
}