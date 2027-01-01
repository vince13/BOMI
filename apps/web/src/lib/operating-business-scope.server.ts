import type { NodeChoice } from "./organisation.server";
import { readLocalSession } from "./session.server";

export async function readSessionOperatingBusinessId(): Promise<string | null> {
  const session = await readLocalSession();
  return session?.operatingBusinessId ?? null;
}

/** Business-level invite/grant selectors default to the active operating business. */
export function businessNodesForOperatingContext(
  businessNodes: readonly NodeChoice[],
  operatingBusinessId: string | null,
): NodeChoice[] {
  if (!operatingBusinessId) {
    return [...businessNodes];
  }
  return businessNodes.filter((node) => node.id === operatingBusinessId);
}

export function nodesWithinOperatingBusiness(
  nodes: readonly NodeChoice[],
  operatingBusinessId: string | null,
): NodeChoice[] {
  if (!operatingBusinessId) {
    return [...nodes];
  }
  if (nodes.length === 0) {
    return [];
  }
  const business = nodes.find(
    (node) => node.scopeType === "business" && node.id === operatingBusinessId,
  );
  if (!business) {
    return nodes.filter((node) => node.scopeType === "business" && node.id === operatingBusinessId);
  }
  return nodes.filter((node) => {
    if (node.scopeType === "legal_entity") return false;
    if (node.scopeType === "business") return node.id === operatingBusinessId;
    if (node.businessId) return node.businessId === operatingBusinessId;
    return true;
  });
}