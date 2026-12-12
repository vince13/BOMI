import { apiGet, type ApiResult } from "./api.server";
export type NodeType = "legal_entity" | "business" | "brand" | "branch" | "location";
export interface NodeChoice {
  id: string;
  name: string;
  scopeType: NodeType;
}
export interface EffectivePermission {
  code: string;
  scope_type: string;
  scope_id: string | null;
  source: string;
}

export interface NodeListing {
  nodes: NodeChoice[];
  unavailable: boolean;
}
export async function listNodesDetailed(): Promise<NodeListing> {
  const groups: Array<{ path: string; scopeType: NodeType }> = [
    { path: "/api/v1/organisation/legal-entities", scopeType: "legal_entity" },
    { path: "/api/v1/organisation/businesses", scopeType: "business" },
    { path: "/api/v1/organisation/brands", scopeType: "brand" },
    { path: "/api/v1/organisation/branches", scopeType: "branch" },
    { path: "/api/v1/organisation/locations", scopeType: "location" },
  ];
  const results = await Promise.all(
    groups.map(async (group) => ({
      ...group,
      result: await apiGet<Array<{ id: string; name: string }>>(group.path),
    })),
  );
  return {
    nodes: results.flatMap(({ result, scopeType }) =>
      result.ok ? result.data.map((row) => ({ id: row.id, name: row.name, scopeType })) : [],
    ),
    unavailable: results.some(({ result }) => !result.ok),
  };
}
export async function listPermissions(): Promise<ApiResult<EffectivePermission[]>> {
  return apiGet<EffectivePermission[]>("/api/v1/operational/effective-permissions");
}
export function can(
  permissions: readonly EffectivePermission[],
  code: string,
  node?: NodeChoice,
  scopeType?: NodeType | "tenant",
  scopeId?: string | null,
): boolean {
  const type = scopeType ?? node?.scopeType;
  const id = scopeId ?? node?.id ?? null;
  return permissions.some(
    (permission) =>
      permission.code === code && permission.scope_type === type && permission.scope_id === id,
  );
}

/** Tenant-wide grants (scope_id null) are a real scope, not a wildcard. */
export function canTenant(permissions: readonly EffectivePermission[], code: string): boolean {
  return can(permissions, code, undefined, "tenant", null);
}

export function canAny(
  permissions: readonly EffectivePermission[],
  code: string,
  nodes: readonly NodeChoice[],
): boolean {
  return nodes.some((node) => can(permissions, code, node));
}

export async function listNodes(): Promise<NodeChoice[]> {
  return (await listNodesDetailed()).nodes;
}
