import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

export interface PublicWebsitePolicy {
  title: string;
  body: string;
  status: "published";
  version: string;
  publishedAt: string;
}

export interface PublicSiteContent {
  openingHoursNote: string;
  websitePolicies: Record<string, PublicWebsitePolicy>;
}

const POLICY_KEYS = ["privacy", "terms", "returns", "allergens"] as const;

export async function publicSiteContent(client: SessionQueryClient): Promise<PublicSiteContent> {
  const result = await client.query<{ content: unknown }>(
    "SELECT bomi.storefront_public_site_content() AS content",
  );
  const content = result.rows[0]?.content;
  if (content == null) {
    throw new ApiException(404, "storefront_not_found", "Storefront is not available.");
  }
  return normalizeSiteContent(content);
}

export function normalizeSiteContent(value: unknown): PublicSiteContent {
  const row = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const policiesRaw =
    row.websitePolicies && typeof row.websitePolicies === "object" && !Array.isArray(row.websitePolicies)
      ? (row.websitePolicies as Record<string, unknown>)
      : {};
  const websitePolicies: Record<string, PublicWebsitePolicy> = {};
  for (const key of POLICY_KEYS) {
    const policy = publishedPolicy(policiesRaw[key]);
    if (policy) websitePolicies[key] = policy;
  }
  return {
    openingHoursNote: typeof row.openingHoursNote === "string" ? row.openingHoursNote.trim() : "",
    websitePolicies,
  };
}

function publishedPolicy(value: unknown): PublicWebsitePolicy | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const body = typeof row.body === "string" ? row.body.trim() : "";
  const title = typeof row.title === "string" ? row.title.trim() : "";
  if (row.status !== "published" || body.length < 80 || !title) return null;
  return {
    title,
    body,
    status: "published",
    version: typeof row.version === "string" && row.version.trim() ? row.version.trim() : "1.0",
    publishedAt: typeof row.publishedAt === "string" ? row.publishedAt : "",
  };
}
