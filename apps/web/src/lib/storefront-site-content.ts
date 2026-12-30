export const WEBSITE_POLICY_KEYS = ["privacy", "terms", "returns", "allergens"] as const;

export type WebsitePolicyKey = (typeof WEBSITE_POLICY_KEYS)[number];
export type WebsitePolicyStatus = "draft" | "review" | "published";

export interface SavedWebsitePolicy {
  title: string;
  body: string;
  status: WebsitePolicyStatus;
  version: string;
  publishedAt: string;
  updatedAt: string;
  ownerApprovalStatus: "required" | "approved";
  publicationStatus: "unpublished" | "published";
}

export interface WebsitePolicyHistoryEntry {
  key: WebsitePolicyKey;
  title: string;
  version: string;
  status: WebsitePolicyStatus;
  updatedAt: string;
  contentHash: string;
}

export const WEBSITE_POLICY_LABELS: Record<WebsitePolicyKey, { title: string; path: string }> = {
  privacy: { title: "Privacy notice", path: "/privacy" },
  terms: { title: "Terms of use", path: "/terms" },
  returns: { title: "Refunds & cancellations", path: "/refunds" },
  allergens: { title: "Allergens & dietary guidance", path: "/allergens" },
};

export function savedOpeningHours(publicConfig: Record<string, unknown>): string {
  return typeof publicConfig.openingHoursNote === "string" ? publicConfig.openingHoursNote.trim() : "";
}

export function hoursAreConfirmed(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && !/hours to be confirmed/i.test(trimmed);
}

function readPolicyMap(
  value: unknown,
): Partial<Record<WebsitePolicyKey, SavedWebsitePolicy>> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const source = value as Record<string, unknown>;
  const policies: Partial<Record<WebsitePolicyKey, SavedWebsitePolicy>> = {};
  for (const key of WEBSITE_POLICY_KEYS) {
    const policy = parseSavedPolicy(source[key]);
    if (policy) policies[key] = policy;
  }
  return policies;
}

export function readPublishedWebsitePolicies(
  publicConfig: Record<string, unknown>,
): Partial<Record<WebsitePolicyKey, SavedWebsitePolicy>> {
  const published = readPolicyMap(publicConfig.websitePolicies);
  return Object.fromEntries(
    Object.entries(published).filter(([, policy]) => policy.status === "published"),
  ) as Partial<Record<WebsitePolicyKey, SavedWebsitePolicy>>;
}

export function readWebsitePolicies(
  publicConfig: Record<string, unknown>,
): Partial<Record<WebsitePolicyKey, SavedWebsitePolicy>> {
  const published = readPolicyMap(publicConfig.websitePolicies);
  const reviews = readPolicyMap(publicConfig.websitePolicyReviews);
  const policies: Partial<Record<WebsitePolicyKey, SavedWebsitePolicy>> = {};
  for (const key of WEBSITE_POLICY_KEYS) {
    const review = reviews[key];
    const live = published[key];
    if (review) policies[key] = review;
    else if (live) policies[key] = live;
  }
  return policies;
}

export function readWebsitePolicyHistory(
  publicConfig: Record<string, unknown>,
): WebsitePolicyHistoryEntry[] {
  const raw = publicConfig.websitePolicyHistory;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const row = entry as Record<string, unknown>;
    const key = WEBSITE_POLICY_KEYS.find((item) => item === row.key);
    if (!key) return [];
    return [
      {
        key,
        title: typeof row.title === "string" ? row.title : WEBSITE_POLICY_LABELS[key].title,
        version: typeof row.version === "string" && row.version.trim() ? row.version.trim() : "1.0",
        status: row.status === "published" ? "published" : row.status === "review" ? "review" : "draft",
        updatedAt: typeof row.updatedAt === "string" ? row.updatedAt : "",
        contentHash: typeof row.contentHash === "string" ? row.contentHash : "",
      },
    ];
  });
}

export function websitePolicyStatusLabel(policy: SavedWebsitePolicy | undefined): string {
  if (!policy) return "draft";
  if (policy.status === "published") return "published";
  if (policy.status === "review") return "owner review";
  return "draft";
}

export function looksLikeUnfinishedPolicyNotes(body: string): boolean {
  return /owner input required|draft structure only|awaiting business-owner approval/i.test(body);
}

/** True when the editor matches the policy already published on the storefront (no pending changes). */
export function policyFormMatchesPublished(
  published: SavedWebsitePolicy | undefined,
  input: { title: string; body: string; version: string },
): boolean {
  if (!published || published.publicationStatus !== "published") return false;
  const title = input.title.trim();
  const body = input.body.trim();
  const version = input.version.trim() || "1.0";
  return (
    published.title.trim() === title &&
    published.body.trim() === body &&
    (published.version.trim() || "1.0") === version
  );
}

function parseSavedPolicy(value: unknown): SavedWebsitePolicy | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const body = typeof row.body === "string" ? row.body : "";
  const title = typeof row.title === "string" ? row.title.trim() : "";
  if (!title && !body.trim()) return null;
  const status: WebsitePolicyStatus =
    row.status === "published" ? "published" : row.status === "review" ? "review" : "draft";
  return {
    title,
    body,
    status,
    version: typeof row.version === "string" && row.version.trim() ? row.version.trim() : "1.0",
    publishedAt: typeof row.publishedAt === "string" ? row.publishedAt : "",
    updatedAt:
      typeof row.updatedAt === "string" && row.updatedAt
        ? row.updatedAt
        : typeof row.publishedAt === "string"
          ? row.publishedAt
          : "",
    ownerApprovalStatus: status === "published" || row.ownerApprovalStatus === "approved" ? "approved" : "required",
    publicationStatus: status === "published" ? "published" : "unpublished",
  };
}

export async function sha256ContentHash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text.trim()));
  const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `sha256:${hex}`;
}
