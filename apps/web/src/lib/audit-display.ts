import type { JsonRecord } from "./records";

export function auditScopeFromPayload(payload: unknown): {
  scopeType: string | null;
  scopeId: string | null;
} {
  if (typeof payload !== "object" || payload === null) {
    return { scopeType: null, scopeId: null };
  }
  const row = payload as JsonRecord;
  const scopeType = row.scopeType != null ? String(row.scopeType) : null;
  const scopeId = row.scopeId != null ? String(row.scopeId) : null;
  return { scopeType, scopeId };
}

export function formatAuditScopeLabel(
  payload: unknown,
  scopeLabels: Map<string, string>,
): string {
  const { scopeType, scopeId } = auditScopeFromPayload(payload);
  if (!scopeType) return "–";
  if (scopeType === "tenant") return "Tenant-wide";
  if (!scopeId) return scopeType.replace(/_/g, " ");
  return `${scopeType.replace(/_/g, " ")} · ${scopeLabels.get(scopeId) ?? scopeId.slice(0, 8) + "…"}`;
}