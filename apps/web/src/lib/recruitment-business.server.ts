import { listNodes } from "./organisation.server";
import { readLocalSession } from "./session.server";

const DSAMS_BUSINESS_ID = "4f7342ef-3379-48dc-94df-ec7c6329c752";

export async function defaultRecruitmentBusinessId(): Promise<string | undefined> {
  const nodes = await listNodes();
  return (
    nodes.find((node) => node.scopeType === "business" && node.id === DSAMS_BUSINESS_ID)?.id ??
    nodes.find((node) => node.scopeType === "business")?.id
  );
}

/** Prefer the session operating business for careers/settings; fallback for legacy single-business tenants. */
export async function recruitmentBusinessIdForSession(): Promise<string | undefined> {
  const session = await readLocalSession();
  if (session?.operatingBusinessId) {
    return session.operatingBusinessId;
  }
  return defaultRecruitmentBusinessId();
}

export function careersSiteBaseUrl(primaryHostname?: string | null): string {
  if (primaryHostname?.trim()) {
    return `https://${primaryHostname.replace(/^https?:\/\//, "")}`;
  }
  return "https://dsamsovenandtable.com";
}