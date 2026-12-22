"use client";

interface CreatedVariant {
  id: string;
}

export interface CreatedProduct {
  id: string;
  slug: string;
  name: string;
  variants: CreatedVariant[];
}

export interface PriceListChoice {
  id: string;
  code: string;
  name: string;
  isDefault: boolean;
  status: string;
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

export function slugifyProduct(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export async function ensurePriceList(
  businessId: string,
  priceLists: readonly PriceListChoice[],
): Promise<string> {
  const existing =
    priceLists.find((list) => list.status === "active" && list.isDefault) ??
    priceLists.find((list) => list.status === "active") ??
    priceLists[0];
  if (existing) return existing.id;
  const created = await apiJson<{ id: string }>("/api/bomi/commerce/price-lists", {
    businessId,
    code: "default",
    name: "Default price list",
    currencyCode: "NGN",
    isDefault: true,
  });
  return created.id;
}

export const MAX_PRODUCT_IMAGES = 5;
export const MAX_PRODUCT_CHOICES = 30;

function contentTypeForImageUrl(url: string): string {
  if (/\.png(\?|$)/i.test(url)) return "image/png";
  if (/\.webp(\?|$)/i.test(url)) return "image/webp";
  if (/\.gif(\?|$)/i.test(url)) return "image/gif";
  if (/\.avif(\?|$)/i.test(url)) return "image/avif";
  return "image/jpeg";
}

export async function attachProductImages(input: {
  businessId: string;
  productId: string;
  productName: string;
  images: ReadonlyArray<{ url?: string; file?: File | null; altText?: string }>;
}): Promise<void> {
  const candidates = input.images
    .filter((entry) => (entry.url?.trim() && /^https:\/\//i.test(entry.url.trim())) || entry.file)
    .slice(0, MAX_PRODUCT_IMAGES);
  for (const [position, entry] of candidates.entries()) {
    let mediaId: string | undefined;
    if (entry.file) {
      const form = new FormData();
      form.set("businessId", input.businessId);
      form.set("file", entry.file);
      form.set("altText", entry.altText?.trim() || input.productName);
      const uploadResponse = await fetch("/api/bomi-media-upload", {
        method: "POST",
        headers: { "x-bomi-request": "1" },
        body: form,
      });
      const payload = (await uploadResponse.json()) as { id?: string; message?: string };
      if (!uploadResponse.ok || !payload.id) {
        throw new Error(payload.message ?? "Image upload is not configured. Use an HTTPS image URL instead.");
      }
      mediaId = payload.id;
    } else if (entry.url?.trim()) {
      const media = await apiJson<{ id: string }>("/api/bomi/commerce/media", {
        businessId: input.businessId,
        bucket: "external",
        objectKey: `external/${input.productId}/${Date.now()}-${position}`,
        publicPath: entry.url.trim(),
        contentType: contentTypeForImageUrl(entry.url.trim()),
        altText: entry.altText?.trim() || input.productName,
        rightsNote: "Added by the business representative.",
        visibility: "public",
      });
      mediaId = media.id;
    }
    if (mediaId) {
      await apiJson(`/api/bomi/commerce/products/${encodeURIComponent(input.productId)}/media`, {
        mediaId,
        position,
      });
    }
  }
}

export async function finalizeProduct(input: {
  product: CreatedProduct;
  businessId: string;
  storefrontId: string;
  priceListId: string;
  priceMinor: number;
  additionalVariants?: Array<{ variantId: string; priceMinor: number }>;
  availabilityStatus?: string;
  leadTimeMinutes?: number | null;
  imageUrl?: string | null;
  altText?: string;
  publishToStorefront?: boolean;
}): Promise<void> {
  const variantId = input.product.variants[0]?.id;
  if (!variantId) throw new Error("The product has no variant to price.");
  await apiJson(`/api/bomi/commerce/price-lists/${input.priceListId}/prices`, {
    variantId,
    amountMinor: input.priceMinor,
    taxBehavior: "unspecified",
  });
  for (const extra of input.additionalVariants ?? []) {
    await apiJson(`/api/bomi/commerce/price-lists/${input.priceListId}/prices`, {
      variantId: extra.variantId,
      amountMinor: extra.priceMinor,
      taxBehavior: "unspecified",
    });
  }
  const availabilityStatus = input.availabilityStatus ?? "in_stock";
  await apiJson("/api/bomi/commerce/availability", {
    variantId,
    availabilityStatus,
    leadTimeMinutes: input.leadTimeMinutes ?? null,
  });
  for (const extra of input.additionalVariants ?? []) {
    if (!extra.variantId) continue;
    await apiJson("/api/bomi/commerce/availability", {
      variantId: extra.variantId,
      availabilityStatus,
    });
  }
  if (input.imageUrl?.trim()) {
    const media = await apiJson<{ id: string }>("/api/bomi/commerce/media", {
      businessId: input.businessId,
      bucket: "external",
      objectKey: `external/${input.product.id}/${Date.now()}`,
      publicPath: input.imageUrl.trim(),
      contentType: "image/jpeg",
      altText: input.altText ?? input.product.name,
      visibility: "public",
    });
    await apiJson(`/api/bomi/commerce/products/${input.product.id}/media`, {
      mediaId: media.id,
      position: 0,
    });
  }
  if (input.publishToStorefront) {
    await apiJson(`/api/bomi/commerce/products/${input.product.id}/publish`, {
      storefrontId: input.storefrontId,
      priceListId: input.priceListId,
    });
  }
}

export interface ParsedProductRow {
  name: string;
  slug: string;
  description: string;
  categorySlug: string;
  priceMinor: number;
  imageUrl: string;
}

export function parseCsvProducts(text: string): ParsedProductRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) throw new Error("Include a header row and at least one product row.");
  const header = lines[0].split(",").map((cell) => cell.trim().toLowerCase());
  const nameIndex = header.indexOf("name");
  const priceIndex = header.indexOf("price");
  if (nameIndex < 0) throw new Error("CSV needs a name column.");
  const categoryIndex = header.indexOf("category");
  const descriptionIndex = header.indexOf("description");
  const imageIndex = header.indexOf("image");
  const slugIndex = header.indexOf("slug");
  return lines.slice(1).map((line, index) => {
    const cells = line.split(",").map((cell) => cell.trim().replace(/^"|"$/g, ""));
    const name = cells[nameIndex] ?? "";
    if (!name) throw new Error(`Row ${index + 2} is missing a product name.`);
    const priceValue = Number.parseFloat(cells[priceIndex >= 0 ? priceIndex : -1] ?? "0");
    if (!Number.isFinite(priceValue) || priceValue < 0) {
      throw new Error(`Row ${index + 2} has an invalid price.`);
    }
    return {
      name,
      slug: slugifyProduct(cells[slugIndex] ?? name),
      description: descriptionIndex >= 0 ? (cells[descriptionIndex] ?? "") : "",
      categorySlug: categoryIndex >= 0 ? (cells[categoryIndex] ?? "").toLowerCase() : "",
      priceMinor: Math.round(priceValue * 100),
      imageUrl: imageIndex >= 0 ? (cells[imageIndex] ?? "") : "",
    };
  });
}

export async function importProductRows(input: {
  rows: readonly ParsedProductRow[];
  businessId: string;
  storefrontId: string;
  priceListId: string;
  categories: ReadonlyArray<{ id: string; slug: string }>;
}): Promise<{ created: number; failed: Array<{ index: number; message: string }> }> {
  const categoryIdBySlug = new Map(
    input.categories.map((category) => [category.slug, category.id]),
  );
  const products = input.rows.map((row, index) => ({
    businessId: input.businessId,
    ...(categoryIdBySlug.get(row.categorySlug)
      ? { categoryId: categoryIdBySlug.get(row.categorySlug) }
      : {}),
    slug: row.slug || `${slugifyProduct(row.name)}-${index + 1}`,
    name: row.name,
    description: row.description || null,
    productType: "menu_item",
    status: "active",
    attributes: {},
    variants: [
      {
        sku: `${(row.slug || slugifyProduct(row.name)).toUpperCase().slice(0, 24)}-${index + 1}`,
        name: "Standard",
        optionValues: {},
        position: 0,
        status: "active",
      },
    ],
  }));
  const result = await apiJson<{
    created: CreatedProduct[];
    failed: Array<{ index: number; message: string }>;
  }>("/api/bomi/commerce/products/import", { products });
  const failures = [...result.failed];
  for (const product of result.created) {
    const originalIndex = input.rows.findIndex(
      (row) => slugifyProduct(row.name) === product.slug || row.slug === product.slug,
    );
    const row = originalIndex >= 0 ? input.rows[originalIndex] : input.rows[0];
    if (!row) continue;
    try {
      await finalizeProduct({
        product,
        businessId: input.businessId,
        storefrontId: input.storefrontId,
        priceListId: input.priceListId,
        priceMinor: row.priceMinor,
        imageUrl: row.imageUrl || undefined,
        altText: row.name,
        publishToStorefront: false,
      });
    } catch (error) {
      failures.push({
        index: originalIndex >= 0 ? originalIndex : 0,
        message: `Created "${product.name}" but pricing/publication failed: ${
          error instanceof Error ? error.message : "unknown error"
        }`,
      });
    }
  }
  return { created: result.created.length, failed: failures };
}
