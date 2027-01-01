import type { JsonRecord } from "./records";

export const SYSTEM_ACCOUNT_ID = "00000000-0000-4000-8000-000000000001";

/** Permission families whose tables allow tenant-level grants. Workforce is anchored to a business. */
export function permissionAllowedAtTenant(code: string): boolean {
  return (
    code === "audit.read" ||
    /^(access|evidence|workflow|commerce|workforce|recruitment)\./.test(code)
  );
}

/** Never expose a raw account UUID in grant tables. */
export function actorLabel(id: string, labels: Map<string, string>): string {
  if (!id) return "–";
  if (id === SYSTEM_ACCOUNT_ID) return "System account";
  return labels.get(id) ?? "Former member";
}

export interface AccessGrantGroup {
  actorId: string;
  label: string;
  email: string | null;
  rows: JsonRecord[];
  activeCount: number;
  scopeCount: number;
}

function compareRows(a: JsonRecord, b: JsonRecord): number {
  return (
    String(a.permission_code ?? "").localeCompare(String(b.permission_code ?? "")) ||
    String(a.scope_label ?? "").localeCompare(String(b.scope_label ?? "")) ||
    String(a.status ?? "").localeCompare(String(b.status ?? ""))
  );
}

/** One row per user; every credential stays available inside the group. */
export function groupAccessGrants(rows: readonly JsonRecord[]): AccessGrantGroup[] {
  const byActor = new Map<string, AccessGrantGroup>();
  for (const row of rows) {
    const actorId = String(row.actor_user_account_id ?? "") || "unknown";
    let group = byActor.get(actorId);
    if (!group) {
      group = {
        actorId,
        label: String(
          row.actor_label ?? (actorId === SYSTEM_ACCOUNT_ID ? "System account" : "Former member"),
        ),
        email: row.actor_email ? String(row.actor_email) : null,
        rows: [],
        activeCount: 0,
        scopeCount: 0,
      };
      byActor.set(actorId, group);
    }
    group.rows.push(row);
  }
  for (const group of byActor.values()) {
    group.rows.sort(compareRows);
    group.activeCount = group.rows.filter((row) => row.status === "active").length;
    group.scopeCount = new Set(group.rows.map((row) => String(row.scope_label ?? ""))).size;
  }
  return [...byActor.values()].sort(
    (a, b) => a.label.localeCompare(b.label) || a.actorId.localeCompare(b.actorId),
  );
}
