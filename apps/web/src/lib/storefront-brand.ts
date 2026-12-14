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
    tagline: text(config, "tagline", "Cooked fresh, served with care."),
    description: text(
      config,
      "description",
      "A neighbourhood kitchen with a small, considered menu.",
    ),
    eyebrow: text(config, "eyebrow", "Open today"),
    heroTitle: text(config, "heroTitle", name),
    heroBody: text(
      config,
      "heroBody",
      "A small kitchen, a bright menu and a table that always has room for one more.",
    ),
    heroImage: text(config, "heroImage", firstImage || SAMPLE_STOREFRONT.brand.heroImage),
    storyTitle: text(config, "storyTitle", "Cooked with care."),
    storyBody: text(
      config,
      "storyBody",
      "We build our menu around what is good this week and cook it in small batches.",
    ),
    storyImage: text(config, "storyImage", firstImage || SAMPLE_STOREFRONT.brand.storyImage),
    accent: text(config, "accentColor", SAMPLE_STOREFRONT.brand.accent),
    accentSoft: SAMPLE_STOREFRONT.brand.accentSoft,
    ink: SAMPLE_STOREFRONT.brand.ink,
    background: SAMPLE_STOREFRONT.brand.background,
    surface: SAMPLE_STOREFRONT.brand.surface,
    contactEmail: text(config, "contactEmail", ""),
    contactPhone: text(config, "contactPhone", ""),
    address: text(config, "address", ""),
    instagram: text(config, "instagram", ""),
    deliveryNote: text(config, "deliveryNote", "Delivery available"),
    collectionNote: text(config, "collectionNote", "Collection available"),
    footerNote: text(config, "footerNote", "Cooked fresh, in small batches."),
    logoMark: text(config, "logoMark", initials || "S"),
  };
}
