"use client";

import { ensurePriceList, type PriceListChoice } from "./storefront-catalogue-client";
import type { DiscoveredWebsiteCommerce, DiscoveredWebsiteProduct } from "./storefront-website-commerce";

interface CreatedProduct {
  id: string;
  slug: string;
  variants: Array<{ id: string; sku?: string; name: string }>;
  media?: Array<{ mediaId: string }>;
}

interface ExistingImportedProduct {
  id: string;
  slug: string;
  attributes?: Record<string, unknown>;
  variants: Array<{
    id: string;
    name: string;
    prices: ReadonlyArray<unknown>;
    availability: ReadonlyArray<unknown>;
  }>;
  media: ReadonlyArray<{ publicPath?: string }>;
}

function websiteAttributes(product: DiscoveredWebsiteProduct): Record<string, unknown> {
  return {
    websiteSlug: product.slug,
    websiteProductId: product.websiteProductId,
    importedFromExistingWebsite: true,
    websiteAvailability: product.availability,
    websiteAvailabilityNote: product.availabilityNote,
    websiteShortDescription: product.shortDescription,
    websiteKind: product.kind,
    websiteTags: product.tags,
    websiteMealPeriods: product.mealPeriods,
    featured: product.featured,
    bestseller: product.bestseller,
    enquiryOnly: product.enquiryOnly,
    servingNote: product.servingNote,
    galleryNote: product.galleryNote,
    defaultVariantId: product.defaultVariantId || undefined,
    mediaDecision: "retain_existing_website_images",
    websiteImageUrl: product.imageUrl,
    websiteImages: product.images.map((image) => image.url),
  };
}

async function apiJson<T>(url: string, body: unknown, method = "POST"): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: { "content-type": "application/json", "x-bomi-request": "1" },
    body: JSON.stringify(body),
  });
  const payload = (await response.json()) as T & { message?: string };
  if (!response.ok) throw new Error(payload.message ?? "The request could not be completed.");
  return payload;
}

async function sha256Ref(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `sha256:${hex}`;
}

function contentTypeFor(url: string): "image/jpeg" | "image/png" | "image/webp" | "image/gif" | "image/avif" {
  if (/\.png(\?|$)/i.test(url)) return "image/png";
  if (/\.webp(\?|$)/i.test(url)) return "image/webp";
  if (/\.gif(\?|$)/i.test(url)) return "image/gif";
  if (/\.avif(\?|$)/i.test(url)) return "image/avif";
  return "image/jpeg";
}

export async function importExistingWebsiteCommerce(input: {
  storefrontId: string;
  businessId: string;
  publicConfig: Record<string, unknown>;
  commerce: DiscoveredWebsiteCommerce;
  existingProducts: readonly ExistingImportedProduct[];
  existingCategories: ReadonlyArray<{ id: string; slug: string }>;
  existingPolicyTypes: readonly string[];
  existingZoneNames: readonly string[];
  priceLists: readonly PriceListChoice[];
  collectionAddress: string;
}): Promise<{ products: number; skipped: number; policies: number; zones: number }> {
  const priceListId = await ensurePriceList(input.businessId, input.priceLists);
  const categoryIdBySlug = new Map(input.existingCategories.map((category) => [category.slug, category.id]));
  for (const category of input.commerce.categories) {
    if (categoryIdBySlug.has(category.slug)) continue;
    const created = await apiJson<{ id: string }>("/api/bomi/commerce/categories", {
      businessId: input.businessId,
      slug: category.slug,
      name: category.name,
      description: category.description || null,
      position: category.position,
      status: "active",
    });
    categoryIdBySlug.set(category.slug, created.id);
  }

  const existingBySlug = new Map(input.existingProducts.map((product) => [product.slug, product]));
  const pending = input.commerce.products.filter((product) => !existingBySlug.has(product.slug));
  const importedProducts: CreatedProduct[] = input.existingProducts.map((product) => ({
    id: product.id,
    slug: product.slug,
    variants: product.variants.map((variant) => ({ id: variant.id, name: variant.name })),
    media: product.media.map(() => ({ mediaId: "existing" })),
  }));
  let createdCount = 0;
  if (pending.length > 0) {
    const imported = await apiJson<{
      created: CreatedProduct[];
      failed: Array<{ index: number; message: string }>;
    }>("/api/bomi/commerce/products/import", {
      products: pending.map((product) => ({
        businessId: input.businessId,
        ...(categoryIdBySlug.get(product.categoryId)
          ? { categoryId: categoryIdBySlug.get(product.categoryId) }
          : {}),
        slug: product.slug,
        name: product.name,
        description: product.description || product.shortDescription || null,
        productType: "menu_item",
        status: "draft",
        attributes: websiteAttributes(product),
        variants: product.variants.map((variant, index) => ({
          sku: variant.sku,
          name: variant.name,
          optionValues: variant.optionValues,
          position: index,
          status: "draft",
        })),
      })),
    });
    if (imported.failed.length > 0 && imported.created.length === 0) {
      throw new Error(imported.failed[0]?.message ?? "Website products could not be imported.");
    }
    importedProducts.push(...imported.created);
    createdCount = imported.created.length;
  }

  for (const created of importedProducts) {
    const source = input.commerce.products.find((product) => product.slug === created.slug);
    if (!source) continue;
    const existing = existingBySlug.get(created.slug);
    if (existing) {
      const current = existing.attributes ?? {};
      const merged = { ...websiteAttributes(source), ...current, importedFromExistingWebsite: true };
      const missing = Object.keys(websiteAttributes(source)).some((key) => current[key] === undefined);
      if (missing) {
        await apiJson(
          `/api/bomi/commerce/products/${encodeURIComponent(created.id)}`,
          { attributes: merged },
          "PATCH",
        );
      }
    }
    for (const [index, variant] of created.variants.entries()) {
      const sourceVariant =
        source.variants.find((entry) => entry.name === variant.name) ??
        source.variants[index] ??
        source.variants[0];
      const existingVariant = existing?.variants.find((entry) => entry.id === variant.id);
      if (!existingVariant || existingVariant.prices.length === 0) {
        await apiJson(`/api/bomi/commerce/price-lists/${priceListId}/prices`, {
          variantId: variant.id,
          amountMinor: sourceVariant?.priceMinor ?? source.priceMinor,
          taxBehavior: "unspecified",
        });
      }
      if (!existingVariant || existingVariant.availability.length === 0) {
        await apiJson("/api/bomi/commerce/availability", {
          variantId: variant.id,
          availabilityStatus: source.availabilityStatus,
        });
      }
    }
    const existingPaths = new Set(
      (existing?.media ?? [])
        .map((entry) => entry.publicPath)
        .filter((path): path is string => Boolean(path)),
    );
    const images =
      source.images.length > 0
        ? source.images
        : source.imageUrl
          ? [{ src: source.imageSrc, alt: source.imageAlt, url: source.imageUrl }]
          : [];
    for (const [index, image] of images.entries()) {
      if (!image.url || existingPaths.has(image.url)) continue;
      try {
        const media = await apiJson<{ id: string }>("/api/bomi/commerce/media", {
          businessId: input.businessId,
          bucket: "external",
          objectKey: `external/existing-website/${created.id}/${index}`,
          publicPath: image.url,
          contentType: contentTypeFor(image.url),
          altText: (image.alt || source.name).slice(0, 500),
          rightsNote: "Retained from the existing website until a replacement is approved.",
          visibility: "public",
        });
        await apiJson(`/api/bomi/commerce/products/${created.id}/media`, {
          mediaId: media.id,
          position: index,
        });
        existingPaths.add(image.url);
      } catch {
        // Keep the draft product even if a retained website image cannot be linked yet.
      }
    }
  }

  let policies = 0;
  for (const policy of input.commerce.policies) {
    if (policy.type === "allergens") continue;
    if (input.existingPolicyTypes.includes(policy.type)) continue;
    const text = policy.text || policy.title;
    await apiJson("/api/bomi/commerce/policy-versions", {
      businessId: input.businessId,
      policyType: policy.type,
      version: "website-draft",
      effectiveAt: new Date().toISOString(),
      status: "draft",
      contentHash: await sha256Ref(text),
      documentUrl: policy.url,
    });
    policies += 1;
  }

  let zones = 0;
  const fulfilmentName = "Imported website fulfilment";
  if (input.commerce.fulfilment.length > 0 && !input.existingZoneNames.includes(fulfilmentName)) {
    const delivery = input.commerce.fulfilment.find((option) => option.method === "delivery");
    const collection = input.commerce.fulfilment.find((option) => option.method === "collection");
    await apiJson("/api/bomi/commerce/delivery-zones", {
      storefrontId: input.storefrontId,
      name: fulfilmentName,
      status: "draft",
      currencyCode: "NGN",
      deliveryEnabled: Boolean(delivery),
      collectionEnabled: Boolean(collection) || !delivery,
      deliveryFeeMinor: delivery?.chargeMinor ?? 0,
      minimumOrderMinor: 0,
      leadTimeMinutes: 0,
      metadata: {
        importedFromExistingWebsite: true,
        collection,
        delivery,
        hoursNote: input.commerce.hoursNote,
      },
    });
    if (collection && input.collectionAddress.trim().length >= 3) {
      await apiJson("/api/bomi/commerce/collection-points", {
        storefrontId: input.storefrontId,
        name: collection.name,
        addressLine: input.collectionAddress.trim(),
        instructions: collection.estimatedTime || collection.description || null,
      });
    }
    zones = 1;
  }

  await apiJson(
    `/api/bomi/commerce/storefronts/${encodeURIComponent(input.storefrontId)}`,
    {
      publicConfig: {
        ...input.publicConfig,
        openingHoursNote:
          typeof input.publicConfig.openingHoursNote === "string" &&
          input.publicConfig.openingHoursNote.trim()
            ? input.publicConfig.openingHoursNote
            : input.commerce.hoursNote,
        websiteCommerceImportedAt: new Date().toISOString(),
        retainExistingWebsiteImagery: true,
      },
    },
    "PATCH",
  );

  return {
    products: createdCount,
    skipped: input.existingProducts.length,
    policies,
    zones,
  };
}
