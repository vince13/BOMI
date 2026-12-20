import { apiGet, type ApiResult } from "./api.server";
import {
  listNodesDetailed,
  listPermissions,
  type EffectivePermission,
  type NodeChoice,
} from "./organisation.server";
import { buildStorefrontBrand } from "./storefront-brand";
import type {
  StorefrontCategory,
  StorefrontData,
  StorefrontProduct,
  StorefrontServicePeriod,
} from "./storefront-types";

interface StorefrontCapability {
  capability: string;
  enabled: boolean;
  config: Record<string, unknown>;
}

interface StorefrontDomain {
  id: string;
  hostname: string;
  isPrimary: boolean;
  status: string;
}

export interface WorkspaceStorefront {
  id: string;
  tenantId: string;
  businessId: string;
  businessName: string;
  legalEntityName: string;
  branchId: string | null;
  name: string;
  slug: string;
  status: string;
  publicationState: string;
  defaultCurrency: string;
  timeZone: string;
  publicConfig: Record<string, unknown>;
  capabilities: StorefrontCapability[];
  domains: StorefrontDomain[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceVariant {
  id: string;
  sku: string;
  name: string;
  optionValues: Record<string, unknown>;
  position: number;
  status: string;
  prices: Array<{
    priceListId: string;
    priceListCode: string;
    currencyCode: string;
    amountMinor: number;
    compareAtMinor: number | null;
    taxBehavior: string;
  }>;
  availability: Array<{
    locationId: string | null;
    availabilityStatus: string;
    quantity: number | null;
    leadTimeMinutes: number | null;
  }>;
}

export interface WorkspaceProduct {
  id: string;
  businessId: string;
  categoryId: string | null;
  categorySlug: string | null;
  categoryName: string | null;
  fbProductId: string | null;
  slug: string;
  name: string;
  description: string | null;
  productType: string;
  status: string;
  attributes: Record<string, unknown>;
  variants: WorkspaceVariant[];
  media: Array<{
    linkId: string;
    variantId: string | null;
    mediaId: string;
    bucket: string;
    objectKey: string;
    publicPath: string;
    contentType: string;
    altText: string | null;
    visibility: string;
    status: string;
    position: number;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceCategory {
  id: string;
  businessId: string;
  parentId: string | null;
  slug: string;
  name: string;
  description: string | null;
  position: number;
  status: string;
}

export interface WorkspacePriceList {
  id: string;
  businessId: string;
  code: string;
  name: string;
  currencyCode: string;
  status: string;
  isDefault: boolean;
}

export interface WorkspaceDeliveryZone {
  id: string;
  tenantId: string;
  storefrontId: string;
  branchId: string | null;
  name: string;
  status: string;
  currencyCode: string;
  deliveryEnabled: boolean;
  collectionEnabled: boolean;
  deliveryFeeMinor: number;
  minimumOrderMinor: number;
  freeDeliveryThresholdMinor: number | null;
  leadTimeMinutes: number;
  capacityPerSlot: number | null;
  areas: Array<{
    id: string;
    zoneId: string;
    zone_id?: string;
    coverage_level?: string;
    coverageLevel?: string;
    state_id?: string | null;
    stateId?: string | null;
    lga_id?: string | null;
    lgaId?: string | null;
    locality_id?: string | null;
    localityId?: string | null;
  }>;
  slots: Array<{
    id: string;
    zoneId?: string;
    zone_id?: string;
    day_of_week?: number;
    dayOfWeek?: number;
    start_time?: string;
    startTime?: string;
    end_time?: string;
    endTime?: string;
    cutoff_minutes?: number;
    cutoffMinutes?: number;
    capacity: number | null;
    status: string;
  }>;
}

export interface WorkspacePolicy {
  id: string;
  businessId: string | null;
  policyType: string;
  version: string;
  status: string;
  effectiveAt: string;
  documentUrl: string;
}

export interface WorkspaceServicePeriod extends StorefrontServicePeriod {
  status: string;
  position: number;
}

export interface WorkspaceCatalogueItem {
  id: string;
  productId: string;
  slug: string;
  name: string;
  productStatus: string;
  priceListId: string;
  priceListName: string;
  status: string;
  position: number;
  publishedAt: string | null;
}

export interface WorkspaceMedia {
  id: string;
  businessId: string;
  bucket: string;
  objectKey: string;
  publicPath: string;
  contentType: string;
  byteSize: number | null;
  altText: string | null;
  rightsNote: string | null;
  visibility: string;
  status: string;
  createdAt: string;
}

export interface WorkspaceGeography {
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

export interface SetupStep {
  id: "identity" | "appearance" | "catalogue" | "delivery" | "policy" | "publish";
  title: string;
  description: string;
  complete: boolean;
  href: string;
}

export interface StorefrontWorkspace {
  storefront: WorkspaceStorefront;
  products: WorkspaceProduct[];
  categories: WorkspaceCategory[];
  priceLists: WorkspacePriceList[];
  zones: WorkspaceDeliveryZone[];
  policies: WorkspacePolicy[];
  servicePeriods: WorkspaceServicePeriod[];
  catalogue: WorkspaceCatalogueItem[];
  media: WorkspaceMedia[];
  geography: WorkspaceGeography;
  nodes: NodeChoice[];
  permissions: EffectivePermission[];
  checklist: SetupStep[];
  preview: StorefrontData;
  unavailable: boolean;
}

export async function listStorefronts(): Promise<ApiResult<WorkspaceStorefront[]>> {
  return apiGet<WorkspaceStorefront[]>("/api/v1/commerce/storefronts");
}

function normalizeGeography(value: unknown): WorkspaceGeography {
  const row = asRecord(value);
  return {
    countries: Array.isArray(row.countries) ? (row.countries as WorkspaceGeography["countries"]) : [],
    states: Array.isArray(row.states) ? (row.states as WorkspaceGeography["states"]) : [],
    lgas: Array.isArray(row.lgas) ? (row.lgas as WorkspaceGeography["lgas"]) : [],
    localities: Array.isArray(row.localities)
      ? (row.localities as WorkspaceGeography["localities"])
      : [],
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function number(value: unknown, fallback = 0): number {
  return typeof value === "number" ? value : Number(value ?? fallback);
}

function iso(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Date) return value.toISOString();
  return "";
}

function mapProduct(value: unknown): WorkspaceProduct {
  const row = asRecord(value);
  return {
    id: String(row.id),
    businessId: String(row.businessId),
    categoryId: typeof row.categoryId === "string" ? row.categoryId : null,
    categorySlug: typeof row.categorySlug === "string" ? row.categorySlug : null,
    categoryName: typeof row.categoryName === "string" ? row.categoryName : null,
    fbProductId: typeof row.fbProductId === "string" ? row.fbProductId : null,
    slug: String(row.slug),
    name: String(row.name),
    description: typeof row.description === "string" ? row.description : null,
    productType: String(row.productType),
    status: String(row.status),
    attributes: asRecord(row.attributes),
    variants: Array.isArray(row.variants)
      ? row.variants.map((variant) => {
          const item = asRecord(variant);
          return {
            id: String(item.id),
            sku: String(item.sku),
            name: String(item.name),
            optionValues: asRecord(item.optionValues),
            position: number(item.position),
            status: String(item.status),
            prices: Array.isArray(item.prices)
              ? item.prices.map((price) => {
                  const entry = asRecord(price);
                  return {
                    priceListId: String(entry.priceListId),
                    priceListCode: String(entry.priceListCode),
                    currencyCode: String(entry.currencyCode),
                    amountMinor: number(entry.amountMinor),
                    compareAtMinor:
                      entry.compareAtMinor === null ? null : number(entry.compareAtMinor),
                    taxBehavior: String(entry.taxBehavior),
                  };
                })
              : [],
            availability: Array.isArray(item.availability)
              ? item.availability.map((availability) => {
                  const entry = asRecord(availability);
                  return {
                    locationId: typeof entry.locationId === "string" ? entry.locationId : null,
                    availabilityStatus: String(entry.availabilityStatus),
                    quantity: entry.quantity === null ? null : number(entry.quantity),
                    leadTimeMinutes:
                      entry.leadTimeMinutes === null ? null : number(entry.leadTimeMinutes),
                  };
                })
              : [],
          };
        })
      : [],
    media: Array.isArray(row.media)
      ? row.media.map((media) => {
          const entry = asRecord(media);
          return {
            linkId: String(entry.linkId),
            variantId: typeof entry.variantId === "string" ? entry.variantId : null,
            mediaId: String(entry.mediaId),
            bucket: String(entry.bucket),
            objectKey: String(entry.objectKey),
            publicPath: String(entry.publicPath),
            contentType: String(entry.contentType),
            altText: typeof entry.altText === "string" ? entry.altText : null,
            visibility: String(entry.visibility),
            status: String(entry.status),
            position: number(entry.position),
          };
        })
      : [],
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

function mediaUrl(publicPath: string, tenantId: string): string {
  if (!publicPath) return "";
  if (/^https?:\/\//i.test(publicPath)) return publicPath;
  const base = process.env.COMMERCE_PUBLIC_MEDIA_BASE_URL?.trim();
  if (!base) return "";
  return `${base.replace(/\/+$/, "")}/${tenantId}/${publicPath.replace(/^\/+/, "")}`;
}

function previewProduct(
  product: WorkspaceProduct,
  index: number,
  priceListId: string | undefined,
  tenantId: string,
): StorefrontProduct {
  const variants = product.variants.flatMap((variant) => {
    const price = priceListId
      ? variant.prices.find((entry) => entry.priceListId === priceListId)
      : variant.prices[0];
    const availability = variant.availability[0]?.availabilityStatus ?? "in_stock";
    return price
      ? [{ id: variant.id, name: variant.name, priceMinor: price.amountMinor, availability }]
      : [];
  });
  const availableVariant =
    variants.find((variant) => variant.availability !== "out_of_stock") ?? variants[0];
  const sourceVariant =
    product.variants.find((variant) => variant.id === availableVariant?.id) ?? product.variants[0];
  const sourceAvailability = sourceVariant?.availability[0]?.availabilityStatus ?? "in_stock";
  const allSoldOut = variants.every((variant) => variant.availability === "out_of_stock");
  const image = product.media
    .filter((media) => media.status === "approved" && media.visibility === "public")
    .map((media) => mediaUrl(media.publicPath, tenantId))
    .find(Boolean);
  const price = availableVariant?.priceMinor ?? 0;
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description ?? "",
    categorySlug: product.categorySlug ?? "menu",
    priceMinor: price,
    compareAtMinor: null,
    currency: "NGN",
    image: image ?? "",
    gallery: image ? [image] : [],
    badges: [
      ...(product.status === "draft" ? ["Draft"] : []),
      ...(sourceAvailability === "preorder" ? ["Pre-order"] : []),
    ],
    variants,
    availability: allSoldOut ? "out_of_stock" : sourceAvailability,
    prepTime: sourceVariant?.availability[0]?.leadTimeMinutes
      ? `${sourceVariant.availability[0]?.leadTimeMinutes} min`
      : "",
    tags: [product.productType],
    featured: index < 4,
  };
}

function buildPreview(
  storefront: WorkspaceStorefront,
  products: WorkspaceProduct[],
  categories: WorkspaceCategory[],
  zones: WorkspaceDeliveryZone[],
  policies: WorkspacePolicy[],
  servicePeriods: WorkspaceServicePeriod[],
  catalogue: WorkspaceCatalogueItem[],
  geography: WorkspaceGeography,
): StorefrontData {
  const priceListId =
    catalogue.find((item) => item.status === "published")?.priceListId ??
    undefined;
  const mapped = products
    .filter((product) => product.status === "draft" || product.status === "active")
    .map((product, index) => previewProduct(product, index, priceListId, storefront.tenantId));
  const firstImage = mapped.find((product) => product.image)?.image ?? "";
  const categoryImages = new Map(
    mapped.map((product) => [product.categorySlug, product.image] as const),
  );
  const activeZones = zones.filter((item) => item.status === "active");
  const deliveryCapability = storefront.capabilities.some(
    (capability) => capability.capability === "delivery" && capability.enabled,
  );
  const collectionCapability = storefront.capabilities.some(
    (capability) => capability.capability === "collection" && capability.enabled,
  );
  const deliveryZones = activeZones.filter((item) => {
    if (!deliveryCapability || !item.deliveryEnabled) return false;
    const hasAreas = item.areas.length > 0;
    const hasActiveSlots = item.slots.some(
      (slot) => (slot.status ?? "active").toLowerCase() === "active",
    );
    return hasAreas && hasActiveSlots;
  });
  const zone =
    deliveryZones[0] ?? activeZones.find((item) => item.deliveryEnabled) ?? activeZones[0];
  const deliveryAvailable = deliveryCapability && deliveryZones.length > 0;
  const activeDeliveryZonesForReason = activeZones.filter((item) => item.deliveryEnabled);
  const hasCoverage = activeDeliveryZonesForReason.some((item) => item.areas.length > 0);
  const hasSlotsForCoveredZone = activeDeliveryZonesForReason.some(
    (item) =>
      item.areas.length > 0 &&
      item.slots.some((slot) => (slot.status ?? "active").toLowerCase() === "active"),
  );
  const deliveryReason = !deliveryCapability
    ? "capability_disabled"
    : activeDeliveryZonesForReason.length === 0
      ? "no_delivery_zone"
      : !hasCoverage
        ? "no_coverage"
        : !hasSlotsForCoveredZone
          ? "no_slots"
          : deliveryAvailable
            ? null
            : "no_slots";
  const stateById = new Map(geography.states.map((state) => [state.id, state] as const));
  const lgaById = new Map(geography.lgas.map((lga) => [lga.id, lga] as const));
  const localityById = new Map(
    geography.localities.map((locality) => [locality.id, locality] as const),
  );
  const coverageAreas = deliveryZones.flatMap((item) =>
    item.areas.map((area) => {
      const level = area.coverage_level ?? area.coverageLevel ?? "state";
      return {
        coverageLevel:
          level === "locality"
            ? ("locality" as const)
            : level === "lga"
              ? ("lga" as const)
              : ("state" as const),
        stateId: area.state_id ?? area.stateId ?? null,
        lgaId: area.lga_id ?? area.lgaId ?? null,
        localityId: area.locality_id ?? area.localityId ?? null,
      };
    }),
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
          if (area.coverageLevel === "lga" && lga) return [lga, state].filter(Boolean).join(", ");
          return state ? `${state} (state-wide)` : "";
        })
        .filter(Boolean),
    ),
  ];
  const deliverySlots = deliveryZones.flatMap((item) =>
    item.slots
      .filter((slot) => (slot.status ?? "active").toLowerCase() === "active")
      .map((slot) => ({
        id: slot.id,
        zoneId: item.id,
        dayOfWeek: slot.dayOfWeek ?? slot.day_of_week ?? 0,
        startTime: slot.startTime ?? slot.start_time ?? "00:00",
        endTime: slot.endTime ?? slot.end_time ?? "00:00",
        cutoffMinutes: slot.cutoffMinutes ?? slot.cutoff_minutes ?? 0,
        capacity: slot.capacity,
      })),
  );
  const activePolicies = policies.filter((policy) => policy.status === "active");
  return {
    slug: storefront.slug,
    storefrontId: storefront.id,
    currency: storefront.defaultCurrency,
    timeZone: storefront.timeZone,
    revision: storefront.updatedAt,
    demo: false,
    brand: buildStorefrontBrand(storefront.name, storefront.publicConfig, firstImage),
    categories:
      categories.length > 0
        ? categories
            .filter((category) => category.status === "active")
            .map<StorefrontCategory>((category) => ({
              slug: category.slug,
              name: category.name,
              description: category.description ?? "",
              image: categoryImages.get(category.slug) ?? firstImage,
            }))
        : [
            {
              slug: "menu",
              name: "Menu",
              description: "",
              image: firstImage,
            },
          ],
    products: mapped,
    servicePeriods: servicePeriods.filter((period) => period.status === "active"),
    policies: activePolicies.map((policy) => ({
      id: policy.id,
      policyType: policy.policyType,
      version: policy.version,
      documentUrl: policy.documentUrl,
    })),
    geography,
    delivery: {
      zoneId: zone?.id ?? null,
      collectionPointId: null,
      serviceEnabled: deliveryCapability && activeDeliveryZonesForReason.length > 0,
      available: deliveryAvailable,
      reason: deliveryReason,
      coverageConfigured: hasCoverage,
      hasActiveSlots: hasSlotsForCoveredZone,
      enabled: deliveryAvailable,
      collectionEnabled: false,
      collectionReason: collectionCapability ? "no_collection_point" : "capability_disabled",
      feeMinor: zone?.deliveryFeeMinor ?? 0,
      minimumOrderMinor: zone?.minimumOrderMinor ?? 0,
      freeDeliveryThresholdMinor: zone?.freeDeliveryThresholdMinor ?? null,
      leadTimeMinutes: zone?.leadTimeMinutes ?? 0,
      areas: zone?.areas.length
        ? [`${zone.areas.length} area${zone.areas.length === 1 ? "" : "s"}`]
        : [],
      coverageAreas,
      coverageLabels,
      slots: deliverySlots,
      collectionPoints: [],
    },
  };
}

function checklistFor(input: {
  storefront: WorkspaceStorefront;
  products: WorkspaceProduct[];
  zones: WorkspaceDeliveryZone[];
  policies: WorkspacePolicy[];
  catalogue: WorkspaceCatalogueItem[];
}): SetupStep[] {
  const config = input.storefront.publicConfig;
  const published = input.catalogue.some((item) => item.status === "published");
  const activeZones = input.zones.filter((zone) => zone.status === "active");
  const activePrivacy = input.policies.some(
    (policy) => policy.policyType === "privacy" && policy.status === "active",
  );
  return [
    {
      id: "identity",
      title: "Business details",
      description: "Name, contact details and a short introduction.",
      complete: Boolean(
        input.storefront.name &&
        input.storefront.slug &&
        typeof config.contactEmail === "string" &&
        config.contactEmail &&
        typeof config.address === "string" &&
        config.address,
      ),
      href: `/storefront/${input.storefront.id}`,
    },
    {
      id: "appearance",
      title: "Appearance",
      description: "Choose your colours, imagery and homepage story.",
      complete: Boolean(
        typeof config.tagline === "string" &&
        config.tagline &&
        ((typeof config.heroImage === "string" && config.heroImage) ||
          config.retainExistingWebsiteImagery === true ||
          config.retainExistingWebsiteImagery === "true"),
      ),
      href: `/storefront/${input.storefront.id}/appearance`,
    },
    {
      id: "catalogue",
      title: "Catalogue",
      description: "Add approved products and prices, then publish at least one item to the storefront.",
      complete: published && input.products.some((product) => product.status === "active"),
      href: `/storefront/${input.storefront.id}/catalogue`,
    },
    {
      id: "delivery",
      title: "Delivery & collection",
      description: "Set where you deliver, what you charge and when.",
      complete: activeZones.some(
        (zone) =>
          zone.areas.length > 0 &&
          (zone.deliveryEnabled || zone.collectionEnabled) &&
          zone.status === "active",
      ),
      href: `/storefront/${input.storefront.id}/delivery`,
    },
    {
      id: "policy",
      title: "Policies",
      description: "Attach the privacy and terms version customers accept.",
      complete: activePrivacy,
      href: `/storefront/${input.storefront.id}`,
    },
    {
      id: "publish",
      title: "Publish",
      description: "Review the customer preview and publish when ready.",
      complete:
        input.storefront.status === "active" && input.storefront.publicationState === "published",
      href: `/storefront/${input.storefront.id}/preview`,
    },
  ];
}

export async function loadStorefrontWorkspace(
  storefrontId: string,
): Promise<
  { ok: true; workspace: StorefrontWorkspace } | { ok: false; status: number; message: string }
> {
  const storefrontResult = await apiGet<WorkspaceStorefront>(
    `/api/v1/commerce/storefronts/${encodeURIComponent(storefrontId)}`,
  );
  if (!storefrontResult.ok) {
    return {
      ok: false,
      status: storefrontResult.status,
      message: storefrontResult.message,
    };
  }
  const storefront = storefrontResult.data;
  const [
    productsResult,
    categoriesResult,
    priceListsResult,
    zonesResult,
    policiesResult,
    periodsResult,
    catalogueResult,
    mediaResult,
    geographyResult,
    nodes,
    permissions,
  ] = await Promise.all([
    apiGet<unknown[]>("/api/v1/commerce/products"),
    apiGet<unknown[]>("/api/v1/commerce/categories"),
    apiGet<unknown[]>("/api/v1/commerce/price-lists"),
    apiGet<unknown[]>("/api/v1/commerce/delivery-zones"),
    apiGet<unknown[]>("/api/v1/commerce/policy-versions"),
    apiGet<WorkspaceServicePeriod[]>(
      `/api/v1/commerce/service-periods?storefrontId=${encodeURIComponent(storefrontId)}`,
    ),
    apiGet<WorkspaceCatalogueItem[]>(
      `/api/v1/commerce/storefronts/${encodeURIComponent(storefrontId)}/catalogue`,
    ),
    apiGet<WorkspaceMedia[]>(
      `/api/v1/commerce/media?businessId=${encodeURIComponent(storefront.businessId)}`,
    ),
    apiGet<WorkspaceGeography>("/api/v1/commerce/geography"),
    listNodesDetailed(),
    listPermissions(),
  ]);
  const products = (productsResult.ok ? productsResult.data : [])
    .map(mapProduct)
    .filter((product) => product.businessId === storefront.businessId);
  const categories: WorkspaceCategory[] = (categoriesResult.ok ? categoriesResult.data : [])
    .map((value) => {
      const row = asRecord(value);
      return {
        id: String(row.id),
        businessId: String(row.business_id ?? ""),
        parentId: typeof row.parent_id === "string" ? row.parent_id : null,
        slug: String(row.slug),
        name: String(row.name),
        description: typeof row.description === "string" ? row.description : null,
        position: number(row.position),
        status: String(row.status),
      };
    })
    .filter((category) => category.businessId === storefront.businessId);
  const priceLists: WorkspacePriceList[] = (priceListsResult.ok ? priceListsResult.data : [])
    .map((value) => {
      const row = asRecord(value);
      return {
        id: String(row.id),
        businessId: String(row.business_id ?? ""),
        code: String(row.code),
        name: String(row.name),
        currencyCode: String(row.currency_code ?? "NGN").trim(),
        status: String(row.status),
        isDefault: Boolean(row.is_default),
      };
    })
    .filter((list) => list.businessId === storefront.businessId);
  const zones: WorkspaceDeliveryZone[] = (zonesResult.ok ? zonesResult.data : [])
    .map((value) => {
      const row = asRecord(value);
      return {
        id: String(row.id),
        tenantId: String(row.tenant_id),
        storefrontId: String(row.storefront_id),
        branchId: typeof row.branch_id === "string" ? row.branch_id : null,
        name: String(row.name),
        status: String(row.status),
        currencyCode: String(row.currency_code ?? "NGN").trim(),
        deliveryEnabled: Boolean(row.delivery_enabled),
        collectionEnabled: Boolean(row.collection_enabled),
        deliveryFeeMinor: number(row.delivery_fee_minor),
        minimumOrderMinor: number(row.minimum_order_minor),
        freeDeliveryThresholdMinor:
          row.free_delivery_threshold_minor === null
            ? null
            : number(row.free_delivery_threshold_minor),
        leadTimeMinutes: number(row.lead_time_minutes),
        capacityPerSlot: row.capacity_per_slot === null ? null : number(row.capacity_per_slot),
        areas: Array.isArray(row.areas) ? (row.areas as WorkspaceDeliveryZone["areas"]) : [],
        slots: Array.isArray(row.slots) ? (row.slots as WorkspaceDeliveryZone["slots"]) : [],
      };
    })
    .filter((zone) => zone.storefrontId === storefrontId);
  const policies: WorkspacePolicy[] = (policiesResult.ok ? policiesResult.data : [])
    .map((value) => {
      const row = asRecord(value);
      return {
        id: String(row.id),
        businessId: typeof row.business_id === "string" ? row.business_id : null,
        policyType: String(row.policy_type),
        version: String(row.version),
        status: String(row.status),
        effectiveAt: iso(row.effective_at),
        documentUrl: String(row.document_url ?? ""),
      };
    })
    .filter((policy) => !policy.businessId || policy.businessId === storefront.businessId);
  const servicePeriods = periodsResult.ok ? periodsResult.data : [];
  const catalogue = catalogueResult.ok ? catalogueResult.data : [];
  const media = mediaResult.ok ? mediaResult.data : [];
  const geography = normalizeGeography(geographyResult.ok ? geographyResult.data : null);
  return {
    ok: true,
    workspace: {
      storefront,
      products,
      categories,
      priceLists,
      zones,
      policies,
      servicePeriods,
      catalogue,
      media,
      geography,
      nodes: nodes.nodes,
      permissions: permissions.ok ? permissions.data : [],
      checklist: checklistFor({ storefront, products, zones, policies, catalogue }),
      preview: buildPreview(
        storefront,
        products,
        categories,
        zones,
        policies,
        servicePeriods,
        catalogue,
        geography,
      ),
      unavailable:
        !productsResult.ok ||
        !categoriesResult.ok ||
        !zonesResult.ok ||
        !policiesResult.ok ||
        !catalogueResult.ok ||
        !geographyResult.ok,
    },
  };
}
