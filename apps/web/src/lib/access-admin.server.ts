import type { JsonRecord } from "./records";
import type { NodeChoice } from "./organisation.server";
import { actorLabel } from "./access-grants";

export type PermissionCatalogEntry = {
  code: string;
  name: string;
  description: string;
  dutyScope?: string;
};

function auditPayloadRecord(row: JsonRecord): JsonRecord {
  const raw = row.payload;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw as JsonRecord;
  return {};
}

function scopeLabelFromParts(
  scopeType: string,
  scopeId: string | null,
  nodeLabelById: Map<string, string>,
): string {
  if (scopeType === "tenant") return "Tenant (whole organisation)";
  if (!scopeId) return `${scopeType} · –`;
  const place = nodeLabelById.get(scopeId) ?? scopeId;
  return `${scopeType} · ${place}`;
}

export function enrichAccessGrants(
  grants: JsonRecord[],
  permissionById: Map<string, string>,
  userLabelById: Map<string, string>,
  userEmailById: Map<string, string>,
  nodeLabelById: Map<string, string>,
  permissionDutyScopeById?: Map<string, string>,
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
          : "–";
    const dutyScope =
      permissionDutyScopeById?.get(permissionId) ??
      (typeof row.duty_scope === "string" ? row.duty_scope : undefined);
    return {
      ...row,
      permission_code: permissionById.get(permissionId) ?? permissionId,
      ...(dutyScope ? { duty_scope: dutyScope } : {}),
      actor_label: actorLabel(actorId, userLabelById),
      actor_email: userEmailById.get(actorId) ?? null,
      scope_label: `${scopeType}: ${scopeLabel}`,
    };
  });
}

export function buildPermissionDutyScopeMap(rows: JsonRecord[]): Map<string, string> {
  return new Map(
    rows
      .filter((row) => row.duty_scope != null && String(row.duty_scope).trim() !== "")
      .map((row) => [String(row.id), String(row.duty_scope)]),
  );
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
    const nodeLabel = scopeId ? (nodeLabelById.get(scopeId) ?? scopeId) : "–";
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
  "industry_module_activations",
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
  "commerce_permission_grants",
  "recruitment_permission_grants",
  "apps_permission_grants",
  "moments_permission_grants",
]);

export function filterGrantAuditEvents(rows: JsonRecord[]): JsonRecord[] {
  return rows.filter((row) => GRANT_AUDIT_OBJECT_TYPES.has(String(row.object_type ?? "")));
}

export function buildPermissionCatalogMap(
  rows: JsonRecord[],
): Map<string, PermissionCatalogEntry> {
  return new Map(
    rows.map((row) => [
      String(row.id),
      {
        code: String(row.code ?? row.id),
        name: String(row.name ?? row.code ?? row.id),
        description: String(row.description ?? "No description recorded."),
        dutyScope: row.duty_scope ? String(row.duty_scope) : undefined,
      },
    ]),
  );
}

/** Plain-language expansion for grant audit rows (payload is NEW row from trigger). */
export function enrichGrantAuditEvents(
  rows: JsonRecord[],
  userLabelById: Map<string, string>,
  userEmailById: Map<string, string>,
  permissionById: Map<string, PermissionCatalogEntry>,
  nodeLabelById: Map<string, string>,
): JsonRecord[] {
  return rows.map((row) => {
    const payload = auditPayloadRecord(row);
    const auditActorId = String(row.actor_user_account_id ?? "");
    const objectType = String(row.object_type ?? "");
    const granteeId = String(
      payload.actor_user_account_id ?? payload.owner_user_account_id ?? "",
    );
    const permissionId = String(payload.permission_id ?? "");
    const permission = permissionById.get(permissionId);
    const scopeType = String(payload.scope_type ?? row.scope_type ?? "");
    const scopeIdRaw = payload.scope_id;
    const scopeId =
      scopeIdRaw == null || scopeIdRaw === "" ? null : String(scopeIdRaw);
    const sourceModule = payload.source_module ? String(payload.source_module) : "";
    const targetModule = payload.target_module ? String(payload.target_module) : "";
    const previousStatus =
      payload.previous_status == null || payload.previous_status === ""
        ? null
        : String(payload.previous_status);
    const statusAfter = payload.status == null ? null : String(payload.status);
    const statusTransition = previousStatus
      ? `${previousStatus} → ${statusAfter ?? "–"}`
      : statusAfter
        ? `created as ${statusAfter}`
        : "–";

    const granteeLabel = granteeId ? actorLabel(granteeId, userLabelById) : "–";
    let permissionMeaning = "–";
    let permissionCode = permission?.code ?? (permissionId || "–");

    if (objectType === "module_access_grants") {
      permissionCode = sourceModule && targetModule
        ? `${sourceModule} → ${targetModule} (${String(payload.action ?? "access")})`
        : "Cross-module grant";
      permissionMeaning =
        "Allows this user to read or write across two activated industry modules at the same business.";
    } else if (objectType === "industry_module_activations") {
      const moduleCode = payload.module_code ? String(payload.module_code) : "";
      const moduleLabel =
        INDUSTRY_MODULE_OPTIONS.find((option) => option.id === moduleCode)?.label ??
        (moduleCode || "Registered activity");
      permissionCode = `Registered activity: ${moduleLabel}`;
      permissionMeaning =
        "Industry module registration or withdrawal. Withdrawal changes eligibility for new operations without modifying individual grant rows.";
    } else if (permission) {
      permissionMeaning = permission.description || permission.name;
    } else if (permissionId) {
      permissionMeaning = "Permission catalogue entry not loaded for this event.";
    }

    return {
      ...row,
      actor_label: actorLabel(auditActorId, userLabelById),
      actor_email: userEmailById.get(auditActorId) ?? null,
      grantee_label: granteeLabel,
      grantee_email: granteeId ? userEmailById.get(granteeId) ?? null : null,
      permission_code: permissionCode,
      permission_meaning: permissionMeaning,
      scope_summary: scopeLabelFromParts(scopeType, scopeId, nodeLabelById),
      status_before: previousStatus ?? "–",
      status_after: statusAfter ?? "–",
      status_transition: statusTransition,
    };
  });
}

/** Scoped registered-activity history for the Access management panel. */
export function enrichModuleActivationHistory(
  rows: readonly JsonRecord[],
  userLabelById: Map<string, string>,
  userEmailById: Map<string, string>,
  nodeLabelById: Map<string, string>,
): JsonRecord[] {
  return rows.map((row) => {
    const payload = auditPayloadRecord(row);
    const actorId = String(row.actor_user_account_id ?? "");
    const moduleCode = payload.module_code ? String(payload.module_code) : "";
    const moduleLabel =
      INDUSTRY_MODULE_OPTIONS.find((option) => option.id === moduleCode)?.label ??
      (moduleCode || "Registered activity");
    const scopeType = String(payload.scope_type ?? "");
    const scopeIdRaw = payload.scope_id;
    const scopeId =
      scopeIdRaw == null || scopeIdRaw === "" ? null : String(scopeIdRaw);
    const previousStatus =
      payload.previous_status == null || payload.previous_status === ""
        ? null
        : String(payload.previous_status);
    const statusAfter = payload.status == null ? null : String(payload.status);
    const statusTransition = previousStatus
      ? `${previousStatus} → ${statusAfter ?? "–"}`
      : statusAfter
        ? `created as ${statusAfter}`
        : "–";
    return {
      ...row,
      actor_label: actorLabel(actorId, userLabelById),
      actor_email: userEmailById.get(actorId) ?? null,
      module_code: moduleCode,
      module_label: moduleLabel,
      scope_type: scopeType,
      scope_id: scopeId,
      scope_summary: scopeLabelFromParts(scopeType, scopeId, nodeLabelById),
      previous_status: previousStatus,
      status_after: statusAfter,
      status_transition: statusTransition,
    };
  });
}

/** Directory rows eligible for new grants (login email required by product policy). */
export function directoryRowsWithEmail(rows: JsonRecord[]): JsonRecord[] {
  return rows.filter((row) => row.email != null && String(row.email).trim() !== "");
}
