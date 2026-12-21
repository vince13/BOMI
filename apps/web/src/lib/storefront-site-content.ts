export const WEBSITE_POLICY_KEYS = ["privacy", "terms", "returns", "allergens"] as const;

export type WebsitePolicyKey = (typeof WEBSITE_POLICY_KEYS)[number];

export interface SavedWebsitePolicy {
  title: string;
  body: string;
  status: "draft" | "published";
  version: string;
  publishedAt: string;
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

export function readWebsitePolicies(
  publicConfig: Record<string, unknown>,
): Partial<Record<WebsitePolicyKey, SavedWebsitePolicy>> {
  const raw = publicConfig.websitePolicies;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const source = raw as Record<string, unknown>;
  const policies: Partial<Record<WebsitePolicyKey, SavedWebsitePolicy>> = {};
  for (const key of WEBSITE_POLICY_KEYS) {
    const policy = parseSavedPolicy(source[key]);
    if (policy) policies[key] = policy;
  }
  return policies;
}

function parseSavedPolicy(value: unknown): SavedWebsitePolicy | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const body = typeof row.body === "string" ? row.body : "";
  const title = typeof row.title === "string" ? row.title.trim() : "";
  if (!title && !body.trim()) return null;
  return {
    title,
    body,
    status: row.status === "published" ? "published" : "draft",
    version: typeof row.version === "string" && row.version.trim() ? row.version.trim() : "1.0",
    publishedAt: typeof row.publishedAt === "string" ? row.publishedAt : "",
  };
}

export async function sha256ContentHash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text.trim()));
  const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `sha256:${hex}`;
}
