import type { JsonRecord } from "./records";

const PAYLOAD_HIGHLIGHT_KEYS = [
  "status",
  "legal_name",
  "name",
  "title",
  "code",
  "template_code",
  "note",
  "review_reason",
  "void_reason",
  "stage",
  "email",
  "amount",
  "total",
  "currency",
  "permission_id",
  "scope_type",
  "scope_id",
] as const;

export function formatAuditActionLabel(action: unknown, objectType: unknown): string {
  const verb = String(action ?? "change").toLowerCase();
  const target = String(objectType ?? "record").replace(/_/g, " ");
  return `${verb} · ${target}`;
}

export function auditPayloadHighlights(payload: unknown): Array<{ label: string; value: string }> {
  if (payload == null || typeof payload !== "object" || Array.isArray(payload)) return [];
  const row = payload as JsonRecord;
  const items: Array<{ label: string; value: string }> = [];
  for (const key of PAYLOAD_HIGHLIGHT_KEYS) {
    if (row[key] == null || row[key] === "") continue;
    const value = String(row[key]);
    if (value.length > 200) continue;
    items.push({ label: key.replace(/_/g, " "), value });
    if (items.length >= 8) break;
  }
  return items;
}

export function auditPayloadJson(payload: unknown): string {
  if (payload == null) return "{}";
  try {
    return JSON.stringify(payload, null, 2);
  } catch {
    return String(payload);
  }
}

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