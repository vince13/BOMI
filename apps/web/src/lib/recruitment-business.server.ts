import { listNodes } from "./organisation.server";

const DSAMS_BUSINESS_ID = "4f7342ef-3379-48dc-94df-ec7c6329c752";

export async function defaultRecruitmentBusinessId(): Promise<string | undefined> {
  const nodes = await listNodes();
  return (
    nodes.find((node) => node.scopeType === "business" && node.id === DSAMS_BUSINESS_ID)?.id ??
    nodes.find((node) => node.scopeType === "business")?.id
  );
}

export function careersSiteBaseUrl(primaryHostname?: string | null): string {
  if (primaryHostname?.trim()) {
    return `https://${primaryHostname.replace(/^https?:\/\//, "")}`;
  }
  return "https://dsamsovenandtable.com";
}