import type { JsonRecord } from "./records";
import type { NodeChoice } from "./organisation.server";
import { actorLabel } from "./access-grants";

export function enrichAccessGrants(
  grants: JsonRecord[],
  permissionById: Map<string, string>,
  userLabelById: Map<string, string>,
  userEmailById: Map<string, string>,
  nodeLabelById: Map<string, string>,
): JsonRecord[] {
  return grants.map((row) => {
    const permissionId = String(row.permission_id ?? "");
    const actorId = String(row.actor_user_account_id ?? "");
    const scopeType = String(row.scope_type ?? "");
    const scopeId = row.scope_id == null ? null : String(row.scope_id);
    const scopeLabel =
      scopeType === "tenant"
        ? "Tenant (whole organisation)"
        : scopeId
          ? (nodeLabelById.get(scopeId) ?? scopeId)
          : "—";
    return {
      ...row,
      permission_code: permissionById.get(permissionId) ?? permissionId,
      actor_label: actorLabel(actorId, userLabelById),
      actor_email: userEmailById.get(actorId) ?? null,
      scope_label: `${scopeType}: ${scopeLabel}`,
    };
  });
}

export function buildNodeLabelMap(nodes: readonly NodeChoice[]): Map<string, string> {
  return new Map(nodes.map((n) => [n.id, `${n.name} (${n.scopeType})`]));
}

export function buildUserLabelMap(rows: JsonRecord[]): Map<string, string> {
  return new Map(
    rows.map((row) => [
      String(row.id),
      String(row.display_label ?? row.name ?? row.email ?? "Unlinked account"),
    ]),
  );
}

export function buildUserEmailMap(rows: JsonRecord[]): Map<string, string> {
  return new Map(
    rows
      .filter((row) => row.email != null && String(row.email).trim() !== "")
      .map((row) => [String(row.id), String(row.email)]),
  );
}

export function buildPermissionLabelMap(rows: JsonRecord[]): Map<string, string> {
  return new Map(rows.map((row) => [String(row.id), String(row.code ?? row.id)]));
}

export function enrichModuleAccessGrants(
  grants: JsonRecord[],
  userLabelById: Map<string, string>,
  nodeLabelById: Map<string, string>,
): JsonRecord[] {
  return grants.map((row) => {
    const actorId = String(row.actor_user_account_id ?? "");
    const scopeType = String(row.scope_type ?? "");
    const scopeId = row.scope_id == null ? null : String(row.scope_id);
    const nodeLabel = scopeId ? (nodeLabelById.get(scopeId) ?? scopeId) : "—";
    return {
      ...row,
      actor_label: actorLabel(actorId, userLabelById),
      scope_label: `${scopeType}: ${nodeLabel}`,
      route_label: `${String(row.source_module)} → ${String(row.target_module)} (${String(row.action)})`,
    };
  });
}

export const INDUSTRY_MODULE_OPTIONS = [
  { id: "food_and_beverage", label: "Food & beverage" },
  { id: "hospitality", label: "Hospitality" },
  { id: "construction", label: "Construction" },
] as const;

export const GRANT_AUDIT_OBJECT_TYPES = new Set([
  "access_permission_grants",
  "module_access_grants",
  "workforce_permission_grants",
  "workflow_permission_grants",
  "evidence_permission_grants",
  "finance_permission_grants",
  "procurement_permission_grants",
  "inventory_permission_grants",
  "asset_permission_grants",
  "fb_permission_grants",
  "reporting_permission_grants",
  "ai_permission_grants",
  "hospitality_permission_grants",
  "construction_permission_grants",
]);

export function filterGrantAuditEvents(rows: JsonRecord[]): JsonRecord[] {
  return rows.filter((row) => GRANT_AUDIT_OBJECT_TYPES.has(String(row.object_type ?? "")));
}
