export interface StorefrontVariant {
  id: string;
  name: string;
  priceMinor: number;
  availability: string;
}

export interface StorefrontProduct {
  id: string;
  slug: string;
  name: string;
  description: string;
  categorySlug: string;
  priceMinor: number;
  compareAtMinor: number | null;
  currency: string;
  image: string;
  gallery: string[];
  badges: string[];
  variants: StorefrontVariant[];
  availability: string;
  prepTime: string;
  tags: string[];
  featured: boolean;
}

export interface StorefrontCategory {
  slug: string;
  name: string;
  description: string;
  image: string;
}

export interface StorefrontServicePeriod {
  id: string;
  name: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

export interface StorefrontPolicy {
  id: string;
  policyType: string;
  version: string;
  documentUrl: string;
}

export interface StorefrontBrand {
  name: string;
  tagline: string;
  description: string;
  eyebrow: string;
  heroTitle: string;
  heroBody: string;
  heroImage: string;
  storyTitle: string;
  storyBody: string;
  storyImage: string;
  accent: string;
  accentSoft: string;
  ink: string;
  background: string;
  surface: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  instagram: string;
  deliveryNote: string;
  collectionNote: string;
  footerNote: string;
  logoMark: string;
}

export interface StorefrontGeography {
  countries: Array<{ code: string; name: string }>;
  states: Array<{ id: string; countryCode: string; code: string; name: string }>;
  lgas: Array<{ id: string; stateId: string; code: string; name: string }>;
  localities: Array<{
    id: string;
    lgaId: string;
    parentId: string | null;
    level: string;
    name: string;
    aliases: string[];
  }>;
}

export interface StorefrontDeliveryCoverageArea {
  coverageLevel: "state" | "lga" | "locality";
  stateId: string | null;
  lgaId: string | null;
  localityId: string | null;
}

export interface StorefrontDeliverySlot {
  id: string;
  zoneId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  cutoffMinutes: number;
  capacity: number | null;
}

export interface StorefrontCollectionPoint {
  id: string;
  name: string;
  addressLine: string;
  instructions: string | null;
}

export type StorefrontDeliveryReason =
  "capability_disabled" | "no_delivery_zone" | "no_coverage" | "no_slots" | null;

export type StorefrontCollectionReason = "capability_disabled" | "no_collection_point" | null;

export interface StorefrontData {
  slug: string;
  storefrontId: string;
  currency: string;
  timeZone: string;
  revision: string | null;
  demo: boolean;
  brand: StorefrontBrand;
  categories: StorefrontCategory[];
  products: StorefrontProduct[];
  servicePeriods: StorefrontServicePeriod[];
  policies: StorefrontPolicy[];
  geography: StorefrontGeography;
  delivery: {
    zoneId: string | null;
    collectionPointId: string | null;
    /** General delivery service state for the storefront (capability + active zone). */
    serviceEnabled: boolean;
    /** Delivery can be offered once a covered address is selected and active slots exist. */
    available: boolean;
    reason: StorefrontDeliveryReason;
    coverageConfigured: boolean;
    hasActiveSlots: boolean;
    /** Legacy effective flag kept for compatibility: equals delivery.available. */
    enabled: boolean;
    collectionEnabled: boolean;
    collectionReason: StorefrontCollectionReason;
    feeMinor: number;
    minimumOrderMinor: number;
    freeDeliveryThresholdMinor: number | null;
    leadTimeMinutes: number;
    areas: string[];
    coverageAreas: StorefrontDeliveryCoverageArea[];
    coverageLabels: string[];
    slots: StorefrontDeliverySlot[];
    collectionPoints: StorefrontCollectionPoint[];
  };
}

export interface StorefrontCartLine {
  productId: string;
  variantId: string;
  quantity: number;
}

export function formatMoney(minor: number, currency = "NGN"): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(minor / 100);
}

export function cartTotals(
  lines: readonly StorefrontCartLine[],
  products: readonly StorefrontProduct[],
  delivery: StorefrontData["delivery"],
): {
  subtotalMinor: number;
  deliveryFeeMinor: number;
  totalMinor: number;
  itemCount: number;
  freeDeliveryRemainingMinor: number;
} {
  const subtotalMinor = lines.reduce((total, line) => {
    const product = products.find((item) => item.id === line.productId);
    const variant = product?.variants.find((item) => item.id === line.variantId);
    return total + (variant?.priceMinor ?? product?.priceMinor ?? 0) * line.quantity;
  }, 0);
  const freeThreshold = delivery.freeDeliveryThresholdMinor;
  const deliveryFeeMinor =
    !delivery.available || subtotalMinor === 0
      ? 0
      : freeThreshold !== null && subtotalMinor >= freeThreshold
        ? 0
        : delivery.feeMinor;
  return {
    subtotalMinor,
    deliveryFeeMinor,
    totalMinor: subtotalMinor + deliveryFeeMinor,
    itemCount: lines.reduce((total, line) => total + line.quantity, 0),
    freeDeliveryRemainingMinor:
      freeThreshold === null ? 0 : Math.max(0, freeThreshold - subtotalMinor),
  };
}
