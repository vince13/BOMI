import type { JsonRecord } from "./records";
import type { NodeChoice } from "./organisation.server";

export function enrichAccessGrants(
  grants: JsonRecord[],
  permissionById: Map<string, string>,
  userLabelById: Map<string, string>,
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
      actor_label: userLabelById.get(actorId) ?? actorId,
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
      String(row.display_label ?? row.id),
    ]),
  );
}

export function buildPermissionLabelMap(rows: JsonRecord[]): Map<string, string> {
  return new Map(rows.map((row) => [String(row.id), String(row.code ?? row.id)]));
}