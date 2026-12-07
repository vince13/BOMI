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