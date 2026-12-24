import type { ApiResult } from "./api.server";
import type { NodeChoice } from "./organisation.server";
import type { JsonRecord } from "./records";

const REFERENCE_TYPE_LABELS: Record<string, string> = {
  legal_entity: "Legal entity",
  business: "Business",
  brand: "Brand",
  branch: "Branch",
  location: "Location",
  organisation: "Organisation",
  tenant: "Tenant",
};

const REFERENCE_STATE_LABELS: Record<string, string> = {
  resolved: "Linked",
  unresolved: "Unresolved",
  unknown: "Unknown",
};

function scopeTypeLabel(scopeType: string): string {
  return scopeType.replaceAll("_", " ");
}

function recordName(row: JsonRecord): string {
  return String(row.name ?? row.legal_name ?? "").trim();
}

/** Maps reference_type + id → human-readable canonical label from org listings. */
export function buildCanonicalNameLookup(
  listings: Array<{ type: string; result: ApiResult<JsonRecord[]> }>,
): Map<string, string> {
  const map = new Map<string, string>();
  for (const { type, result } of listings) {
    if (!result.ok) continue;
    for (const row of result.data) {
      const id = String(row.id ?? "");
      const name = recordName(row);
      if (id && name) map.set(`${type}:${id}`, name);
    }
  }
  return map;
}

export function formatOnboardingScopeLabel(
  scopeType: string,
  scopeId: string | null,
  nodes: readonly NodeChoice[],
  canonicalNames: Map<string, string>,
): string {
  if (scopeType === "tenant" || !scopeId) return "Tenant-wide";
  const node = nodes.find((n) => n.scopeType === scopeType && n.id === scopeId);
  if (node) return `${node.name} (${scopeTypeLabel(scopeType)})`;
  const fromCatalog = canonicalNames.get(`${scopeType}:${scopeId}`);
  if (fromCatalog) return `${fromCatalog} (${scopeTypeLabel(scopeType)})`;
  return `${scopeTypeLabel(scopeType)} (name not visible to this login)`;
}

export function enrichOnboardingReferences(
  references: JsonRecord[],
  canonicalNames: Map<string, string>,
): JsonRecord[] {
  return references.map((row) => {
    const type = String(row.reference_type ?? "");
    const id = row.reference_id == null ? "" : String(row.reference_id);
    const state = String(row.reference_state ?? "resolved");
    const canonicalName =
      id && canonicalNames.get(`${type}:${id}`) ? canonicalNames.get(`${type}:${id}`)! : id
        ? "Name not visible (permissions or deleted record)"
        : "—";
    const unresolved = String(row.unresolved_detail ?? "").trim();
    return {
      ...row,
      record_kind: REFERENCE_TYPE_LABELS[type] ?? type.replaceAll("_", " "),
      link_status: REFERENCE_STATE_LABELS[state] ?? state,
      canonical_name: canonicalName,
      notes: unresolved || "—",
    };
  });
}