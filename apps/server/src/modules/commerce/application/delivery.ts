import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import type {
  CommerceAddressInput,
  CommerceCollectionPointInput,
  CommerceDeliverySlotInput,
  CommerceDeliveryZoneCreateInput,
  CommerceZoneAreaInput,
} from "@bomi/validation";
import type {
  CommercePublicCollectionPoint,
  CommercePublicDeliveryCoverageArea,
  CommercePublicDeliveryOptions,
} from "@bomi/contracts";
import {
  commerceDatabaseError,
  currentActorId,
  numberOrZero,
  recordAudit,
  requireCommercePermission,
} from "./commerce-common";
import { loadPublishedStorefront } from "./catalogue";
import { validateSlotWindow, zonedParts } from "./time";
import { computeStorefrontDeliveryAvailability, zoneMatchesAddress } from "./delivery-availability";

export interface DeliveryZoneRow {
  [key: string]: unknown;
  id: string;
  tenant_id: string;
  storefront_id: string;
  branch_id: string | null;
  name: string;
  status: string;
  currency_code: string;
  delivery_enabled: boolean;
  collection_enabled: boolean;
  delivery_fee_minor: number;
  minimum_order_minor: number;
  free_delivery_threshold_minor: number | null;
  lead_time_minutes: number;
  capacity_per_slot: number | null;
  metadata: unknown;
}

export interface DeliverySlotRow {
  [key: string]: unknown;
  id: string;
  zone_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  cutoff_minutes: number;
  capacity: number | null;
  status: string;
}

export async function listDeliveryZones(client: SessionQueryClient) {
  const zones = await client.query<DeliveryZoneRow>(
    `SELECT id, tenant_id, storefront_id, branch_id, name, status, currency_code,
            delivery_enabled, collection_enabled, delivery_fee_minor, minimum_order_minor,
            free_delivery_threshold_minor, lead_time_minutes, capacity_per_slot, metadata
       FROM commerce_delivery_zones
      ORDER BY name, id`,
  );
  const zoneIds = zones.rows.map((zone) => zone.id);
  const [areas, slots] = await Promise.all([
    zoneIds.length === 0
      ? Promise.resolve({ rows: [] as Array<Record<string, unknown>> })
      : client.query(
          `SELECT id, zone_id, country_code, coverage_level, state_id, lga_id, locality_id
             FROM commerce_delivery_zone_areas
            WHERE zone_id = ANY($1::uuid[])
            ORDER BY coverage_level, id`,
          [zoneIds],
        ),
    zoneIds.length === 0
      ? Promise.resolve({ rows: [] as Array<Record<string, unknown>> })
      : client.query(
          `SELECT id, zone_id, day_of_week, start_time, end_time, cutoff_minutes, capacity, status
             FROM commerce_delivery_slots
            WHERE zone_id = ANY($1::uuid[])
            ORDER BY zone_id, day_of_week, start_time`,
          [zoneIds],
        ),
  ]);
  return zones.rows.map((zone) => ({
    ...zone,
    areas: areas.rows.filter((area) => area.zone_id === zone.id),
    slots: slots.rows.filter((slot) => slot.zone_id === zone.id),
  }));
}

export async function createDeliveryZone(
  client: SessionQueryClient,
  input: CommerceDeliveryZoneCreateInput,
) {
  const storefront = await client.query<{ business_id: string }>(
    "SELECT business_id FROM commerce_storefronts WHERE id = $1::uuid",
    [input.storefrontId],
  );
  if (!storefront.rows[0]) {
    throw new ApiException(404, "storefront_not_found", "Storefront was not found.");
  }
  await requireCommercePermission(
    client,
    "commerce.delivery.write",
    storefront.rows[0].business_id,
  );
  if (input.branchId) {
    const branch = await client.query<{ business_id: string }>(
      "SELECT business_id FROM branches WHERE id = $1::uuid",
      [input.branchId],
    );
    if (!branch.rows[0] || branch.rows[0].business_id !== storefront.rows[0].business_id) {
      throw new ApiException(400, "validation_failed", "Branch is not in this business.");
    }
  }
  const actor = await currentActorId(client);
  try {
    const result = await client.query<DeliveryZoneRow>(
      `INSERT INTO commerce_delivery_zones
         (tenant_id, storefront_id, branch_id, name, status, currency_code, delivery_enabled,
          collection_enabled, delivery_fee_minor, minimum_order_minor,
          free_delivery_threshold_minor, lead_time_minutes, capacity_per_slot, metadata, created_by)
       VALUES
         (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14::uuid)
       RETURNING id, tenant_id, storefront_id, branch_id, name, status, currency_code,
                 delivery_enabled, collection_enabled, delivery_fee_minor, minimum_order_minor,
                 free_delivery_threshold_minor, lead_time_minutes, capacity_per_slot, metadata`,
      [
        input.storefrontId,
        input.branchId ?? null,
        input.name,
        input.status,
        input.currencyCode,
        input.deliveryEnabled,
        input.collectionEnabled,
        input.deliveryFeeMinor,
        input.minimumOrderMinor,
        input.freeDeliveryThresholdMinor ?? null,
        input.leadTimeMinutes,
        input.capacityPerSlot ?? null,
        JSON.stringify(input.metadata),
        actor,
      ],
    );
    await recordAudit(client, {
      action: "commerce.delivery_zone_created",
      objectType: "commerce_delivery_zone",
      objectId: result.rows[0].id,
      payload: { storefrontId: input.storefrontId, name: input.name },
    });
    return result.rows[0];
  } catch (error) {
    commerceDatabaseError(error, "Delivery zone request is not valid.");
  }
}

export async function addDeliveryZoneArea(
  client: SessionQueryClient,
  zoneId: string,
  input: CommerceZoneAreaInput,
) {
  const zone = await loadZone(client, zoneId);
  if (!zone) {
    throw new ApiException(404, "delivery_zone_not_found", "Delivery zone was not found.");
  }
  await requireDeliveryWrite(client, zone.storefront_id);
  let stateId = input.stateId ?? null;
  let lgaId = input.lgaId ?? null;
  const localityId = input.localityId ?? null;
  if (input.coverageLevel === "lga" && lgaId) {
    const lga = await client.query<{ state_id: string }>(
      "SELECT state_id FROM geo_lgas WHERE id = $1::uuid",
      [lgaId],
    );
    if (!lga.rows[0] || (stateId !== null && stateId !== lga.rows[0].state_id)) {
      throw new ApiException(400, "validation_failed", "The LGA is not in the selected state.");
    }
    stateId = lga.rows[0].state_id;
  }
  if (input.coverageLevel === "locality" && localityId) {
    const locality = await client.query<{ lga_id: string; state_id: string }>(
      `SELECT locality.lga_id, lga.state_id
         FROM geo_localities AS locality
         JOIN geo_lgas AS lga ON lga.id = locality.lga_id
        WHERE locality.id = $1::uuid`,
      [localityId],
    );
    if (
      !locality.rows[0] ||
      (lgaId !== null && lgaId !== locality.rows[0].lga_id) ||
      (stateId !== null && stateId !== locality.rows[0].state_id)
    ) {
      throw new ApiException(400, "validation_failed", "The locality is not in the selected LGA.");
    }
    lgaId = locality.rows[0].lga_id;
    stateId = locality.rows[0].state_id;
  }
  try {
    const result = await client.query(
      `INSERT INTO commerce_delivery_zone_areas
         (tenant_id, zone_id, country_code, coverage_level, state_id, lga_id, locality_id)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3, $4::uuid, $5::uuid, $6::uuid)
       RETURNING id, zone_id, country_code, coverage_level, state_id, lga_id, locality_id`,
      [zoneId, input.countryCode, input.coverageLevel, stateId, lgaId, localityId],
    );
    return result.rows[0];
  } catch (error) {
    commerceDatabaseError(error, "Delivery area request is not valid.");
  }
}

export async function createDeliverySlot(
  client: SessionQueryClient,
  zoneId: string,
  input: CommerceDeliverySlotInput,
) {
  const zone = await loadZone(client, zoneId);
  if (!zone) {
    throw new ApiException(404, "delivery_zone_not_found", "Delivery zone was not found.");
  }
  await requireDeliveryWrite(client, zone.storefront_id);
  try {
    const result = await client.query<DeliverySlotRow>(
      `INSERT INTO commerce_delivery_slots
         (tenant_id, zone_id, day_of_week, start_time, end_time, cutoff_minutes, capacity)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2, $3::time, $4::time, $5, $6)
       RETURNING id, zone_id, day_of_week, start_time, end_time, cutoff_minutes, capacity, status`,
      [
        zoneId,
        input.dayOfWeek,
        input.startTime,
        input.endTime,
        input.cutoffMinutes,
        input.capacity ?? null,
      ],
    );
    return result.rows[0];
  } catch (error) {
    commerceDatabaseError(error, "Delivery slot request is not valid.");
  }
}

export async function listCollectionPoints(client: SessionQueryClient) {
  const result = await client.query(
    `SELECT id, storefront_id, branch_id, location_id, name, address_line, instructions, status
       FROM commerce_collection_points
      ORDER BY name, id`,
  );
  return result.rows;
}

export async function createCollectionPoint(
  client: SessionQueryClient,
  input: CommerceCollectionPointInput,
) {
  const storefront = await client.query<{ business_id: string }>(
    "SELECT business_id FROM commerce_storefronts WHERE id = $1::uuid",
    [input.storefrontId],
  );
  if (!storefront.rows[0]) {
    throw new ApiException(404, "storefront_not_found", "Storefront was not found.");
  }
  await requireCommercePermission(
    client,
    "commerce.delivery.write",
    storefront.rows[0].business_id,
  );
  const actor = await currentActorId(client);
  try {
    const result = await client.query(
      `INSERT INTO commerce_collection_points
         (tenant_id, storefront_id, branch_id, location_id, name, address_line, instructions, created_by)
       VALUES (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7::uuid)
       RETURNING id, storefront_id, branch_id, location_id, name, address_line, instructions, status`,
      [
        input.storefrontId,
        input.branchId ?? null,
        input.locationId ?? null,
        input.name,
        input.addressLine,
        input.instructions ?? null,
        actor,
      ],
    );
    return result.rows[0];
  } catch (error) {
    commerceDatabaseError(error, "Collection point request is not valid.");
  }
}

export async function publicDeliveryOptions(
  client: SessionQueryClient,
  query: { stateId?: string; lgaId?: string; localityId?: string },
): Promise<CommercePublicDeliveryOptions> {
  const current = await loadPublishedStorefront(client);
  const [capabilities, zones, points] = await Promise.all([
    client.query<{ capability: string; enabled: boolean }>(
      `SELECT capability, enabled
         FROM commerce_storefront_capabilities
        WHERE storefront_id = $1::uuid
          AND tenant_id = bomi.current_tenant_id()
          AND capability IN ('delivery', 'collection')`,
      [current.id],
    ),
    client.query<DeliveryZoneRow>(
      `SELECT id, tenant_id, storefront_id, branch_id, name, status, currency_code,
              delivery_enabled, collection_enabled, delivery_fee_minor, minimum_order_minor,
              free_delivery_threshold_minor, lead_time_minutes, capacity_per_slot, metadata
         FROM commerce_delivery_zones
        WHERE storefront_id = $1::uuid
          AND tenant_id = bomi.current_tenant_id()
          AND status = 'active'
        ORDER BY name, id`,
      [current.id],
    ),
    client.query<{
      id: string;
      name: string;
      address_line: string;
      instructions: string | null;
    }>(
      `SELECT id, name, address_line, instructions
         FROM commerce_collection_points
        WHERE storefront_id = $1::uuid AND tenant_id = bomi.current_tenant_id() AND status = 'active'
        ORDER BY name`,
      [current.id],
    ),
  ]);
  const deliveryCapability =
    capabilities.rows.find((row) => row.capability === "delivery")?.enabled === true;
  const collectionCapability =
    capabilities.rows.find((row) => row.capability === "collection")?.enabled === true;
  const zoneIds = zones.rows.map((zone) => zone.id);
  const [areas, slots] = await Promise.all([
    zoneIds.length === 0
      ? Promise.resolve({
          rows: [] as Array<{
            zone_id: string;
            coverage_level: "state" | "lga" | "locality";
            state_id: string | null;
            lga_id: string | null;
            locality_id: string | null;
          }>,
        })
      : client.query<{
          zone_id: string;
          coverage_level: "state" | "lga" | "locality";
          state_id: string | null;
          lga_id: string | null;
          locality_id: string | null;
        }>(
          `SELECT area.zone_id, area.coverage_level,
                  COALESCE(area.state_id, lga.state_id) AS state_id,
                  COALESCE(area.lga_id, locality.lga_id) AS lga_id,
                  area.locality_id
             FROM commerce_delivery_zone_areas AS area
             LEFT JOIN geo_lgas AS lga ON lga.id = area.lga_id
             LEFT JOIN geo_localities AS locality ON locality.id = area.locality_id
            WHERE area.zone_id = ANY($1::uuid[])
              AND area.tenant_id = bomi.current_tenant_id()`,
          [zoneIds],
        ),
    zoneIds.length === 0
      ? Promise.resolve({ rows: [] as DeliverySlotRow[] })
      : client.query<DeliverySlotRow>(
          `SELECT id, zone_id, day_of_week, start_time, end_time, cutoff_minutes, capacity, status
             FROM commerce_delivery_slots
            WHERE zone_id = ANY($1::uuid[])
              AND tenant_id = bomi.current_tenant_id()
              AND status = 'active'
            ORDER BY day_of_week, start_time`,
          [zoneIds],
        ),
  ]);
  const areasByZone = new Map<string, CommercePublicDeliveryCoverageArea[]>();
  for (const area of areas.rows) {
    const list = areasByZone.get(area.zone_id) ?? [];
    list.push({
      coverageLevel: area.coverage_level,
      stateId: area.state_id,
      lgaId: area.lga_id,
      localityId: area.locality_id,
    });
    areasByZone.set(area.zone_id, list);
  }
  const slotsByZone = new Map<string, DeliverySlotRow[]>();
  for (const slot of slots.rows) {
    const list = slotsByZone.get(slot.zone_id) ?? [];
    list.push(slot);
    slotsByZone.set(slot.zone_id, list);
  }
  const activePoints: CommercePublicCollectionPoint[] = points.rows.map((point) => ({
    id: point.id,
    name: point.name,
    addressLine: point.address_line,
    instructions: point.instructions,
  }));
  const availability = computeStorefrontDeliveryAvailability({
    deliveryCapability,
    collectionCapability,
    zones: zones.rows.map((zone) => ({
      id: zone.id,
      deliveryEnabled: zone.delivery_enabled,
      collectionEnabled: zone.collection_enabled,
    })),
    areasByZone,
    slotCountByZone: new Map(
      zoneIds.map((zoneId) => [zoneId, slotsByZone.get(zoneId)?.length ?? 0] as const),
    ),
    activeCollectionPoints: activePoints,
  });
  const publicCollectionPoints = availability.collection.available ? activePoints : [];
  const hasAddress = Boolean(query.stateId || query.lgaId || query.localityId);
  return {
    storefrontId: current.id,
    timeZone: current.time_zone,
    capabilities: { delivery: deliveryCapability, collection: collectionCapability },
    delivery: availability.delivery,
    collection: {
      ...availability.collection,
      points: publicCollectionPoints,
    },
    zones: zones.rows
      .map((zone) => {
        const zoneState = availability.zones[zone.id]!;
        const zoneAreas = areasByZone.get(zone.id) ?? [];
        const zoneSlots = slotsByZone.get(zone.id) ?? [];
        return {
          id: zone.id,
          name: zone.name,
          currencyCode: zone.currency_code.trim(),
          deliveryEnabled: zoneState.deliveryEnabled,
          deliveryAvailable: zoneState.deliveryAvailable,
          coverageConfigured: zoneState.coverageConfigured,
          hasActiveSlots: zoneState.hasActiveSlots,
          collectionEnabled: zoneState.collectionEnabled,
          deliveryFeeMinor: numberOrZero(zone.delivery_fee_minor),
          minimumOrderMinor: numberOrZero(zone.minimum_order_minor),
          freeDeliveryThresholdMinor:
            zone.free_delivery_threshold_minor === null
              ? null
              : numberOrZero(zone.free_delivery_threshold_minor),
          leadTimeMinutes: numberOrZero(zone.lead_time_minutes),
          capacityPerSlot: zone.capacity_per_slot,
          coverageAreas: zoneAreas,
          slots: zoneSlots.map((slot) => ({
            id: slot.id,
            dayOfWeek: slot.day_of_week,
            startTime: slot.start_time,
            endTime: slot.end_time,
            cutoffMinutes: slot.cutoff_minutes,
            capacity: slot.capacity,
          })),
          collectionPoints: zoneState.collectionEnabled ? publicCollectionPoints : [],
        };
      })
      .filter((zone) => !hasAddress || zoneMatchesAddress(zone.coverageAreas, query)),
  };
}

export async function zoneHasActiveDeliverySlot(
  client: SessionQueryClient,
  zoneId: string,
): Promise<boolean> {
  const result = await client.query<{ count: string }>(
    `SELECT count(*)::text AS count
       FROM commerce_delivery_slots
      WHERE zone_id = $1::uuid
        AND tenant_id = bomi.current_tenant_id()
        AND status = 'active'`,
    [zoneId],
  );
  return Number.parseInt(result.rows[0]?.count ?? "0", 10) > 0;
}

export async function loadDeliveryZoneForStorefront(
  client: SessionQueryClient,
  storefrontId: string,
  zoneId: string,
): Promise<DeliveryZoneRow> {
  const zone = await loadZone(client, zoneId);
  if (!zone || zone.storefront_id !== storefrontId || zone.status !== "active") {
    throw new ApiException(404, "delivery_zone_not_found", "Delivery zone was not found.");
  }
  return zone;
}

export async function resolveDeliveryZone(
  client: SessionQueryClient,
  storefrontId: string,
  address: CommerceAddressInput,
  requestedZoneId?: string,
): Promise<DeliveryZoneRow> {
  if (requestedZoneId) {
    const zone = await loadZone(client, requestedZoneId);
    if (
      !zone ||
      zone.storefront_id !== storefrontId ||
      zone.status !== "active" ||
      !zone.delivery_enabled ||
      !(await zoneCoversAddress(client, zone.id, address))
    ) {
      throw new ApiException(
        409,
        "delivery_unavailable",
        "Delivery is not available for this address.",
      );
    }
    return zone;
  }
  const matches = await client.query<DeliveryZoneRow & { coverage_rank: number }>(
    `SELECT zone.id, zone.tenant_id, zone.storefront_id, zone.branch_id, zone.name, zone.status,
            zone.currency_code, zone.delivery_enabled, zone.collection_enabled,
            zone.delivery_fee_minor, zone.minimum_order_minor, zone.free_delivery_threshold_minor,
            zone.lead_time_minutes, zone.capacity_per_slot, zone.metadata,
            MIN(CASE area.coverage_level WHEN 'locality' THEN 0 WHEN 'lga' THEN 1 ELSE 2 END) AS coverage_rank
       FROM commerce_delivery_zones AS zone
       JOIN commerce_delivery_zone_areas AS area
         ON area.zone_id = zone.id
        AND area.tenant_id = zone.tenant_id
      WHERE zone.storefront_id = $1::uuid
        AND zone.tenant_id = bomi.current_tenant_id()
        AND zone.status = 'active'
        AND zone.delivery_enabled
        AND (
          (area.coverage_level = 'locality' AND $2::uuid IS NOT NULL AND area.locality_id = $2::uuid)
          OR (area.coverage_level = 'lga' AND $3::uuid IS NOT NULL AND area.lga_id = $3::uuid)
          OR (area.coverage_level = 'state' AND $4::uuid IS NOT NULL AND area.state_id = $4::uuid)
        )
      GROUP BY zone.id
      ORDER BY coverage_rank, zone.delivery_fee_minor, zone.id
      LIMIT 1`,
    [storefrontId, address.localityId ?? null, address.lgaId ?? null, address.stateId],
  );
  const zone = matches.rows[0];
  if (!zone) {
    throw new ApiException(
      409,
      "delivery_unavailable",
      "Delivery is not available for this address.",
    );
  }
  return zone;
}

export async function resolveCollectionPoint(
  client: SessionQueryClient,
  storefrontId: string,
  collectionPointId?: string,
): Promise<{ id: string; name: string }> {
  if (collectionPointId) {
    const point = await client.query<{ id: string; name: string }>(
      `SELECT id, name FROM commerce_collection_points
        WHERE id = $1::uuid
          AND storefront_id = $2::uuid
          AND tenant_id = bomi.current_tenant_id()
          AND status = 'active'`,
      [collectionPointId, storefrontId],
    );
    if (!point.rows[0]) {
      throw new ApiException(409, "collection_unavailable", "Collection point is not available.");
    }
    return point.rows[0];
  }
  const point = await client.query<{ id: string; name: string }>(
    `SELECT id, name FROM commerce_collection_points
      WHERE storefront_id = $1::uuid AND tenant_id = bomi.current_tenant_id() AND status = 'active'
      ORDER BY name LIMIT 1`,
    [storefrontId],
  );
  if (!point.rows[0]) {
    throw new ApiException(409, "collection_unavailable", "Collection is not configured.");
  }
  return point.rows[0];
}

export async function loadSlot(
  client: SessionQueryClient,
  slotId: string,
): Promise<DeliverySlotRow | null> {
  const result = await client.query<DeliverySlotRow>(
    `SELECT id, zone_id, day_of_week, start_time, end_time, cutoff_minutes, capacity, status
       FROM commerce_delivery_slots
      WHERE id = $1::uuid`,
    [slotId],
  );
  return result.rows[0] ?? null;
}

export async function assertSlotAvailable(
  client: SessionQueryClient,
  input: {
    zone: DeliveryZoneRow;
    slot: DeliverySlotRow;
    requestedFor: Date;
    now: Date;
    timeZone: string;
  },
): Promise<void> {
  if (input.slot.zone_id !== input.zone.id || input.slot.status !== "active") {
    throw new ApiException(409, "slot_unavailable", "The delivery slot is not available.");
  }
  const window = validateSlotWindow({
    requestedFor: input.requestedFor,
    now: input.now,
    timeZone: input.timeZone,
    slot: {
      dayOfWeek: input.slot.day_of_week,
      startTime: input.slot.start_time,
      endTime: input.slot.end_time,
      cutoffMinutes: input.slot.cutoff_minutes,
    },
    leadTimeMinutes: numberOrZero(input.zone.lead_time_minutes),
  });
  if (!window.ok) {
    throw new ApiException(
      409,
      window.reason === "slot_cutoff_passed" ? "slot_unavailable" : "slot_unavailable",
      "The requested delivery slot is not available.",
    );
  }
  const capacity = input.slot.capacity ?? input.zone.capacity_per_slot;
  if (capacity !== null) {
    const date = zonedParts(input.requestedFor, input.timeZone);
    const dateKey = `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
      `commerce-slot:${input.slot.id}:${dateKey}`,
    ]);
    const count = await client.query<{ count: string }>(
      `SELECT count(*)::text AS count
         FROM commerce_orders
        WHERE delivery_slot_id = $1::uuid
          AND storefront_id = $2::uuid
          AND status NOT IN ('cancelled', 'rejected')
          AND (requested_for AT TIME ZONE $3)::date = $4::date`,
      [input.slot.id, input.zone.storefront_id, input.timeZone, dateKey],
    );
    if (Number.parseInt(count.rows[0]?.count ?? "0", 10) >= capacity) {
      throw new ApiException(409, "slot_full", "The requested delivery slot is full.");
    }
  }
}

async function zoneCoversAddress(
  client: SessionQueryClient,
  zoneId: string,
  address: CommerceAddressInput,
): Promise<boolean> {
  const result = await client.query<{ covered: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM commerce_delivery_zone_areas AS area
        WHERE area.zone_id = $1::uuid
          AND (
            (area.coverage_level = 'locality' AND $2::uuid IS NOT NULL AND area.locality_id = $2::uuid)
            OR (area.coverage_level = 'lga' AND $3::uuid IS NOT NULL AND area.lga_id = $3::uuid)
            OR (area.coverage_level = 'state' AND $4::uuid IS NOT NULL AND area.state_id = $4::uuid)
          )
     ) AS covered`,
    [zoneId, address.localityId ?? null, address.lgaId ?? null, address.stateId],
  );
  return result.rows[0]?.covered === true;
}

async function loadZone(
  client: SessionQueryClient,
  zoneId: string,
): Promise<DeliveryZoneRow | null> {
  const result = await client.query<DeliveryZoneRow>(
    `SELECT id, tenant_id, storefront_id, branch_id, name, status, currency_code,
            delivery_enabled, collection_enabled, delivery_fee_minor, minimum_order_minor,
            free_delivery_threshold_minor, lead_time_minutes, capacity_per_slot, metadata
       FROM commerce_delivery_zones
      WHERE id = $1::uuid`,
    [zoneId],
  );
  return result.rows[0] ?? null;
}

async function requireDeliveryWrite(
  client: SessionQueryClient,
  storefrontId: string,
): Promise<void> {
  const storefront = await client.query<{ business_id: string }>(
    "SELECT business_id FROM commerce_storefronts WHERE id = $1::uuid",
    [storefrontId],
  );
  if (!storefront.rows[0]) {
    throw new ApiException(404, "storefront_not_found", "Storefront was not found.");
  }
  await requireCommercePermission(
    client,
    "commerce.delivery.write",
    storefront.rows[0].business_id,
  );
}
