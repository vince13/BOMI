import type {
  CommercePublicCatalogue,
  CommercePublicDeliveryOptions,
  CommercePublicPolicy,
} from "../../../../packages/contracts/src/storefront-commerce";
import { SAMPLE_STOREFRONT } from "./storefront-sample";
import { buildStorefrontBrand } from "./storefront-brand";
import { signStorefrontRequest } from "./storefront-signing";
import type {
  StorefrontCategory,
  StorefrontData,
  StorefrontGeography,
  StorefrontProduct,
} from "./storefront-types";

export class StorefrontTemplateNotConfiguredError extends Error {
  constructor(message = "Storefront template API credentials are not configured.") {
    super(message);
    this.name = "StorefrontTemplateNotConfiguredError";
  }
}

export class StorefrontRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "StorefrontRequestError";
  }
}

function templateConfig() {
  const slug = process.env.STOREFRONT_TEMPLATE_SLUG?.trim();
  const keyPrefix = process.env.STOREFRONT_TEMPLATE_KEY_PREFIX?.trim();
  const signingSecret = process.env.STOREFRONT_TEMPLATE_SIGNING_SECRET?.trim();
  if (!slug || !keyPrefix || !signingSecret) return null;
  return { slug, keyPrefix, signingSecret };
}

export function publicTemplateConfigured(): boolean {
  return templateConfig() !== null;
}

export function demoStorefrontEnabled(): boolean {
  return process.env.BOMI_STOREFRONT_DEMO_MODE === "1";
}

export async function requestStorefrontPublic<T>(
  path: string,
  options: {
    method?: "GET" | "POST";
    body?: unknown;
    idempotencyKey?: string;
    guestToken?: string;
  } = {},
): Promise<T> {
  const config = templateConfig();
  if (!config) throw new StorefrontTemplateNotConfiguredError();
  const method = options.method ?? "GET";
  const signed = signStorefrontRequest({
    keyPrefix: config.keyPrefix,
    signingSecret: config.signingSecret,
    method,
    path,
    body: options.body,
  });
  const base = (
    process.env.BOMI_STOREFRONT_API_URL ??
    process.env.BOMI_API_URL ??
    "http://127.0.0.1:4000"
  ).replace(/\/+$/, "");
  const headers: Record<string, string> = {
    accept: "application/json",
    "x-storefront-key": signed.headers["x-storefront-key"],
    "x-storefront-timestamp": signed.headers["x-storefront-timestamp"],
    "x-storefront-nonce": signed.headers["x-storefront-nonce"],
    "x-storefront-signature": signed.headers["x-storefront-signature"],
  };
  if (options.idempotencyKey) headers["idempotency-key"] = options.idempotencyKey;
  if (options.guestToken) headers["x-guest-token"] = options.guestToken;
  let body: string | undefined;
  if (method === "POST") {
    headers["content-type"] = "application/json";
    body = JSON.stringify(options.body ?? {});
  }
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const code =
      typeof payload === "object" &&
      payload !== null &&
      typeof (payload as { code?: unknown }).code === "string"
        ? String((payload as { code: string }).code)
        : "storefront_request_failed";
    const message =
      typeof payload === "object" &&
      payload !== null &&
      typeof (payload as { message?: unknown }).message === "string"
        ? String((payload as { message: string }).message)
        : "The storefront request could not be completed.";
    throw new StorefrontRequestError(response.status, code, message);
  }
  return payload as T;
}

export async function loadPublicStorefrontData(slug: string): Promise<StorefrontData | null> {
  if (slug === "demo" || (demoStorefrontEnabled() && slug === SAMPLE_STOREFRONT.slug)) {
    return { ...SAMPLE_STOREFRONT, slug };
  }
  const config = templateConfig();
  if (!config || slug !== config.slug) return null;

  const [catalogue, delivery, policies, geography] = await Promise.all([
    requestStorefrontPublic<CommercePublicCatalogue>("/api/v1/storefront/catalogue"),
    requestStorefrontPublic<CommercePublicDeliveryOptions>("/api/v1/storefront/delivery/options"),
    requestStorefrontPublic<CommercePublicPolicy[]>("/api/v1/storefront/policies"),
    requestStorefrontPublic<StorefrontGeography>("/api/v1/storefront/geography"),
  ]);

  const products: StorefrontProduct[] = catalogue.products.map((product, index) => {
    const variants = product.variants.map((variant) => ({
      id: variant.id,
      name: variant.name,
      priceMinor: variant.amountMinor ?? 0,
    }));
    const firstVariant = variants[0];
    const media = product.media.find((item) => item.url)?.url ?? "";
    return {
      id: product.id,
      slug: product.slug,
      name: product.name,
      description: product.description ?? "",
      categorySlug: product.categorySlug ?? "menu",
      priceMinor: firstVariant?.priceMinor ?? 0,
      compareAtMinor: product.variants[0]?.compareAtMinor ?? null,
      currency: product.currencyCode,
      image: media,
      gallery: product.media.flatMap((item) => (item.url ? [item.url] : [])),
      badges: product.variants[0]?.availabilityStatus === "preorder" ? ["Pre-order"] : [],
      variants,
      availability: product.variants[0]?.availabilityStatus ?? "in_stock",
      prepTime: product.variants[0]?.leadTimeMinutes
        ? `${product.variants[0].leadTimeMinutes} min`
        : "",
      tags: [product.productType],
      featured: index < 4,
    };
  });

  const categoryMap = new Map<string, StorefrontCategory>();
  for (const product of catalogue.products) {
    const slugKey = product.categorySlug ?? "menu";
    if (!categoryMap.has(slugKey)) {
      categoryMap.set(slugKey, {
        slug: slugKey,
        name: product.categoryName ?? "Menu",
        description: "",
        image: product.media.find((item) => item.url)?.url ?? "",
      });
    }
  }

  const firstImage = products.find((product) => product.image)?.image ?? "";
  const brand = buildStorefrontBrand(
    catalogue.storefront.name,
    catalogue.storefront.publicConfig,
    firstImage,
  );
  const zone = delivery.zones[0];
  const freeThreshold = zone?.freeDeliveryThresholdMinor ?? null;
  return {
    slug,
    storefrontId: catalogue.storefront.id,
    currency: catalogue.storefront.currencyCode,
    timeZone: catalogue.storefront.timeZone,
    revision: catalogue.revision,
    demo: false,
    brand,
    categories: [...categoryMap.values()],
    products,
    servicePeriods: catalogue.servicePeriods,
    policies,
    geography,
    delivery: {
      zoneId: zone?.id ?? null,
      collectionPointId: zone?.collectionPoints[0]?.id ?? null,
      enabled: Boolean(zone?.deliveryEnabled),
      collectionEnabled: Boolean(zone?.collectionEnabled),
      feeMinor: zone?.deliveryFeeMinor ?? 0,
      minimumOrderMinor: zone?.minimumOrderMinor ?? 0,
      freeDeliveryThresholdMinor: freeThreshold,
      leadTimeMinutes: zone?.leadTimeMinutes ?? 0,
      areas: delivery.zones.map((item) => item.name),
    },
  };
}
