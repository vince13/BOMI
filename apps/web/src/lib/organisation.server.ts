import { apiGet, type ApiResult } from "./api.server";
export type NodeType = "legal_entity" | "business" | "brand" | "branch" | "location";
export interface NodeChoice {
  id: string;
  name: string;
  scopeType: NodeType;
  /** Owning business for business/brand/branch/location nodes (mirrors bomi.scope_business_id). */
  businessId?: string | null;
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
  const rawRows = (
    scopeType: NodeType,
  ): Array<{ id: string; name: string; business_id?: string | null; branch_id?: string | null }> => {
    const entry = results.find((item) => item.scopeType === scopeType);
    return entry?.result.ok ? (entry.result.data as Array<Record<string, unknown>>) as Array<{
      id: string;
      name: string;
      business_id?: string | null;
      branch_id?: string | null;
    }> : [];
  };
  const branchBusiness = new Map(
    rawRows("branch").map((row) => [row.id, row.business_id ?? null]),
  );
  const nodes: NodeChoice[] = [];
  for (const scopeType of ["legal_entity", "business", "brand", "branch", "location"] as const) {
    for (const row of rawRows(scopeType)) {
      let businessId: string | null = null;
      if (scopeType === "business") businessId = row.id;
      else if (scopeType === "brand" || scopeType === "branch") businessId = row.business_id ?? null;
      else if (scopeType === "location" && row.branch_id) {
        businessId = branchBusiness.get(row.branch_id) ?? null;
      }
      nodes.push({ id: row.id, name: row.name, scopeType, businessId });
    }
  }
  return {
    nodes,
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
