import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import type {
  CommerceGeographyQuery,
  CommerceProductImportInput,
  CommerceServicePeriodCreateInput,
  CommerceServicePeriodUpdateInput,
} from "@bomi/validation";
import type { CommerceGeography, CommerceServicePeriod } from "@bomi/contracts";
import {
  commerceDatabaseError,
  currentActorId,
  isoRequired,
  recordAudit,
  requireCommercePermission,
} from "./commerce-common";
import { createProduct, type OperatorProduct } from "./catalogue";

interface ServicePeriodRow {
  [key: string]: unknown;
  id: string;
  storefront_id: string;
  business_id: string;
  name: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  status: string;
  position: number;
}

async function loadServicePeriod(
  client: SessionQueryClient,
  periodId: string,
): Promise<
  | (ServicePeriodRow & {
      storefront_business_id: string;
    })
  | null
> {
  const result = await client.query<ServicePeriodRow & { storefront_business_id: string }>(
    `SELECT period.id, period.storefront_id, storefront.business_id,
            period.name, period.day_of_week, period.start_time, period.end_time,
            period.status, period.position, storefront.business_id AS storefront_business_id
       FROM commerce_service_periods AS period
       JOIN commerce_storefronts AS storefront
         ON storefront.id = period.storefront_id
        AND storefront.tenant_id = period.tenant_id
      WHERE period.id = $1::uuid`,
    [periodId],
  );
  return result.rows[0] ?? null;
}

export async function listServicePeriods(
  client: SessionQueryClient,
  storefrontId: string,
): Promise<CommerceServicePeriod[]> {
  const result = await client.query<ServicePeriodRow>(
    `SELECT id, storefront_id, name, day_of_week, start_time, end_time, status, position
       FROM commerce_service_periods
      WHERE storefront_id = $1::uuid
      ORDER BY position, day_of_week, start_time`,
    [storefrontId],
  );
  return result.rows.map(toServicePeriod);
}

export async function publicServicePeriods(
  client: SessionQueryClient,
): Promise<CommerceServicePeriod[]> {
  const result = await client.query<ServicePeriodRow>(
    `SELECT id, storefront_id, name, day_of_week, start_time, end_time, status, position
       FROM commerce_service_periods
      WHERE storefront_id = bomi.current_storefront_id()
        AND tenant_id = bomi.current_tenant_id()
        AND status = 'active'
      ORDER BY position, day_of_week, start_time`,
    [],
  );
  return result.rows.map(toServicePeriod);
}

export async function createServicePeriod(
  client: SessionQueryClient,
  input: CommerceServicePeriodCreateInput,
): Promise<CommerceServicePeriod> {
  const storefront = await client.query<{ business_id: string }>(
    "SELECT business_id FROM commerce_storefronts WHERE id = $1::uuid",
    [input.storefrontId],
  );
  if (!storefront.rows[0]) {
    throw new ApiException(404, "storefront_not_found", "Storefront was not found.");
  }
  await requireCommercePermission(
    client,
    "commerce.catalogue.write",
    storefront.rows[0].business_id,
  );
  const actor = await currentActorId(client);
  try {
    const result = await client.query<ServicePeriodRow>(
      `INSERT INTO commerce_service_periods
         (tenant_id, storefront_id, name, day_of_week, start_time, end_time, position, created_by)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3, $4::time, $5::time, $6, $7::uuid)
       RETURNING id, storefront_id, name, day_of_week, start_time, end_time, status, position`,
      [
        input.storefrontId,
        input.name,
        input.dayOfWeek,
        input.startTime,
        input.endTime,
        input.position,
        actor,
      ],
    );
    await recordAudit(client, {
      action: "commerce.service_period_created",
      objectType: "commerce_service_period",
      objectId: result.rows[0].id,
      payload: {
        storefrontId: input.storefrontId,
        dayOfWeek: input.dayOfWeek,
        startTime: input.startTime,
        endTime: input.endTime,
      },
    });
    return toServicePeriod(result.rows[0]);
  } catch (error) {
    commerceDatabaseError(error, "Service period request is not valid.");
  }
}

export async function updateServicePeriod(
  client: SessionQueryClient,
  periodId: string,
  input: CommerceServicePeriodUpdateInput,
): Promise<CommerceServicePeriod> {
  const period = await loadServicePeriod(client, periodId);
  if (!period) {
    throw new ApiException(404, "service_period_not_found", "Service period was not found.");
  }
  await requireCommercePermission(
    client,
    "commerce.catalogue.write",
    period.storefront_business_id,
  );
  const fields: string[] = [];
  const params: unknown[] = [];
  const push = (column: string, value: unknown, cast = "") => {
    params.push(value);
    fields.push(`${column} = $${params.length}${cast}`);
  };
  if (input.name !== undefined) push("name", input.name);
  if (input.dayOfWeek !== undefined) push("day_of_week", input.dayOfWeek);
  if (input.startTime !== undefined) push("start_time", input.startTime, "::time");
  if (input.endTime !== undefined) push("end_time", input.endTime, "::time");
  if (input.position !== undefined) push("position", input.position);
  if (input.status !== undefined) push("status", input.status);
  if (fields.length === 0) return toServicePeriod(period);
  params.push(periodId);
  try {
    const result = await client.query<ServicePeriodRow>(
      `UPDATE commerce_service_periods
          SET ${fields.join(", ")}, updated_at = now()
        WHERE id = $${params.length}::uuid
        RETURNING id, storefront_id, name, day_of_week, start_time, end_time, status, position`,
      params,
    );
    await recordAudit(client, {
      action: "commerce.service_period_updated",
      objectType: "commerce_service_period",
      objectId: periodId,
      payload: { fields: Object.keys(input) },
    });
    return toServicePeriod(result.rows[0]);
  } catch (error) {
    commerceDatabaseError(error, "Service period request is not valid.");
  }
}

export async function listStorefrontCatalogue(client: SessionQueryClient, storefrontId: string) {
  const result = await client.query<{
    id: string;
    product_id: string;
    slug: string;
    name: string;
    product_status: string;
    price_list_id: string;
    price_list_name: string;
    status: string;
    position: number;
    published_at: unknown;
  }>(
    `SELECT catalogue.id, catalogue.product_id, product.slug, product.name,
            product.status AS product_status, catalogue.price_list_id,
            price_list.name AS price_list_name, catalogue.status, catalogue.position,
            catalogue.published_at
       FROM commerce_storefront_catalogue AS catalogue
       JOIN commerce_products AS product
         ON product.id = catalogue.product_id
        AND product.tenant_id = catalogue.tenant_id
       JOIN commerce_price_lists AS price_list
         ON price_list.id = catalogue.price_list_id
        AND price_list.tenant_id = catalogue.tenant_id
      WHERE catalogue.storefront_id = $1::uuid
        AND catalogue.tenant_id = bomi.current_tenant_id()
      ORDER BY catalogue.position, product.name`,
    [storefrontId],
  );
  return result.rows.map((row) => ({
    id: row.id,
    productId: row.product_id,
    slug: row.slug,
    name: row.name,
    productStatus: row.product_status,
    priceListId: row.price_list_id,
    priceListName: row.price_list_name,
    status: row.status,
    position: row.position,
    publishedAt: row.published_at ? isoRequired(row.published_at) : null,
  }));
}

export async function listGeography(
  client: SessionQueryClient,
  query: CommerceGeographyQuery,
): Promise<CommerceGeography> {
  const [countries, states, lgas, localities] = await Promise.all([
    client.query<{ code: string; name: string }>(
      "SELECT code, name FROM geo_countries WHERE status = 'active' ORDER BY name",
    ),
    client.query<{ id: string; country_code: string; code: string; name: string }>(
      `SELECT id, country_code, code, name FROM geo_states
        WHERE status = 'active' ${query.stateId ? "AND id = $1::uuid" : ""}
        ORDER BY name`,
      query.stateId ? [query.stateId] : [],
    ),
    client.query<{ id: string; state_id: string; code: string; name: string }>(
      `SELECT id, state_id, code, name FROM geo_lgas
        WHERE status = 'active' ${query.lgaId ? "AND id = $1::uuid" : ""}
        ORDER BY name`,
      query.lgaId ? [query.lgaId] : [],
    ),
    client.query<{
      id: string;
      lga_id: string;
      parent_id: string | null;
      level: string;
      name: string;
      aliases: string[];
    }>(
      `SELECT id, lga_id, parent_id, level, name, aliases FROM geo_localities
        WHERE status = 'active' ORDER BY name`,
    ),
  ]);
  return {
    countries: countries.rows,
    states: states.rows.map((row) => ({
      id: row.id,
      countryCode: row.country_code.trim(),
      code: row.code,
      name: row.name,
    })),
    lgas: lgas.rows.map((row) => ({
      id: row.id,
      stateId: row.state_id,
      code: row.code,
      name: row.name,
    })),
    localities: localities.rows.map((row) => ({
      id: row.id,
      lgaId: row.lga_id,
      parentId: row.parent_id,
      level: row.level,
      name: row.name,
      aliases: row.aliases ?? [],
    })),
  };
}

export async function importProducts(
  client: SessionQueryClient,
  input: CommerceProductImportInput,
): Promise<{
  created: OperatorProduct[];
  failed: Array<{ index: number; code: string; message: string }>;
}> {
  const created: OperatorProduct[] = [];
  const failed: Array<{ index: number; code: string; message: string }> = [];
  for (let index = 0; index < input.products.length; index += 1) {
    const savepoint = `commerce_import_${index}`;
    await client.query(`SAVEPOINT ${savepoint}`);
    try {
      const product = await createProduct(client, input.products[index]);
      await client.query(`RELEASE SAVEPOINT ${savepoint}`);
      created.push(product);
    } catch (error) {
      await client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
      await client.query(`RELEASE SAVEPOINT ${savepoint}`);
      failed.push({
        index,
        code:
          typeof error === "object" && error !== null && "code" in error
            ? String((error as { code?: unknown }).code)
            : "product_import_failed",
        message: error instanceof Error ? error.message : "Product could not be imported.",
      });
    }
  }
  return { created, failed };
}

export async function listMedia(client: SessionQueryClient, businessId?: string) {
  const result = await client.query<{
    id: string;
    business_id: string;
    bucket: string;
    object_key: string;
    public_path: string;
    content_type: string;
    byte_size: number | null;
    alt_text: string | null;
    rights_note: string | null;
    visibility: string;
    status: string;
    created_at: unknown;
  }>(
    `${mediaSelect} ${businessId ? "WHERE media.business_id = $1::uuid" : ""}
     ORDER BY media.created_at DESC`,
    businessId ? [businessId] : [],
  );
  return result.rows.map((row) => ({
    id: row.id,
    businessId: row.business_id,
    bucket: row.bucket,
    objectKey: row.object_key,
    publicPath: row.public_path,
    contentType: row.content_type,
    byteSize: row.byte_size,
    altText: row.alt_text,
    rightsNote: row.rights_note,
    visibility: row.visibility,
    status: row.status,
    createdAt: isoRequired(row.created_at),
  }));
}

const mediaSelect = `SELECT media.id, media.business_id, media.bucket, media.object_key,
  media.public_path, media.content_type, media.byte_size, media.alt_text, media.rights_note,
  media.visibility, media.status, media.created_at FROM commerce_media AS media`;

function toServicePeriod(row: ServicePeriodRow): CommerceServicePeriod {
  return {
    id: row.id,
    name: row.name,
    dayOfWeek: row.day_of_week,
    startTime: row.start_time,
    endTime: row.end_time,
    status: row.status,
    position: row.position,
  };
}
