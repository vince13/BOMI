import { SAMPLE_STOREFRONT } from "./storefront-sample";
import type { StorefrontBrand } from "./storefront-types";

function text(config: Record<string, unknown>, key: string, fallback: string): string {
  const value = config[key];
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

export function buildStorefrontBrand(
  name: string,
  config: Record<string, unknown>,
  firstImage: string,
): StorefrontBrand {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return {
    name,
    tagline: text(config, "tagline", ""),
    description: text(config, "description", ""),
    eyebrow: text(config, "eyebrow", ""),
    heroTitle: text(config, "heroTitle", name),
    heroBody: text(config, "heroBody", ""),
    heroImage: text(config, "heroImage", firstImage),
    storyTitle: text(config, "storyTitle", ""),
    storyBody: text(config, "storyBody", ""),
    storyImage: text(config, "storyImage", firstImage),
    accent: text(config, "accentColor", SAMPLE_STOREFRONT.brand.accent),
    accentSoft: SAMPLE_STOREFRONT.brand.accentSoft,
    ink: SAMPLE_STOREFRONT.brand.ink,
    background: SAMPLE_STOREFRONT.brand.background,
    surface: SAMPLE_STOREFRONT.brand.surface,
    contactEmail: text(config, "contactEmail", ""),
    contactPhone: text(config, "contactPhone", ""),
    address: text(config, "address", ""),
    instagram: text(config, "instagram", ""),
    deliveryNote: text(config, "deliveryNote", ""),
    collectionNote: text(config, "collectionNote", ""),
    footerNote: text(config, "footerNote", ""),
    logoMark: text(config, "logoMark", initials || "S"),
  };
}
