import type { NodeType } from "./organisation.server";

export type FormScopeType = NodeType | "tenant";

export function buildScopedRequestFields(
  scope: boolean,
  scopeType: FormScopeType,
  scopeId: string,
  allowTenantScope: boolean,
): { ok: true; fields: Record<string, string> } | { ok: false; message: string } {
  if (!scope) return { ok: true, fields: {} };
  if (scopeType === "tenant") {
    if (!allowTenantScope) {
      return {
        ok: false,
        message: "Tenant-wide scope is not available for this form.",
      };
    }
    return { ok: true, fields: { scopeType: "tenant" } };
  }
  if (!scopeId.trim()) {
    return { ok: false, message: "Choose an organisational scope." };
  }
  return { ok: true, fields: { scopeType, scopeId: scopeId.trim() } };
}

export function isApiFormSubmitDisabled(options: {
  loading: boolean;
  scope: boolean;
  scopeType: FormScopeType;
  scopeId: string;
  nodeCount: number;
  allowTenantScope: boolean;
}): boolean {
  const { loading, scope, scopeType, scopeId, nodeCount, allowTenantScope } = options;
  if (loading) return true;
  if (!scope) return false;
  if (scopeType === "tenant" && allowTenantScope) return false;
  if (!scopeId.trim() && nodeCount === 0) return !allowTenantScope;
  return !scopeId.trim();
}
export const SCOPE_LEVEL_GUIDE: Record<FormScopeType, { label: string; summary: string }> = {
  tenant: {
    label: "Company-wide (tenant)",
    summary: "The whole organisation. Covers every legal entity, business, branch and location.",
  },
  legal_entity: {
    label: "Legal entity",
    summary: "The registered company that owns one or more businesses.",
  },
  business: {
    label: "Business",
    summary: "A trading business under a legal entity, such as D Sams Oven & Table.",
  },
  brand: {
    label: "Brand",
    summary: "A brand operated by a business, separate from its branches and locations.",
  },
  branch: {
    label: "Branch",
    summary: "A branch of the business, such as Main.",
  },
  location: {
    label: "Location",
    summary: "A specific site or outlet where work happens, such as a kitchen or store.",
  },
};
