export type WebsiteOnboardingRoute = "new_website" | "existing_website";

export type DiscoveryClass =
  | "already_available"
  | "needs_confirmation"
  | "needs_business_input"
  | "bomi_integration"
  | "business_approval";

export interface StorefrontOnboardingIdentity {
  name: string;
  slug: string;
  publicConfig: Record<string, unknown>;
  domains: ReadonlyArray<{ hostname: string; isPrimary: boolean; status: string }>;
}

export function textConfig(config: Record<string, unknown>, key: string): string {
  const value = config[key];
  return typeof value === "string" ? value.trim() : "";
}

export function flagConfig(config: Record<string, unknown>, key: string): boolean {
  return config[key] === true || config[key] === "true";
}

export function primaryWebsiteHostname(
  domains: StorefrontOnboardingIdentity["domains"],
): string | null {
  const active = domains.filter((domain) => domain.status === "active" && domain.hostname);
  return active.find((domain) => domain.isPrimary)?.hostname ?? active[0]?.hostname ?? null;
}

export function existingWebsiteUrl(storefront: StorefrontOnboardingIdentity): string | null {
  const stored = textConfig(storefront.publicConfig, "existingWebsiteUrl");
  if (stored) return stored.replace(/\/+$/, "");
  const hostname = primaryWebsiteHostname(storefront.domains);
  return hostname ? `https://${hostname}` : null;
}

export function resolveWebsiteOnboardingRoute(
  storefront: StorefrontOnboardingIdentity,
): WebsiteOnboardingRoute {
  const stored = textConfig(storefront.publicConfig, "websiteOnboardingRoute");
  if (stored === "existing_website" || stored === "new_website") return stored;
  const hostname = primaryWebsiteHostname(storefront.domains);
  if (
    hostname &&
    (flagConfig(storefront.publicConfig, "retainExistingWebsiteImagery") ||
      Boolean(textConfig(storefront.publicConfig, "existingWebsiteUrl")))
  ) {
    return "existing_website";
  }
  return "new_website";
}

export function hostnameFromWebsiteUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const hostname = url.hostname.toLowerCase();
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(hostname)) return null;
    if (hostname === "localhost" || hostname.endsWith(".local") || hostname.endsWith(".internal")) {
      return null;
    }
    return hostname;
  } catch {
    return null;
  }
}

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

export function samePhone(left: string, right: string): boolean {
  const a = digitsOnly(left);
  const b = digitsOnly(right);
  if (!a || !b) return false;
  return a === b || a.endsWith(b) || b.endsWith(a);
}

export function sameText(left: string, right: string): boolean {
  return left.trim().replace(/\s+/g, " ").toLowerCase() === right.trim().replace(/\s+/g, " ").toLowerCase();
}

export const DISCOVERY_CLASS_LABEL: Record<DiscoveryClass, string> = {
  already_available: "Already available",
  needs_confirmation: "Needs confirmation",
  needs_business_input: "Needs business input",
  bomi_integration: "BOMI integration configuration",
  business_approval: "Business approval required",
};
