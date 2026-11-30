export const evidenceAccessPermissions = [
  "evidence.capture",
  "evidence.read",
  "evidence.annotate",
  "audit.read",
] as const;

export type EvidenceAccessPermission = (typeof evidenceAccessPermissions)[number];

export type CatalogueScopeType = "tenant" | "legal_entity" | "business" | "brand" | "branch" | "location";

export interface CataloguePermissionGrant {
  actorUserAccountId: string;
  permissionCode: EvidenceAccessPermission;
  scopeType: CatalogueScopeType;
  scopeId: string | null;
  status: "active" | "revoked";
}

/**
 * An exact active grant allows that permission only.
 * Capture does not imply read or annotation. A node does not cover another node.
 */
export function cataloguePermissionAllowed(
  grants: readonly CataloguePermissionGrant[],
  query: {
    actorUserAccountId: string;
    permissionCode: EvidenceAccessPermission;
    scopeType: CatalogueScopeType;
    scopeId: string | null;
  },
): boolean {
  return grants.some(
    (grant) =>
      grant.status === "active" &&
      grant.actorUserAccountId === query.actorUserAccountId &&
      grant.permissionCode === query.permissionCode &&
      grant.scopeType === query.scopeType &&
      grant.scopeId === query.scopeId,
  );
}
