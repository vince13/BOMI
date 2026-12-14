import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import type {
  CommerceAvailabilityInput,
  CommerceCategoryCreateInput,
  CommerceCategoryUpdateInput,
  CommerceMediaCreateInput,
  CommercePriceListCreateInput,
  CommercePriceSetInput,
  CommerceProductCreateInput,
  CommerceProductMediaInput,
  CommerceProductUpdateInput,
  CommercePublishInput,
  CommerceWithdrawInput,
} from "@bomi/validation";
import type {
  CommerceCatalogueProduct,
  CommerceCatalogueVariant,
  CommercePublicCatalogue,
  CommercePublicMedia,
} from "@bomi/contracts";
import {
  commerceDatabaseError,
  currentActorId,
  currentTenantId,
  isoRequired,
  numberOrZero,
  objectOrEmpty,
  recordAudit,
  requireCommercePermission,
} from "./commerce-common";

export interface OperatorVariant {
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

export interface OperatorProduct {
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
  variants: OperatorVariant[];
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

interface ProductRow {
  [key: string]: unknown;
  id: string;
  business_id: string;
  category_id: string | null;
  category_slug: string | null;
  category_name: string | null;
  fb_product_id: string | null;
  slug: string;
  name: string;
  description: string | null;
  product_type: string;
  status: string;
  attributes: unknown;
  created_at: unknown;
  updated_at: unknown;
}

const PRODUCT_SELECT = `
  SELECT product.id, product.business_id, product.category_id,
         category.slug AS category_slug, category.name AS category_name,
         product.fb_product_id, product.slug, product.name, product.description,
         product.product_type, product.status, product.attributes,
         product.created_at, product.updated_at
    FROM commerce_products AS product
    LEFT JOIN commerce_categories AS category
      ON category.id = product.category_id
     AND category.tenant_id = product.tenant_id
`;

export interface PricedItemInput {
  productId: string;
  variantId: string;
  quantity: number;
}

export interface PricedItem {
  productId: string;
  variantId: string;
  sku: string;
  quantity: number;
  unitPriceMinor: number;
  productName: string;
  variantName: string;
  optionValues: Record<string, unknown>;
  taxBehavior: string;
}

export interface PricedCart {
  priceListId: string;
  currencyCode: string;
  lines: PricedItem[];
}

export async function priceRequestedItems(
  client: SessionQueryClient,
  requestStorefrontId: string,
  items: readonly PricedItemInput[],
): Promise<PricedCart> {
  const variantIds = [...new Set(items.map((item) => item.variantId))];
  const result = await client.query<{
    price_list_id: string;
    currency_code: string;
    product_id: string;
    product_name: string;
    variant_id: string;
    sku: string;
    variant_name: string;
    option_values: unknown;
    amount_minor: number | null;
    tax_behavior: string | null;
    availability_status: string | null;
  }>(
    `SELECT catalogue.price_list_id, price_list.currency_code,
            product.id AS product_id, product.name AS product_name,
            variant.id AS variant_id, variant.sku, variant.name AS variant_name,
            variant.option_values, price.amount_minor, price.tax_behavior,
            availability.availability_status
       FROM commerce_storefront_catalogue AS catalogue
       JOIN commerce_products AS product
         ON product.id = catalogue.product_id
        AND product.tenant_id = catalogue.tenant_id
       JOIN commerce_price_lists AS price_list
         ON price_list.id = catalogue.price_list_id
        AND price_list.tenant_id = catalogue.tenant_id
       JOIN commerce_product_variants AS variant
         ON variant.product_id = product.id
        AND variant.tenant_id = product.tenant_id
       LEFT JOIN commerce_prices AS price
         ON price.variant_id = variant.id
        AND price.price_list_id = catalogue.price_list_id
        AND price.tenant_id = catalogue.tenant_id
       LEFT JOIN commerce_availability AS availability
         ON availability.variant_id = variant.id
        AND availability.location_id IS NULL
        AND availability.tenant_id = variant.tenant_id
      WHERE catalogue.storefront_id = $1::uuid
        AND catalogue.tenant_id = bomi.current_tenant_id()
        AND catalogue.status = 'published'
        AND product.status = 'active'
        AND variant.status = 'active'
        AND variant.id = ANY($2::uuid[])`,
    [requestStorefrontId, variantIds],
  );

  const byVariant = new Map(result.rows.map((row) => [row.variant_id, row] as const));
  const currencyCodes = new Set(result.rows.map((row) => row.currency_code.trim()));
  if (currencyCodes.size > 1) {
    throw new ApiException(
      409,
      "item_unavailable",
      "Items from different price currencies cannot be combined.",
    );
  }
  const lines: PricedItem[] = [];
  for (const item of items) {
    const row = byVariant.get(item.variantId);
    if (
      !row ||
      row.product_id !== item.productId ||
      row.amount_minor === null ||
      row.availability_status === "out_of_stock"
    ) {
      throw new ApiException(
        409,
        "item_unavailable",
        "An item is not available for this storefront.",
      );
    }
    lines.push({
      productId: row.product_id,
      variantId: row.variant_id,
      sku: row.sku,
      quantity: item.quantity,
      unitPriceMinor: numberOrZero(row.amount_minor),
      productName: row.product_name,
      variantName: row.variant_name,
      optionValues: objectOrEmpty(row.option_values),
      taxBehavior: row.tax_behavior ?? "unspecified",
    });
  }
  const first = result.rows[0];
  return {
    priceListId: first.price_list_id,
    currencyCode: first.currency_code.trim(),
    lines,
  };
}

export async function listCategories(client: SessionQueryClient) {
  const result = await client.query(
    `SELECT id, business_id, parent_id, slug, name, description, position, status, created_at, updated_at
       FROM commerce_categories
      ORDER BY business_id, position, name`,
  );
  return result.rows;
}

export async function createCategory(
  client: SessionQueryClient,
  input: CommerceCategoryCreateInput,
) {
  await requireCommercePermission(client, "commerce.catalogue.write", input.businessId);
  const actor = await currentActorId(client);
  if (input.parentId) {
    const parent = await client.query<{ business_id: string }>(
      "SELECT business_id FROM commerce_categories WHERE id = $1::uuid",
      [input.parentId],
    );
    if (!parent.rows[0] || parent.rows[0].business_id !== input.businessId) {
      throw new ApiException(400, "validation_failed", "Parent category is not in this business.");
    }
  }
  try {
    const result = await client.query<{ id: string }>(
      `INSERT INTO commerce_categories
         (tenant_id, business_id, parent_id, slug, name, description, position, status, created_by)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8::uuid)
       RETURNING id, business_id, parent_id, slug, name, description, position, status, created_at, updated_at`,
      [
        input.businessId,
        input.parentId ?? null,
        input.slug,
        input.name,
        input.description ?? null,
        input.position,
        input.status,
        actor,
      ],
    );
    await recordAudit(client, {
      action: "commerce.category_created",
      objectType: "commerce_category",
      objectId: result.rows[0].id,
      payload: { businessId: input.businessId, slug: input.slug },
    });
    return result.rows[0];
  } catch (error) {
    commerceDatabaseError(error, "Category request is not valid.");
  }
}

export async function updateCategory(
  client: SessionQueryClient,
  categoryId: string,
  input: CommerceCategoryUpdateInput,
) {
  const existing = await client.query<{ business_id: string }>(
    "SELECT business_id FROM commerce_categories WHERE id = $1::uuid",
    [categoryId],
  );
  const category = existing.rows[0];
  if (!category) {
    throw new ApiException(404, "category_not_found", "Category was not found.");
  }
  await requireCommercePermission(client, "commerce.catalogue.write", category.business_id);
  if (input.parentId) {
    const parent = await client.query<{ business_id: string }>(
      "SELECT business_id FROM commerce_categories WHERE id = $1::uuid",
      [input.parentId],
    );
    if (!parent.rows[0] || parent.rows[0].business_id !== category.business_id) {
      throw new ApiException(400, "validation_failed", "Parent category is not in this business.");
    }
  }
  const fields: string[] = [];
  const params: unknown[] = [];
  const push = (column: string, value: unknown, cast = "") => {
    params.push(value);
    fields.push(`${column} = $${params.length}${cast}`);
  };
  if (input.parentId !== undefined) push("parent_id", input.parentId);
  if (input.slug !== undefined) push("slug", input.slug);
  if (input.name !== undefined) push("name", input.name);
  if (input.description !== undefined) push("description", input.description);
  if (input.position !== undefined) push("position", input.position);
  if (input.status !== undefined) push("status", input.status);
  if (fields.length === 0) {
    return category;
  }
  params.push(categoryId);
  try {
    const result = await client.query(
      `UPDATE commerce_categories
          SET ${fields.join(", ")}, updated_at = now()
        WHERE id = $${params.length}::uuid
        RETURNING id, business_id, parent_id, slug, name, description, position, status, created_at, updated_at`,
      params,
    );
    return result.rows[0];
  } catch (error) {
    commerceDatabaseError(error, "Category request is not valid.");
  }
}

export async function listProducts(client: SessionQueryClient): Promise<OperatorProduct[]> {
  const result = await client.query<ProductRow>(
    `${PRODUCT_SELECT} ORDER BY product.name, product.id`,
  );
  return Promise.all(result.rows.map((row) => hydrateOperatorProduct(client, row)));
}

export async function getProduct(
  client: SessionQueryClient,
  productId: string,
): Promise<OperatorProduct> {
  const row = await loadProductRow(client, productId);
  if (!row) {
    throw new ApiException(404, "product_not_found", "Product was not found.");
  }
  return hydrateOperatorProduct(client, row);
}

export async function createProduct(
  client: SessionQueryClient,
  input: CommerceProductCreateInput,
): Promise<OperatorProduct> {
  await requireCommercePermission(client, "commerce.catalogue.write", input.businessId);
  const actor = await currentActorId(client);
  if (input.categoryId) {
    const category = await client.query<{ business_id: string }>(
      "SELECT business_id FROM commerce_categories WHERE id = $1::uuid",
      [input.categoryId],
    );
    if (!category.rows[0] || category.rows[0].business_id !== input.businessId) {
      throw new ApiException(400, "validation_failed", "Category is not in this business.");
    }
  }
  try {
    const created = await client.query<{ id: string }>(
      `INSERT INTO commerce_products
         (tenant_id, business_id, category_id, fb_product_id, slug, name, description,
          product_type, status, attributes, created_by)
       VALUES
         (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9::jsonb, $10::uuid)
       RETURNING id`,
      [
        input.businessId,
        input.categoryId ?? null,
        input.fbProductId ?? null,
        input.slug,
        input.name,
        input.description ?? null,
        input.productType,
        input.status,
        JSON.stringify(input.attributes),
        actor,
      ],
    );
    const productId = created.rows[0].id;
    for (const variant of input.variants) {
      await client.query(
        `INSERT INTO commerce_product_variants
           (tenant_id, product_id, sku, name, option_values, position, status)
         VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3, $4::jsonb, $5, $6)`,
        [
          productId,
          variant.sku,
          variant.name,
          JSON.stringify(variant.optionValues),
          variant.position,
          variant.status,
        ],
      );
    }
    await recordAudit(client, {
      action: "commerce.product_created",
      objectType: "commerce_product",
      objectId: productId,
      payload: { businessId: input.businessId, slug: input.slug, variants: input.variants.length },
    });
    return getProduct(client, productId);
  } catch (error) {
    commerceDatabaseError(error, "Product request is not valid.");
  }
}

export async function updateProduct(
  client: SessionQueryClient,
  productId: string,
  input: CommerceProductUpdateInput,
): Promise<OperatorProduct> {
  const existing = await loadProductRow(client, productId);
  if (!existing) {
    throw new ApiException(404, "product_not_found", "Product was not found.");
  }
  await requireCommercePermission(client, "commerce.catalogue.write", existing.business_id);
  if (input.categoryId) {
    const category = await client.query<{ business_id: string }>(
      "SELECT business_id FROM commerce_categories WHERE id = $1::uuid",
      [input.categoryId],
    );
    if (!category.rows[0] || category.rows[0].business_id !== existing.business_id) {
      throw new ApiException(400, "validation_failed", "Category is not in this business.");
    }
  }
  const fields: string[] = [];
  const params: unknown[] = [];
  const push = (column: string, value: unknown, cast = "") => {
    params.push(value);
    fields.push(`${column} = $${params.length}${cast}`);
  };
  if (input.categoryId !== undefined) push("category_id", input.categoryId);
  if (input.fbProductId !== undefined) push("fb_product_id", input.fbProductId);
  if (input.slug !== undefined) push("slug", input.slug);
  if (input.name !== undefined) push("name", input.name);
  if (input.description !== undefined) push("description", input.description);
  if (input.productType !== undefined) push("product_type", input.productType);
  if (input.status !== undefined) push("status", input.status);
  if (input.attributes !== undefined)
    push("attributes", JSON.stringify(input.attributes), "::jsonb");
  try {
    if (fields.length > 0) {
      params.push(productId);
      await client.query(
        `UPDATE commerce_products
            SET ${fields.join(", ")}, updated_at = now()
          WHERE id = $${params.length}::uuid`,
        params,
      );
    }
    for (const variant of input.variants ?? []) {
      if (variant.id) {
        await client.query(
          `UPDATE commerce_product_variants
              SET sku = $2, name = $3, option_values = $4::jsonb, position = $5, status = $6, updated_at = now()
            WHERE id = $1::uuid AND product_id = $7::uuid`,
          [
            variant.id,
            variant.sku,
            variant.name,
            JSON.stringify(variant.optionValues),
            variant.position,
            variant.status,
            productId,
          ],
        );
      } else {
        await client.query(
          `INSERT INTO commerce_product_variants
             (tenant_id, product_id, sku, name, option_values, position, status)
           VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3, $4::jsonb, $5, $6)`,
          [
            productId,
            variant.sku,
            variant.name,
            JSON.stringify(variant.optionValues),
            variant.position,
            variant.status,
          ],
        );
      }
    }
    await recordAudit(client, {
      action: "commerce.product_updated",
      objectType: "commerce_product",
      objectId: productId,
      payload: { fields: Object.keys(input) },
    });
    return getProduct(client, productId);
  } catch (error) {
    commerceDatabaseError(error, "Product request is not valid.");
  }
}

export async function listPriceLists(client: SessionQueryClient) {
  const result = await client.query(
    `SELECT id, business_id, code, name, currency_code, status, is_default, created_at, updated_at
       FROM commerce_price_lists
      ORDER BY business_id, name`,
  );
  return result.rows;
}

export async function createPriceList(
  client: SessionQueryClient,
  input: CommercePriceListCreateInput,
) {
  await requireCommercePermission(client, "commerce.price.write", input.businessId);
  const actor = await currentActorId(client);
  try {
    if (input.isDefault) {
      await client.query(
        `UPDATE commerce_price_lists
            SET is_default = false, updated_at = now()
          WHERE business_id = $1::uuid AND is_default`,
        [input.businessId],
      );
    }
    const result = await client.query<{ id: string }>(
      `INSERT INTO commerce_price_lists
         (tenant_id, business_id, code, name, currency_code, is_default, created_by)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3, $4, $5, $6::uuid)
       RETURNING id, business_id, code, name, currency_code, status, is_default, created_at, updated_at`,
      [input.businessId, input.code, input.name, input.currencyCode, input.isDefault, actor],
    );
    await recordAudit(client, {
      action: "commerce.price_list_created",
      objectType: "commerce_price_list",
      objectId: result.rows[0].id,
      payload: { businessId: input.businessId, code: input.code },
    });
    return result.rows[0];
  } catch (error) {
    commerceDatabaseError(error, "Price list request is not valid.");
  }
}

export async function setPrice(
  client: SessionQueryClient,
  priceListId: string,
  input: CommercePriceSetInput,
) {
  const priceList = await client.query<{ business_id: string }>(
    "SELECT business_id FROM commerce_price_lists WHERE id = $1::uuid",
    [priceListId],
  );
  if (!priceList.rows[0]) {
    throw new ApiException(404, "price_list_not_found", "Price list was not found.");
  }
  await requireCommercePermission(client, "commerce.price.write", priceList.rows[0].business_id);
  const variant = await client.query<{ product_id: string }>(
    "SELECT product_id FROM commerce_product_variants WHERE id = $1::uuid",
    [input.variantId],
  );
  if (!variant.rows[0]) {
    throw new ApiException(404, "variant_not_found", "Variant was not found.");
  }
  const variantProduct = await client.query<{ business_id: string }>(
    "SELECT business_id FROM commerce_products WHERE id = $1::uuid",
    [variant.rows[0].product_id],
  );
  if (
    !variantProduct.rows[0] ||
    variantProduct.rows[0].business_id !== priceList.rows[0].business_id
  ) {
    throw new ApiException(400, "validation_failed", "Variant is not in this business.");
  }
  try {
    const result = await client.query<{ id: string }>(
      `INSERT INTO commerce_prices
         (tenant_id, price_list_id, variant_id, amount_minor, compare_at_minor, tax_behavior)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4, $5)
       ON CONFLICT (price_list_id, variant_id)
       DO UPDATE SET amount_minor = EXCLUDED.amount_minor,
                     compare_at_minor = EXCLUDED.compare_at_minor,
                     tax_behavior = EXCLUDED.tax_behavior,
                     updated_at = now()
       RETURNING id, price_list_id, variant_id, amount_minor, compare_at_minor, tax_behavior, updated_at`,
      [
        priceListId,
        input.variantId,
        input.amountMinor,
        input.compareAtMinor ?? null,
        input.taxBehavior,
      ],
    );
    await recordAudit(client, {
      action: "commerce.price_set",
      objectType: "commerce_price",
      objectId: result.rows[0].id,
      payload: { priceListId, variantId: input.variantId, amountMinor: input.amountMinor },
    });
    return result.rows[0];
  } catch (error) {
    commerceDatabaseError(error, "Price request is not valid.");
  }
}

export async function setAvailability(
  client: SessionQueryClient,
  input: CommerceAvailabilityInput,
) {
  const variant = await client.query<{ product_id: string }>(
    "SELECT product_id FROM commerce_product_variants WHERE id = $1::uuid",
    [input.variantId],
  );
  if (!variant.rows[0]) {
    throw new ApiException(404, "variant_not_found", "Variant was not found.");
  }
  const product = await client.query<{ business_id: string }>(
    "SELECT business_id FROM commerce_products WHERE id = $1::uuid",
    [variant.rows[0].product_id],
  );
  if (!product.rows[0]) {
    throw new ApiException(404, "product_not_found", "Product was not found.");
  }
  await requireCommercePermission(
    client,
    "commerce.availability.write",
    product.rows[0].business_id,
  );
  if (input.locationId) {
    const location = await client.query<{ business_id: string }>(
      `SELECT branch.business_id
         FROM locations AS location
         JOIN branches AS branch ON branch.id = location.branch_id
        WHERE location.id = $1::uuid AND location.tenant_id = bomi.current_tenant_id()`,
      [input.locationId],
    );
    if (!location.rows[0] || location.rows[0].business_id !== product.rows[0].business_id) {
      throw new ApiException(400, "validation_failed", "Location is not in this business.");
    }
  }
  try {
    const result = await client.query<{ id: string }>(
      `INSERT INTO commerce_availability
         (tenant_id, variant_id, location_id, availability_status, quantity, lead_time_minutes)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4, $5)
       ON CONFLICT (variant_id, (COALESCE(location_id, '00000000-0000-0000-0000-000000000000'::uuid)))
       DO UPDATE SET availability_status = EXCLUDED.availability_status,
                     quantity = EXCLUDED.quantity,
                     lead_time_minutes = EXCLUDED.lead_time_minutes,
                     updated_at = now()
       RETURNING id, variant_id, location_id, availability_status, quantity, lead_time_minutes, updated_at`,
      [
        input.variantId,
        input.locationId ?? null,
        input.availabilityStatus,
        input.quantity ?? null,
        input.leadTimeMinutes ?? null,
      ],
    );
    await recordAudit(client, {
      action: "commerce.availability_set",
      objectType: "commerce_availability",
      objectId: result.rows[0].id,
      payload: { variantId: input.variantId, status: input.availabilityStatus },
    });
    return result.rows[0];
  } catch (error) {
    commerceDatabaseError(error, "Availability request is not valid.");
  }
}

export async function createMedia(client: SessionQueryClient, input: CommerceMediaCreateInput) {
  await requireCommercePermission(client, "commerce.media.write", input.businessId);
  const evidenceBucket = process.env.R2_BUCKET?.trim();
  if (evidenceBucket && evidenceBucket === input.bucket) {
    throw new ApiException(
      400,
      "media_bucket_not_allowed",
      "Private evidence storage cannot be used for customer product media.",
    );
  }
  if (input.objectKey.startsWith("evidence/")) {
    throw new ApiException(
      400,
      "media_bucket_not_allowed",
      "Private evidence prefixes cannot be used for customer product media.",
    );
  }
  if (input.bucket === "external") {
    if (!/^https:\/\//i.test(input.publicPath) || input.visibility !== "public") {
      throw new ApiException(
        400,
        "validation_failed",
        "External media requires an HTTPS public URL and public visibility.",
      );
    }
  } else {
    const publicBucket = process.env.COMMERCE_PUBLIC_MEDIA_BUCKET?.trim();
    const tenantId = await currentTenantId(client);
    if (!publicBucket || input.bucket !== publicBucket) {
      throw new ApiException(
        400,
        "media_bucket_not_allowed",
        "Media must use the approved public product-media bucket.",
      );
    }
    const safePublicPath =
      /^commerce\/[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(input.publicPath) &&
      !input.publicPath.includes("..") &&
      !input.publicPath.includes("//");
    if (
      !safePublicPath ||
      !input.objectKey.startsWith(`${tenantId}/commerce/`) ||
      input.objectKey !== `${tenantId}/${input.publicPath}`
    ) {
      throw new ApiException(
        400,
        "media_bucket_not_allowed",
        "Media must stay inside the tenant commerce media prefix.",
      );
    }
  }
  const actor = await currentActorId(client);
  try {
    const result = await client.query<{ id: string }>(
      `INSERT INTO commerce_media
         (tenant_id, business_id, bucket, object_key, public_path, content_type, byte_size,
          alt_text, rights_note, visibility, status, created_by)
       VALUES
         (bomi.current_tenant_id(), $1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::uuid)
       RETURNING id, business_id, bucket, object_key, public_path, content_type, byte_size,
                 alt_text, rights_note, visibility, status, created_at`,
      [
        input.businessId,
        input.bucket,
        input.objectKey,
        input.publicPath,
        input.contentType,
        input.byteSize ?? null,
        input.altText ?? null,
        input.rightsNote ?? null,
        input.visibility,
        input.status,
        actor,
      ],
    );
    await recordAudit(client, {
      action: "commerce.media_created",
      objectType: "commerce_media",
      objectId: result.rows[0].id,
      payload: { businessId: input.businessId, visibility: input.visibility },
    });
    return result.rows[0];
  } catch (error) {
    commerceDatabaseError(error, "Media request is not valid.");
  }
}

export async function approveMedia(client: SessionQueryClient, mediaId: string) {
  const media = await client.query<{ business_id: string }>(
    "SELECT business_id FROM commerce_media WHERE id = $1::uuid",
    [mediaId],
  );
  if (!media.rows[0]) {
    throw new ApiException(404, "media_not_found", "Media was not found.");
  }
  await requireCommercePermission(client, "commerce.media.write", media.rows[0].business_id);
  const result = await client.query<{ id: string }>(
    `UPDATE commerce_media SET status = 'approved', updated_at = now()
      WHERE id = $1::uuid
      RETURNING id, business_id, bucket, object_key, public_path, content_type, alt_text,
                rights_note, visibility, status, created_at, updated_at`,
    [mediaId],
  );
  await recordAudit(client, {
    action: "commerce.media_approved",
    objectType: "commerce_media",
    objectId: mediaId,
  });
  return result.rows[0];
}

export async function linkProductMedia(
  client: SessionQueryClient,
  productId: string,
  input: CommerceProductMediaInput,
) {
  const product = await loadProductRow(client, productId);
  if (!product) {
    throw new ApiException(404, "product_not_found", "Product was not found.");
  }
  await requireCommercePermission(client, "commerce.media.write", product.business_id);
  const media = await client.query<{ business_id: string }>(
    "SELECT business_id FROM commerce_media WHERE id = $1::uuid",
    [input.mediaId],
  );
  if (!media.rows[0] || media.rows[0].business_id !== product.business_id) {
    throw new ApiException(400, "validation_failed", "Media is not in this business.");
  }
  try {
    const result = await client.query<{ id: string }>(
      `INSERT INTO commerce_product_media (tenant_id, product_id, variant_id, media_id, position)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid, $4)
       ON CONFLICT (product_id, media_id, (COALESCE(variant_id, '00000000-0000-0000-0000-000000000000'::uuid)))
       DO UPDATE SET position = EXCLUDED.position
       RETURNING id, product_id, variant_id, media_id, position`,
      [productId, input.variantId ?? null, input.mediaId, input.position],
    );
    return result.rows[0];
  } catch (error) {
    commerceDatabaseError(error, "Media link request is not valid.");
  }
}

export async function publishProduct(
  client: SessionQueryClient,
  productId: string,
  input: CommercePublishInput,
) {
  const product = await loadProductRow(client, productId);
  if (!product) {
    throw new ApiException(404, "product_not_found", "Product was not found.");
  }
  const storefront = await client.query<{ business_id: string }>(
    "SELECT business_id FROM commerce_storefronts WHERE id = $1::uuid",
    [input.storefrontId],
  );
  if (!storefront.rows[0]) {
    throw new ApiException(404, "storefront_not_found", "Storefront was not found.");
  }
  if (storefront.rows[0].business_id !== product.business_id) {
    throw new ApiException(
      400,
      "validation_failed",
      "The product and storefront belong to different businesses.",
    );
  }
  if (product.status !== "active") {
    throw new ApiException(
      409,
      "product_not_publishable",
      "Only active products can be published.",
    );
  }
  await requireCommercePermission(client, "commerce.catalogue.publish", product.business_id);
  const priceList = await client.query<{ business_id: string }>(
    "SELECT business_id FROM commerce_price_lists WHERE id = $1::uuid",
    [input.priceListId],
  );
  if (!priceList.rows[0] || priceList.rows[0].business_id !== product.business_id) {
    throw new ApiException(400, "validation_failed", "Price list is not in this business.");
  }
  const unpriced = await client.query<{ sku: string }>(
    `SELECT variant.sku
       FROM commerce_product_variants AS variant
       LEFT JOIN commerce_prices AS price
         ON price.variant_id = variant.id
        AND price.price_list_id = $2::uuid
        AND price.tenant_id = variant.tenant_id
      WHERE variant.product_id = $1::uuid
        AND variant.status = 'active'
        AND price.id IS NULL`,
    [productId, input.priceListId],
  );
  if (unpriced.rows.length > 0) {
    throw new ApiException(
      409,
      "variant_price_missing",
      `A price is required for active variant(s): ${unpriced.rows.map((row) => row.sku).join(", ")}.`,
    );
  }
  try {
    const result = await client.query<{ id: string }>(
      `INSERT INTO commerce_storefront_catalogue
         (tenant_id, storefront_id, product_id, price_list_id, status, published_at, updated_at)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid, 'published', now(), now())
       ON CONFLICT (storefront_id, product_id)
       DO UPDATE SET price_list_id = EXCLUDED.price_list_id,
                     status = 'published',
                     published_at = now(),
                     withdrawn_at = NULL,
                     updated_at = now()
       RETURNING id, storefront_id, product_id, price_list_id, status, published_at`,
      [input.storefrontId, productId, input.priceListId],
    );
    await recordAudit(client, {
      action: "commerce.product_published",
      objectType: "commerce_storefront_catalogue",
      objectId: result.rows[0].id,
      payload: { storefrontId: input.storefrontId, productId },
    });
    return result.rows[0];
  } catch (error) {
    commerceDatabaseError(error, "Publication request is not valid.");
  }
}

export async function withdrawProduct(
  client: SessionQueryClient,
  productId: string,
  input: CommerceWithdrawInput,
) {
  const product = await loadProductRow(client, productId);
  if (!product) {
    throw new ApiException(404, "product_not_found", "Product was not found.");
  }
  await requireCommercePermission(client, "commerce.catalogue.publish", product.business_id);
  const storefront = await client.query<{ business_id: string }>(
    "SELECT business_id FROM commerce_storefronts WHERE id = $1::uuid",
    [input.storefrontId],
  );
  if (!storefront.rows[0] || storefront.rows[0].business_id !== product.business_id) {
    throw new ApiException(
      400,
      "validation_failed",
      "The product and storefront belong to different businesses.",
    );
  }
  const result = await client.query<{ id: string }>(
    `UPDATE commerce_storefront_catalogue
        SET status = 'withdrawn', withdrawn_at = now(), updated_at = now()
      WHERE storefront_id = $1::uuid AND product_id = $2::uuid AND status = 'published'
      RETURNING id, storefront_id, product_id, status, withdrawn_at`,
    [input.storefrontId, productId],
  );
  if (!result.rows[0]) {
    throw new ApiException(404, "publication_not_found", "Published product was not found.");
  }
  await recordAudit(client, {
    action: "commerce.product_withdrawn",
    objectType: "commerce_storefront_catalogue",
    objectId: result.rows[0].id,
    payload: { storefrontId: input.storefrontId, productId },
  });
  return result.rows[0];
}

export async function publicCatalogue(
  client: SessionQueryClient,
  query: { category?: string; q?: string; limit: number; offset: number },
): Promise<CommercePublicCatalogue> {
  const storefront = await loadPublishedStorefront(client, "catalogue");
  const params: unknown[] = [];
  const filters: string[] = [];
  if (query.category) {
    params.push(query.category);
    filters.push(`category.slug = $${params.length}`);
  }
  if (query.q) {
    params.push(`%${query.q}%`);
    filters.push(
      `(product.name ILIKE $${params.length} OR product.description ILIKE $${params.length})`,
    );
  }
  params.push(query.limit);
  const limitParam = params.length;
  params.push(query.offset);
  const offsetParam = params.length;
  const products = await client.query<{
    id: string;
    slug: string;
    name: string;
    description: string | null;
    product_type: string;
    status: string;
    attributes: unknown;
    category_id: string | null;
    category_slug: string | null;
    category_name: string | null;
    price_list_id: string;
    currency_code: string;
  }>(
    `SELECT product.id, product.slug, product.name, product.description, product.product_type,
            product.status, product.attributes, product.category_id,
            category.slug AS category_slug, category.name AS category_name,
            catalogue.price_list_id, price_list.currency_code
       FROM commerce_storefront_catalogue AS catalogue
       JOIN commerce_products AS product
         ON product.id = catalogue.product_id
        AND product.tenant_id = catalogue.tenant_id
       JOIN commerce_price_lists AS price_list
         ON price_list.id = catalogue.price_list_id
        AND price_list.tenant_id = catalogue.tenant_id
       LEFT JOIN commerce_categories AS category
         ON category.id = product.category_id
        AND category.tenant_id = product.tenant_id
      WHERE catalogue.storefront_id = bomi.current_storefront_id()
        AND catalogue.tenant_id = bomi.current_tenant_id()
        AND catalogue.status = 'published'
        AND product.status = 'active'
        ${filters.length > 0 ? `AND ${filters.join(" AND ")}` : ""}
      ORDER BY catalogue.position, product.name
      LIMIT $${limitParam} OFFSET $${offsetParam}`,
    params,
  );
  const productIds = products.rows.map((row) => row.id);
  const [variants, media] = await Promise.all([
    loadPublicVariants(client, productIds),
    loadPublicMedia(client, productIds),
  ]);
  const variantsByProduct = new Map<string, CommerceCatalogueVariant[]>();
  for (const row of variants) {
    const list = variantsByProduct.get(row.product_id) ?? [];
    if (row.amount_minor === null) continue;
    list.push({
      id: row.id,
      sku: row.sku,
      name: row.name,
      optionValues: objectOrEmpty(row.option_values),
      position: row.position,
      status: row.status,
      amountMinor: numberOrZero(row.amount_minor),
      compareAtMinor: row.compare_at_minor === null ? null : numberOrZero(row.compare_at_minor),
      taxBehavior: row.tax_behavior,
      availabilityStatus: row.availability_status ?? "in_stock",
      quantity: row.quantity === null ? null : numberOrZero(row.quantity),
      leadTimeMinutes: row.lead_time_minutes === null ? null : numberOrZero(row.lead_time_minutes),
    });
    variantsByProduct.set(row.product_id, list);
  }
  const mediaByProduct = new Map<string, CommercePublicMedia[]>();
  for (const row of media) {
    const list = mediaByProduct.get(row.product_id) ?? [];
    list.push({
      id: row.id,
      url: publicMediaUrl(row.public_path),
      altText: row.alt_text,
      contentType: row.content_type,
    });
    mediaByProduct.set(row.product_id, list);
  }
  const productsOut: CommerceCatalogueProduct[] = [];
  for (const row of products.rows) {
    const productVariants = variantsByProduct.get(row.id) ?? [];
    if (productVariants.length === 0) continue;
    productsOut.push({
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      productType: row.product_type,
      status: row.status,
      attributes: objectOrEmpty(row.attributes),
      categoryId: row.category_id,
      categorySlug: row.category_slug,
      categoryName: row.category_name,
      currencyCode: row.currency_code.trim(),
      priceListId: row.price_list_id,
      variants: productVariants,
      media: mediaByProduct.get(row.id) ?? [],
    });
  }
  const [revision, servicePeriods] = await Promise.all([
    client.query<{ revision: unknown }>(
      `SELECT max(catalogue.updated_at) AS revision
         FROM commerce_storefront_catalogue AS catalogue
        WHERE catalogue.storefront_id = bomi.current_storefront_id()
          AND catalogue.tenant_id = bomi.current_tenant_id()`,
    ),
    client.query<{
      id: string;
      name: string;
      day_of_week: number;
      start_time: string;
      end_time: string;
      status: string;
      position: number;
    }>(
      `SELECT id, name, day_of_week, start_time, end_time, status, position
         FROM commerce_service_periods
        WHERE storefront_id = bomi.current_storefront_id()
          AND tenant_id = bomi.current_tenant_id()
          AND status = 'active'
        ORDER BY position, day_of_week, start_time`,
    ),
  ]);
  return {
    storefront: {
      id: storefront.id,
      name: storefront.name,
      slug: storefront.slug,
      currencyCode: storefront.default_currency.trim(),
      timeZone: storefront.time_zone,
      publicConfig: objectOrEmpty(storefront.public_config),
    },
    mediaConfigured: Boolean(process.env.COMMERCE_PUBLIC_MEDIA_BASE_URL?.trim()),
    revision: revision.rows[0]?.revision ? isoRequired(revision.rows[0].revision) : null,
    servicePeriods: servicePeriods.rows.map((row) => ({
      id: row.id,
      name: row.name,
      dayOfWeek: row.day_of_week,
      startTime: row.start_time,
      endTime: row.end_time,
      status: row.status,
      position: row.position,
    })),
    products: productsOut,
  };
}

export async function publicProduct(
  client: SessionQueryClient,
  slug: string,
): Promise<CommerceCatalogueProduct> {
  const storefront = await loadPublishedStorefront(client, "catalogue");
  const row = await client.query<{
    id: string;
    slug: string;
    name: string;
    description: string | null;
    product_type: string;
    status: string;
    attributes: unknown;
    category_id: string | null;
    category_slug: string | null;
    category_name: string | null;
    price_list_id: string;
    currency_code: string;
  }>(
    `SELECT product.id, product.slug, product.name, product.description, product.product_type,
            product.status, product.attributes, product.category_id,
            category.slug AS category_slug, category.name AS category_name,
            catalogue.price_list_id, price_list.currency_code
       FROM commerce_storefront_catalogue AS catalogue
       JOIN commerce_products AS product
         ON product.id = catalogue.product_id
        AND product.tenant_id = catalogue.tenant_id
       JOIN commerce_price_lists AS price_list
         ON price_list.id = catalogue.price_list_id
        AND price_list.tenant_id = catalogue.tenant_id
       LEFT JOIN commerce_categories AS category
         ON category.id = product.category_id
        AND category.tenant_id = product.tenant_id
      WHERE catalogue.storefront_id = bomi.current_storefront_id()
        AND catalogue.tenant_id = bomi.current_tenant_id()
        AND catalogue.status = 'published'
        AND product.status = 'active'
        AND product.slug = $1
      LIMIT 1`,
    [slug],
  );
  const product = row.rows[0];
  if (!product) {
    throw new ApiException(404, "product_not_found", "Product was not found.");
  }
  const [variants, media] = await Promise.all([
    loadPublicVariants(client, [product.id]),
    loadPublicMedia(client, [product.id]),
  ]);
  const variantsOut: CommerceCatalogueVariant[] = variants
    .filter((variant) => variant.product_id === product.id && variant.amount_minor !== null)
    .map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      name: variant.name,
      optionValues: objectOrEmpty(variant.option_values),
      position: variant.position,
      status: variant.status,
      amountMinor: numberOrZero(variant.amount_minor),
      compareAtMinor:
        variant.compare_at_minor === null ? null : numberOrZero(variant.compare_at_minor),
      taxBehavior: variant.tax_behavior,
      availabilityStatus: variant.availability_status ?? "in_stock",
      quantity: variant.quantity === null ? null : numberOrZero(variant.quantity),
      leadTimeMinutes:
        variant.lead_time_minutes === null ? null : numberOrZero(variant.lead_time_minutes),
    }));
  if (variantsOut.length === 0) {
    throw new ApiException(404, "product_not_found", "Product was not found.");
  }
  void storefront;
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description: product.description,
    productType: product.product_type,
    status: product.status,
    attributes: objectOrEmpty(product.attributes),
    categoryId: product.category_id,
    categorySlug: product.category_slug,
    categoryName: product.category_name,
    currencyCode: product.currency_code.trim(),
    priceListId: product.price_list_id,
    variants: variantsOut,
    media: media.map((row) => ({
      id: row.id,
      url: publicMediaUrl(row.public_path),
      altText: row.alt_text,
      contentType: row.content_type,
    })),
  };
}

async function loadPublicVariants(
  client: SessionQueryClient,
  productIds: string[],
): Promise<
  Array<{
    id: string;
    product_id: string;
    sku: string;
    name: string;
    option_values: unknown;
    position: number;
    status: string;
    amount_minor: number | null;
    compare_at_minor: number | null;
    tax_behavior: string | null;
    availability_status: string | null;
    quantity: number | null;
    lead_time_minutes: number | null;
  }>
> {
  if (productIds.length === 0) return [];
  const result = await client.query<{
    id: string;
    product_id: string;
    sku: string;
    name: string;
    option_values: unknown;
    position: number;
    status: string;
    amount_minor: number | null;
    compare_at_minor: number | null;
    tax_behavior: string | null;
    availability_status: string | null;
    quantity: number | null;
    lead_time_minutes: number | null;
  }>(
    `SELECT variant.id, variant.product_id, variant.sku, variant.name, variant.option_values,
            variant.position, variant.status, price.amount_minor, price.compare_at_minor,
            price.tax_behavior, availability.availability_status, availability.quantity,
            availability.lead_time_minutes
       FROM commerce_product_variants AS variant
       JOIN commerce_storefront_catalogue AS catalogue
         ON catalogue.product_id = variant.product_id
        AND catalogue.storefront_id = bomi.current_storefront_id()
        AND catalogue.tenant_id = variant.tenant_id
       LEFT JOIN commerce_prices AS price
         ON price.variant_id = variant.id
        AND price.price_list_id = catalogue.price_list_id
        AND price.tenant_id = variant.tenant_id
       LEFT JOIN commerce_availability AS availability
         ON availability.variant_id = variant.id
        AND availability.location_id IS NULL
        AND availability.tenant_id = variant.tenant_id
      WHERE variant.product_id = ANY($1::uuid[])
        AND variant.tenant_id = bomi.current_tenant_id()
        AND variant.status = 'active'
      ORDER BY variant.position, variant.name`,
    [productIds],
  );
  return result.rows;
}

async function loadPublicMedia(
  client: SessionQueryClient,
  productIds: string[],
): Promise<
  Array<{
    id: string;
    product_id: string;
    public_path: string;
    alt_text: string | null;
    content_type: string;
  }>
> {
  if (productIds.length === 0) return [];
  const result = await client.query<{
    id: string;
    product_id: string;
    public_path: string;
    alt_text: string | null;
    content_type: string;
  }>(
    `SELECT media.id, product_media.product_id, media.public_path, media.alt_text, media.content_type
       FROM commerce_product_media AS product_media
       JOIN commerce_media AS media
         ON media.id = product_media.media_id
        AND media.tenant_id = product_media.tenant_id
      WHERE product_media.product_id = ANY($1::uuid[])
        AND media.tenant_id = bomi.current_tenant_id()
        AND media.status = 'approved'
        AND media.visibility = 'public'
      ORDER BY product_media.position, media.created_at`,
    [productIds],
  );
  return result.rows;
}

function publicMediaUrl(publicPath: string): string | null {
  if (/^https:\/\//i.test(publicPath)) return publicPath;
  const base = process.env.COMMERCE_PUBLIC_MEDIA_BASE_URL?.trim();
  if (!base) return null;
  return `${base.replace(/\/+$/, "")}/${publicPath.replace(/^\/+/, "")}`;
}

export async function loadPublishedStorefront(
  client: SessionQueryClient,
  requiredCapability?: string,
): Promise<{
  id: string;
  name: string;
  slug: string;
  default_currency: string;
  time_zone: string;
  public_config: unknown;
}> {
  const result = await client.query<{
    id: string;
    name: string;
    slug: string;
    default_currency: string;
    time_zone: string;
    public_config: unknown;
    status: string;
    publication_state: string;
  }>(
    `SELECT id, name, slug, default_currency, time_zone, public_config, status, publication_state
       FROM commerce_storefronts
      WHERE id = bomi.current_storefront_id()
        AND tenant_id = bomi.current_tenant_id()
      LIMIT 1`,
  );
  const storefront = result.rows[0];
  if (
    !storefront ||
    storefront.status !== "active" ||
    storefront.publication_state !== "published"
  ) {
    throw new ApiException(404, "storefront_not_published", "Storefront is not published.");
  }
  if (requiredCapability) {
    const capability = await client.query<{ enabled: boolean }>(
      `SELECT enabled FROM commerce_storefront_capabilities
        WHERE storefront_id = $1::uuid AND capability = $2`,
      [storefront.id, requiredCapability],
    );
    if (capability.rows[0]?.enabled !== true) {
      throw new ApiException(409, "capability_not_enabled", "The capability is not enabled.");
    }
  }
  return storefront;
}

async function loadProductRow(
  client: SessionQueryClient,
  productId: string,
): Promise<ProductRow | null> {
  const result = await client.query<ProductRow>(`${PRODUCT_SELECT} WHERE product.id = $1::uuid`, [
    productId,
  ]);
  return result.rows[0] ?? null;
}

async function hydrateOperatorProduct(
  client: SessionQueryClient,
  row: ProductRow,
): Promise<OperatorProduct> {
  const [variants, media] = await Promise.all([
    client.query<{
      id: string;
      sku: string;
      name: string;
      option_values: unknown;
      position: number;
      status: string;
    }>(
      `SELECT id, sku, name, option_values, position, status
         FROM commerce_product_variants
        WHERE product_id = $1::uuid
        ORDER BY position, name`,
      [row.id],
    ),
    client.query<{
      link_id: string;
      variant_id: string | null;
      media_id: string;
      bucket: string;
      object_key: string;
      public_path: string;
      content_type: string;
      alt_text: string | null;
      visibility: string;
      status: string;
      position: number;
    }>(
      `SELECT product_media.id AS link_id, product_media.variant_id, media.id AS media_id,
              media.bucket, media.object_key, media.public_path, media.content_type,
              media.alt_text, media.visibility, media.status, product_media.position
         FROM commerce_product_media AS product_media
         JOIN commerce_media AS media
           ON media.id = product_media.media_id
          AND media.tenant_id = product_media.tenant_id
        WHERE product_media.product_id = $1::uuid
        ORDER BY product_media.position`,
      [row.id],
    ),
  ]);
  const variantIds = variants.rows.map((variant) => variant.id);
  const [prices, availability] = await Promise.all([
    variantIds.length === 0
      ? Promise.resolve({
          rows: [] as Array<{
            variant_id: string;
            price_list_id: string;
            code: string;
            currency_code: string;
            amount_minor: number;
            compare_at_minor: number | null;
            tax_behavior: string;
          }>,
        })
      : client.query<{
          variant_id: string;
          price_list_id: string;
          code: string;
          currency_code: string;
          amount_minor: number;
          compare_at_minor: number | null;
          tax_behavior: string;
        }>(
          `SELECT price.variant_id, price.price_list_id, price_list.code,
                  price_list.currency_code, price.amount_minor, price.compare_at_minor, price.tax_behavior
             FROM commerce_prices AS price
             JOIN commerce_price_lists AS price_list
               ON price_list.id = price.price_list_id
              AND price_list.tenant_id = price.tenant_id
            WHERE price.variant_id = ANY($1::uuid[])
            ORDER BY price_list.name`,
          [variantIds],
        ),
    variantIds.length === 0
      ? Promise.resolve({
          rows: [] as Array<{
            variant_id: string;
            location_id: string | null;
            availability_status: string;
            quantity: number | null;
            lead_time_minutes: number | null;
          }>,
        })
      : client.query<{
          variant_id: string;
          location_id: string | null;
          availability_status: string;
          quantity: number | null;
          lead_time_minutes: number | null;
        }>(
          `SELECT variant_id, location_id, availability_status, quantity, lead_time_minutes
             FROM commerce_availability
            WHERE variant_id = ANY($1::uuid[])
            ORDER BY variant_id, location_id NULLS FIRST`,
          [variantIds],
        ),
  ]);
  return {
    id: row.id,
    businessId: row.business_id,
    categoryId: row.category_id,
    categorySlug: row.category_slug,
    categoryName: row.category_name,
    fbProductId: row.fb_product_id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    productType: row.product_type,
    status: row.status,
    attributes: objectOrEmpty(row.attributes),
    variants: variants.rows.map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      name: variant.name,
      optionValues: objectOrEmpty(variant.option_values),
      position: variant.position,
      status: variant.status,
      prices: prices.rows
        .filter((price) => price.variant_id === variant.id)
        .map((price) => ({
          priceListId: price.price_list_id,
          priceListCode: price.code,
          currencyCode: price.currency_code.trim(),
          amountMinor: numberOrZero(price.amount_minor),
          compareAtMinor:
            price.compare_at_minor === null ? null : numberOrZero(price.compare_at_minor),
          taxBehavior: price.tax_behavior,
        })),
      availability: availability.rows
        .filter((entry) => entry.variant_id === variant.id)
        .map((entry) => ({
          locationId: entry.location_id,
          availabilityStatus: entry.availability_status,
          quantity: entry.quantity === null ? null : numberOrZero(entry.quantity),
          leadTimeMinutes:
            entry.lead_time_minutes === null ? null : numberOrZero(entry.lead_time_minutes),
        })),
    })),
    media: media.rows.map((entry) => ({
      linkId: entry.link_id,
      variantId: entry.variant_id,
      mediaId: entry.media_id,
      bucket: entry.bucket,
      objectKey: entry.object_key,
      publicPath: entry.public_path,
      contentType: entry.content_type,
      altText: entry.alt_text,
      visibility: entry.visibility,
      status: entry.status,
      position: entry.position,
    })),
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
  };
}
