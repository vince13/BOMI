import type { JsonRecord } from "./records";
import { SYSTEM_ACCOUNT_ID } from "./access-grants";

/** Map tenant login account id → display label from workforce + optional directory rows. */
export function buildUserAccountLabelMap(
  members: readonly JsonRecord[],
  directoryRows: readonly JsonRecord[] = [],
): Map<string, string> {
  const map = new Map<string, string>();
  for (const row of directoryRows) {
    const id = String(row.id ?? "");
    if (!id) continue;
    const label = String(row.display_label ?? row.name ?? row.email ?? "").trim();
    if (label) map.set(id, label);
  }
  for (const row of members) {
    const uid = row.user_account_id;
    if (!uid) continue;
    const name = String(row.legal_name ?? "").trim();
    if (name) map.set(String(uid), name);
  }
  return map;
}

export function workflowActorLabel(
  userAccountId: unknown,
  labels: Map<string, string>,
): string {
  if (!userAccountId) return "–";
  const id = String(userAccountId);
  if (id === SYSTEM_ACCOUNT_ID) return "System account";
  return labels.get(id) ?? "Former or unlinked account";
}