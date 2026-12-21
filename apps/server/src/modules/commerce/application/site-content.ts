import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";

export interface PublicWebsitePolicy {
  title: string;
  body: string;
  status: "published";
  version: string;
  publishedAt: string;
}

export interface ReviewWebsitePolicy {
  title: string;
  body: string;
  status: "draft" | "review";
  version: string;
  updatedAt: string;
}

export interface PublicSiteContent {
  openingHoursNote: string;
  websitePolicies: Record<string, PublicWebsitePolicy>;
  websitePolicyReviews: Record<string, ReviewWebsitePolicy>;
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
  const reviewsRaw =
    row.websitePolicyReviews &&
    typeof row.websitePolicyReviews === "object" &&
    !Array.isArray(row.websitePolicyReviews)
      ? (row.websitePolicyReviews as Record<string, unknown>)
      : policiesRaw;
  const websitePolicies: Record<string, PublicWebsitePolicy> = {};
  const websitePolicyReviews: Record<string, ReviewWebsitePolicy> = {};
  for (const key of POLICY_KEYS) {
    const policy = publishedPolicy(policiesRaw[key]);
    if (policy) websitePolicies[key] = policy;
    const review = reviewPolicy(reviewsRaw[key]) ?? reviewPolicy(policiesRaw[key]);
    if (review && !policy) websitePolicyReviews[key] = review;
  }
  return {
    openingHoursNote: typeof row.openingHoursNote === "string" ? row.openingHoursNote.trim() : "",
    websitePolicies,
    websitePolicyReviews,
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

function reviewPolicy(value: unknown): ReviewWebsitePolicy | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const body = typeof row.body === "string" ? row.body.trim() : "";
  const title = typeof row.title === "string" ? row.title.trim() : "";
  if ((row.status !== "review" && row.status !== "draft") || body.length < 80 || !title) return null;
  if (/owner input required|draft structure only/i.test(body)) return null;
  return {
    title,
    body,
    status: row.status === "draft" ? "draft" : "review",
    version: typeof row.version === "string" && row.version.trim() ? row.version.trim() : "1.0",
    updatedAt:
      typeof row.updatedAt === "string" && row.updatedAt
        ? row.updatedAt
        : typeof row.publishedAt === "string"
          ? row.publishedAt
          : "",
  };
}
