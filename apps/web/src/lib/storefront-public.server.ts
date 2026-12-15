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

export const DEFAULT_STOREFRONT_TEMPLATE_API_TIMEOUT_MS = 45_000;
export const DEFAULT_STOREFRONT_TEMPLATE_API_RETRY_COUNT = 1;
const MAX_STOREFRONT_TEMPLATE_API_TIMEOUT_MS = 2_147_483_647;
const MAX_STOREFRONT_TEMPLATE_API_RETRY_COUNT = 10;
const TRANSIENT_RETRY_STATUSES = new Set([502, 503, 504]);

export type StorefrontFailureCategory =
  "timeout" | "network_error" | "invalid_response" | "upstream_unavailable" | "upstream_rejected";

export class StorefrontTemplateNotConfiguredError extends Error {
  constructor(message = "Storefront template API credentials are not configured.") {
    super(message);
    this.name = "StorefrontTemplateNotConfiguredError";
  }
}

export class StorefrontRequestError extends Error {
  readonly failureCategory: "not_found" | "upstream_unavailable" | "upstream_rejected";

  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "StorefrontRequestError";
    this.failureCategory =
      status === 404 && (code === "storefront_not_published" || code === "storefront_not_found")
        ? "not_found"
        : status >= 500
          ? "upstream_unavailable"
          : "upstream_rejected";
  }
}

export class StorefrontUnavailableError extends Error {
  constructor(
    readonly category: "timeout" | "network_error" | "invalid_response",
    message = "The storefront is temporarily unavailable.",
  ) {
    super(message);
    this.name = "StorefrontUnavailableError";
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

export function storefrontTemplateApiTimeoutMs(
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = env.STOREFRONT_TEMPLATE_API_TIMEOUT_MS?.trim();
  if (!raw || !/^\d+$/.test(raw)) return DEFAULT_STOREFRONT_TEMPLATE_API_TIMEOUT_MS;
  const parsed = Number(raw);
  if (
    !Number.isSafeInteger(parsed) ||
    parsed < 1 ||
    parsed > MAX_STOREFRONT_TEMPLATE_API_TIMEOUT_MS
  ) {
    return DEFAULT_STOREFRONT_TEMPLATE_API_TIMEOUT_MS;
  }
  return parsed;
}

export function storefrontTemplateApiRetryCount(
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = env.STOREFRONT_TEMPLATE_API_RETRY_COUNT?.trim();
  if (!raw || !/^\d+$/.test(raw)) return DEFAULT_STOREFRONT_TEMPLATE_API_RETRY_COUNT;
  const parsed = Number(raw);
  if (
    !Number.isSafeInteger(parsed) ||
    parsed < 0 ||
    parsed > MAX_STOREFRONT_TEMPLATE_API_RETRY_COUNT
  ) {
    return DEFAULT_STOREFRONT_TEMPLATE_API_RETRY_COUNT;
  }
  return parsed;
}

function isTimeoutFailure(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { name?: unknown; code?: unknown };
  return (
    candidate.name === "TimeoutError" ||
    candidate.name === "AbortError" ||
    candidate.code === "ETIMEDOUT" ||
    candidate.code === "UND_ERR_CONNECT_TIMEOUT"
  );
}

function sanitizeEndpoint(path: string): string {
  const clean = path.split(/[?#]/, 1)[0] || "/";
  return clean
    .replace(/^\/api\/v1\/storefront\/orders\/[^/]+$/, "/api/v1/storefront/orders/:reference")
    .replace(/^\/api\/v1\/storefront\/catalogue\/[^/]+$/, "/api/v1/storefront/catalogue/:slug")
    .slice(0, 200);
}

function logStorefrontRequestFailure(input: {
  category: StorefrontFailureCategory;
  endpoint: string;
  upstreamStatus: number | null;
  attempt: number;
  maxAttempts: number;
  willRetry: boolean;
}): void {
  try {
    console.error(
      JSON.stringify({
        ts: new Date().toISOString(),
        level: "warn",
        event: "storefront_template_request_failed",
        service: "bomi-web",
        category: input.category,
        endpoint: sanitizeEndpoint(input.endpoint),
        upstreamStatus: input.upstreamStatus,
        attempt: input.attempt,
        maxAttempts: input.maxAttempts,
        willRetry: input.willRetry,
      }),
    );
  } catch {
    // Observability must never break the request path.
  }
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
  const base = (
    process.env.BOMI_STOREFRONT_API_URL ??
    process.env.BOMI_API_URL ??
    "http://127.0.0.1:4000"
  ).replace(/\/+$/, "");
  const timeoutMs = storefrontTemplateApiTimeoutMs();
  const retryCount = storefrontTemplateApiRetryCount();
  const maxAttempts = method === "GET" ? 1 + retryCount : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    // Re-sign every attempt with a fresh timestamp/nonce so retries never replay a nonce.
    const signed = signStorefrontRequest({
      keyPrefix: config.keyPrefix,
      signingSecret: config.signingSecret,
      method,
      path,
      body: options.body,
    });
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

    let response: Response;
    try {
      response = await fetch(`${base}${path}`, {
        method,
        headers,
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const category = isTimeoutFailure(error) ? "timeout" : "network_error";
      const willRetry = method === "GET" && category === "timeout" && attempt < maxAttempts;
      logStorefrontRequestFailure({
        category,
        endpoint: path,
        upstreamStatus: null,
        attempt,
        maxAttempts,
        willRetry,
      });
      if (willRetry) continue;
      throw new StorefrontUnavailableError(category);
    }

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
      const category: StorefrontFailureCategory =
        response.status >= 500 ? "upstream_unavailable" : "upstream_rejected";
      const willRetry =
        method === "GET" && TRANSIENT_RETRY_STATUSES.has(response.status) && attempt < maxAttempts;
      logStorefrontRequestFailure({
        category,
        endpoint: path,
        upstreamStatus: response.status,
        attempt,
        maxAttempts,
        willRetry,
      });
      if (willRetry) continue;
      throw new StorefrontRequestError(response.status, code, message);
    }

    if (payload === null) {
      logStorefrontRequestFailure({
        category: "invalid_response",
        endpoint: path,
        upstreamStatus: response.status,
        attempt,
        maxAttempts,
        willRetry: false,
      });
      throw new StorefrontUnavailableError("invalid_response");
    }
    return payload as T;
  }

  throw new StorefrontUnavailableError("network_error");
}

export async function loadPublicStorefrontData(slug: string): Promise<StorefrontData | null> {
  if (slug === "demo" || (demoStorefrontEnabled() && slug === SAMPLE_STOREFRONT.slug)) {
    return { ...SAMPLE_STOREFRONT, slug };
  }
  const config = templateConfig();
  if (!config) throw new StorefrontTemplateNotConfiguredError();
  if (slug !== config.slug) return null;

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
      availability: variant.availabilityStatus ?? "in_stock",
    }));
    const availableVariant =
      variants.find((variant) => variant.availability !== "out_of_stock") ?? variants[0];
    const sourceVariant =
      product.variants.find((variant) => variant.id === availableVariant?.id) ??
      product.variants[0];
    const media = product.media.find((item) => item.url)?.url ?? "";
    const allSoldOut = variants.every((variant) => variant.availability === "out_of_stock");
    return {
      id: product.id,
      slug: product.slug,
      name: product.name,
      description: product.description ?? "",
      categorySlug: product.categorySlug ?? "menu",
      priceMinor: availableVariant?.priceMinor ?? 0,
      compareAtMinor: sourceVariant?.compareAtMinor ?? null,
      currency: product.currencyCode,
      image: media,
      gallery: product.media.flatMap((item) => (item.url ? [item.url] : [])),
      badges: sourceVariant?.availabilityStatus === "preorder" ? ["Pre-order"] : [],
      variants,
      availability: allSoldOut ? "out_of_stock" : (availableVariant?.availability ?? "in_stock"),
      prepTime: sourceVariant?.leadTimeMinutes ? `${sourceVariant.leadTimeMinutes} min` : "",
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
  const availableZones = delivery.zones.filter((item) => item.deliveryAvailable);
  const deliveryZone =
    availableZones[0] ??
    delivery.zones.find((item) => item.deliveryEnabled) ??
    delivery.zones[0] ??
    null;
  const collectionAvailable = delivery.collection?.available === true;
  const collectionPoints = collectionAvailable ? delivery.collection.points : [];
  const collectionPoint = collectionPoints[0] ?? null;
  const freeThreshold = deliveryZone?.freeDeliveryThresholdMinor ?? null;
  const coverageAreas = availableZones.flatMap((zone) =>
    zone.coverageAreas.map((area) => ({ ...area, zoneId: zone.id })),
  );
  const stateById = new Map(geography.states.map((state) => [state.id, state] as const));
  const lgaById = new Map(geography.lgas.map((lga) => [lga.id, lga] as const));
  const localityById = new Map(
    geography.localities.map((locality) => [locality.id, locality] as const),
  );
  const coverageLabels = [
    ...new Set(
      coverageAreas
        .map((area) => {
          const state = area.stateId ? stateById.get(area.stateId)?.name : null;
          const lga = area.lgaId ? lgaById.get(area.lgaId)?.name : null;
          const locality = area.localityId ? localityById.get(area.localityId)?.name : null;
          if (area.coverageLevel === "locality" && locality) {
            return [locality, lga, state].filter(Boolean).join(", ");
          }
          if (area.coverageLevel === "lga" && lga) {
            return [lga, state].filter(Boolean).join(", ");
          }
          if (state) return `${state} (state-wide)`;
          return "";
        })
        .filter(Boolean),
    ),
  ];
  const deliverySlots = availableZones.flatMap((zone) =>
    zone.slots.map((slot) => ({
      id: slot.id,
      zoneId: zone.id,
      dayOfWeek: slot.dayOfWeek,
      startTime: slot.startTime,
      endTime: slot.endTime,
      cutoffMinutes: slot.cutoffMinutes,
      capacity: slot.capacity,
    })),
  );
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
      zoneId: deliveryZone?.id ?? null,
      collectionPointId: collectionAvailable ? (collectionPoint?.id ?? null) : null,
      serviceEnabled: delivery.delivery?.serviceEnabled === true,
      available: delivery.delivery?.available === true,
      reason: delivery.delivery ? delivery.delivery.reason : "capability_disabled",
      coverageConfigured: delivery.delivery?.coverageConfigured === true,
      hasActiveSlots: delivery.delivery?.hasActiveSlots === true,
      enabled: delivery.delivery?.available === true,
      collectionEnabled: collectionAvailable,
      collectionReason: collectionAvailable
        ? null
        : delivery.collection
          ? delivery.collection.reason
          : "capability_disabled",
      feeMinor: deliveryZone?.deliveryFeeMinor ?? 0,
      minimumOrderMinor: deliveryZone?.minimumOrderMinor ?? 0,
      freeDeliveryThresholdMinor: freeThreshold,
      leadTimeMinutes: deliveryZone?.leadTimeMinutes ?? 0,
      areas: delivery.zones.map((item) => item.name),
      coverageAreas: coverageAreas.map((area) => ({
        coverageLevel: area.coverageLevel,
        stateId: area.stateId,
        lgaId: area.lgaId,
        localityId: area.localityId,
      })),
      coverageLabels,
      slots: deliverySlots,
      collectionPoints,
    },
  };
}
