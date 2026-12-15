import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import type { CommercePublicQuoteCreateInput } from "@bomi/validation";
import type { CommerceQuoteLine, CommerceQuoteResult } from "@bomi/contracts";
import {
  calculateDeliveryFee,
  calculateSubtotal,
  calculateTotals,
  requestFingerprint,
} from "./pricing";
import { priceRequestedItems, type PricedItem } from "./catalogue";
import {
  assertSlotAvailable,
  loadDeliveryZoneForStorefront,
  loadSlot,
  resolveCollectionPoint,
  resolveDeliveryZone,
  zoneHasActiveDeliverySlot,
} from "./delivery";
import { numberOrZero, recordAudit } from "./commerce-common";

export interface CheckoutStorefront {
  [key: string]: unknown;
  id: string;
  business_id: string;
  branch_id: string | null;
  default_currency: string;
  time_zone: string;
  capabilities: {
    catalogue: boolean;
    guest_checkout: boolean;
    delivery: boolean;
    collection: boolean;
  };
}

export async function loadCheckoutStorefront(
  client: SessionQueryClient,
): Promise<CheckoutStorefront> {
  const result = await client.query<
    CheckoutStorefront & { status: string; publication_state: string }
  >(
    `SELECT id, business_id, branch_id, default_currency, time_zone, status, publication_state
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
  const capabilities = await client.query<{ capability: string; enabled: boolean }>(
    `SELECT capability, enabled FROM commerce_storefront_capabilities
      WHERE storefront_id = $1::uuid
        AND tenant_id = bomi.current_tenant_id()
        AND capability IN ('catalogue', 'guest_checkout', 'delivery', 'collection')`,
    [storefront.id],
  );
  const enabled = new Map(capabilities.rows.map((row) => [row.capability, row.enabled] as const));
  if (enabled.get("catalogue") !== true) {
    throw new ApiException(409, "capability_not_enabled", "Catalogue is not enabled.");
  }
  if (enabled.get("guest_checkout") !== true) {
    throw new ApiException(409, "capability_not_enabled", "Guest checkout is not enabled.");
  }
  return {
    ...storefront,
    capabilities: {
      catalogue: true,
      guest_checkout: true,
      delivery: enabled.get("delivery") === true,
      collection: enabled.get("collection") === true,
    },
  };
}

export interface QuoteContext {
  ip: string;
  userAgent: string | null;
}

export async function createQuote(
  client: SessionQueryClient,
  input: CommercePublicQuoteCreateInput,
  context: QuoteContext,
): Promise<CommerceQuoteResult> {
  const storefront = await loadCheckoutStorefront(client);
  const priced = await priceRequestedItems(
    client,
    storefront.id,
    input.items.map((item) => ({
      productId: item.productId,
      variantId: item.variantId,
      quantity: item.quantity,
    })),
  );
  const subtotalMinor = calculateSubtotal(priced.lines);
  const now = new Date();
  const requestedFor = input.requestedFor ? new Date(input.requestedFor) : null;
  if (input.requestedFor && Number.isNaN(requestedFor?.getTime())) {
    throw new ApiException(400, "validation_failed", "requestedFor is not a valid date.");
  }
  if (input.fulfilment.slotId && !requestedFor) {
    throw new ApiException(400, "validation_failed", "A requested time is required with a slot.");
  }

  let deliveryZoneId: string | null = null;
  let deliverySlotId: string | null = null;
  let collectionPointId: string | null = null;
  let deliveryFeeMinor = 0;
  let timeZone = storefront.time_zone;

  if (input.fulfilment.method === "delivery") {
    if (!storefront.capabilities.delivery) {
      throw new ApiException(
        409,
        "delivery_unavailable",
        "Delivery is not available for this storefront.",
      );
    }
    const address = input.fulfilment.address;
    if (!address) {
      throw new ApiException(400, "validation_failed", "A delivery address is required.");
    }
    const zone = await resolveDeliveryZone(client, storefront.id, address, input.fulfilment.zoneId);
    if (!(await zoneHasActiveDeliverySlot(client, zone.id))) {
      throw new ApiException(409, "slot_unavailable", "No delivery slots are currently available.");
    }
    deliveryZoneId = zone.id;
    timeZone = storefront.time_zone;
    const fee = calculateDeliveryFee({
      subtotalMinor,
      deliveryFeeMinor: numberOrZero(zone.delivery_fee_minor),
      minimumOrderMinor: numberOrZero(zone.minimum_order_minor),
      freeDeliveryThresholdMinor:
        zone.free_delivery_threshold_minor === null
          ? null
          : numberOrZero(zone.free_delivery_threshold_minor),
    });
    if (!fee.ok) {
      throw new ApiException(
        409,
        "minimum_order_not_met",
        "The order does not meet the delivery minimum.",
      );
    }
    deliveryFeeMinor = fee.feeMinor;
    if (input.fulfilment.slotId) {
      const slot = await loadSlot(client, input.fulfilment.slotId);
      if (!slot || !requestedFor) {
        throw new ApiException(409, "slot_unavailable", "The delivery slot is not available.");
      }
      await assertSlotAvailable(client, {
        zone,
        slot,
        requestedFor,
        now,
        timeZone,
      });
      deliverySlotId = slot.id;
    } else if (requestedFor) {
      if (requestedFor.getTime() < now.getTime() + numberOrZero(zone.lead_time_minutes) * 60_000) {
        throw new ApiException(409, "slot_unavailable", "The requested time is not available.");
      }
    }
  } else {
    if (!storefront.capabilities.collection) {
      throw new ApiException(
        409,
        "collection_unavailable",
        "Collection is not available for this storefront.",
      );
    }
    let zone = null;
    if (input.fulfilment.zoneId) {
      zone = await loadDeliveryZoneForStorefront(client, storefront.id, input.fulfilment.zoneId);
      if (!zone.collection_enabled) {
        throw new ApiException(409, "collection_unavailable", "Collection is not enabled.");
      }
      deliveryZoneId = zone.id;
    }
    const point = await resolveCollectionPoint(
      client,
      storefront.id,
      input.fulfilment.collectionPointId,
    );
    collectionPointId = point.id;
    if (zone) {
      const minimum = numberOrZero(zone.minimum_order_minor);
      if (subtotalMinor < minimum) {
        throw new ApiException(
          409,
          "minimum_order_not_met",
          "The order does not meet the minimum.",
        );
      }
    }
  }

  const totals = calculateTotals({ subtotalMinor, deliveryFeeMinor });
  const ttlInput = Number.parseInt(process.env.STOREFRONT_QUOTE_TTL_MINUTES ?? "30", 10);
  const ttlMinutes = Number.isFinite(ttlInput) && ttlInput >= 5 && ttlInput <= 120 ? ttlInput : 30;
  const expiresAt = new Date(Date.now() + ttlMinutes * 60_000);

  const inserted = await client.query<{ id: string }>(
    `INSERT INTO commerce_quotes
       (tenant_id, storefront_id, business_id, status, currency_code, subtotal_minor,
        delivery_fee_minor, discount_minor, tax_minor, total_minor, fulfilment_method,
        delivery_zone_id, delivery_slot_id, collection_point_id, delivery_address,
        requested_for, time_zone, request_fingerprint, expires_at)
     VALUES
       (bomi.current_tenant_id(), $1::uuid, $2::uuid, 'open', $3, $4, $5, $6, $7, $8, $9,
        $10::uuid, $11::uuid, $12::uuid, $13::jsonb, $14::timestamptz, $15, $16, $17::timestamptz)
     RETURNING id`,
    [
      storefront.id,
      storefront.business_id,
      priced.currencyCode,
      totals.subtotalMinor,
      totals.deliveryFeeMinor,
      totals.discountMinor,
      totals.taxMinor,
      totals.totalMinor,
      input.fulfilment.method,
      deliveryZoneId,
      deliverySlotId,
      collectionPointId,
      input.fulfilment.address ? JSON.stringify(input.fulfilment.address) : null,
      requestedFor?.toISOString() ?? null,
      timeZone,
      requestFingerprint(input),
      expiresAt.toISOString(),
    ],
  );
  const quoteId = inserted.rows[0].id;
  await insertQuoteLines(client, quoteId, priced.lines);
  await recordAudit(client, {
    action: "commerce.quote_created",
    objectType: "commerce_quote",
    objectId: quoteId,
    payload: {
      storefrontId: storefront.id,
      totalMinor: totals.totalMinor,
      source: "storefront",
      ip: context.ip,
    },
  });

  return {
    id: quoteId,
    storefrontId: storefront.id,
    status: "open",
    currencyCode: priced.currencyCode,
    subtotalMinor: totals.subtotalMinor,
    deliveryFeeMinor: totals.deliveryFeeMinor,
    discountMinor: totals.discountMinor,
    taxMinor: totals.taxMinor,
    totalMinor: totals.totalMinor,
    fulfilmentMethod: input.fulfilment.method,
    deliveryZoneId,
    deliverySlotId,
    collectionPointId,
    requestedFor: requestedFor?.toISOString() ?? null,
    expiresAt: expiresAt.toISOString(),
    lines: priced.lines.map(toQuoteLine),
  };
}

export async function replaceQuoteLines(
  client: SessionQueryClient,
  quoteId: string,
  lines: readonly PricedItem[],
): Promise<void> {
  await insertQuoteLines(client, quoteId, lines);
}

async function insertQuoteLines(
  client: SessionQueryClient,
  quoteId: string,
  lines: readonly PricedItem[],
): Promise<void> {
  let position = 0;
  for (const line of lines) {
    await client.query(
      `INSERT INTO commerce_quote_lines
         (tenant_id, quote_id, product_id, variant_id, quantity, unit_price_minor,
          line_total_minor, product_name, variant_name, option_values, position)
       VALUES
         (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9::jsonb, $10)`,
      [
        quoteId,
        line.productId,
        line.variantId,
        line.quantity,
        line.unitPriceMinor,
        line.unitPriceMinor * line.quantity,
        line.productName,
        line.variantName,
        JSON.stringify(line.optionValues),
        position,
      ],
    );
    position += 1;
  }
}

function toQuoteLine(line: PricedItem): CommerceQuoteLine {
  return {
    productId: line.productId,
    variantId: line.variantId,
    quantity: line.quantity,
    unitPriceMinor: line.unitPriceMinor,
    lineTotalMinor: line.unitPriceMinor * line.quantity,
    productName: line.productName,
    variantName: line.variantName,
    optionValues: line.optionValues,
  };
}
