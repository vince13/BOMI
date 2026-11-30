export const industryModules = ["food_and_beverage", "hospitality", "construction"] as const;

export type IndustryModule = (typeof industryModules)[number];

export type ModuleAccessAction = "read" | "write";

export type OrganisationNodeType = "legal_entity" | "business" | "brand" | "branch" | "location";

export interface ModuleActivation {
  module: IndustryModule;
  scopeType: OrganisationNodeType;
  scopeId: string;
  status: "active" | "withdrawn";
}

export interface ModuleAccessGrant {
  actorUserAccountId: string;
  sourceModule: IndustryModule;
  targetModule: IndustryModule;
  action: ModuleAccessAction;
  scopeType: OrganisationNodeType;
  scopeId: string;
  status: "active" | "revoked";
}

export function activeModules(
  activations: readonly ModuleActivation[],
  scope: { scopeType: OrganisationNodeType; scopeId: string },
): IndustryModule[] {
  return industryModules.filter((moduleName) =>
    activations.some(
      (activation) =>
        activation.status === "active" &&
        activation.module === moduleName &&
        activation.scopeType === scope.scopeType &&
        activation.scopeId === scope.scopeId,
    ),
  );
}

/**
 * An exact active grant allows access. Activating the modules does not.
 * A read grant does not allow a write, and a write grant does not allow a read.
 */
export function crossModuleAllowed(
  grants: readonly ModuleAccessGrant[],
  query: {
    actorUserAccountId: string;
    sourceModule: IndustryModule;
    targetModule: IndustryModule;
    action: ModuleAccessAction;
    scopeType: OrganisationNodeType;
    scopeId: string;
  },
): boolean {
  return grants.some(
    (grant) =>
      grant.status === "active" &&
      grant.actorUserAccountId === query.actorUserAccountId &&
      grant.sourceModule === query.sourceModule &&
      grant.targetModule === query.targetModule &&
      grant.action === query.action &&
      grant.scopeType === query.scopeType &&
      grant.scopeId === query.scopeId,
  );
}
