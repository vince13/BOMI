import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  commerceOrderTransitionAllowed,
  type CommerceOrderResult,
  type CommerceOrderStatus,
} from "@bomi/contracts";
import type {
  CommerceOperatorOrderQuery,
  CommerceOrderStatusUpdateInput,
  CommercePublicOrderCreateInput,
} from "@bomi/validation";
import {
  constantTimeEqualHex,
  generateGuestAccessToken,
  generateOrderReference,
  hashToken,
} from "../../../infrastructure/storefront/credential-crypto";
import {
  calculateDeliveryFee,
  calculateSubtotal,
  calculateTotals,
  quotePricesMatch,
  requestFingerprint,
} from "./pricing";
import { priceRequestedItems, type PricedItem } from "./catalogue";
import { assertSlotAvailable, loadDeliveryZoneForStorefront, loadSlot } from "./delivery";
import { findOrCreateGuestCustomer, recordConsents, requirePrivacyConsent } from "./customers";
import { loadCheckoutStorefront, type QuoteContext } from "./quotes";
import {
  currentActorId,
  iso,
  isoRequired,
  numberOrZero,
  objectOrEmpty,
  recordAudit,
  requireCommercePermission,
} from "./commerce-common";

interface QuoteRow {
  [key: string]: unknown;
  id: string;
  storefront_id: string;
  business_id: string;
  status: string;
  currency_code: string;
  subtotal_minor: number;
  delivery_fee_minor: number;
  discount_minor: number;
  tax_minor: number;
  total_minor: number;
  fulfilment_method: "delivery" | "collection";
  delivery_zone_id: string | null;
  delivery_slot_id: string | null;
  collection_point_id: string | null;
  delivery_address: unknown;
  requested_for: unknown;
  time_zone: string;
  expires_at: unknown;
}

interface QuoteLineRow {
  [key: string]: unknown;
  product_id: string;
  variant_id: string;
  quantity: number;
  unit_price_minor: number;
  line_total_minor: number;
  product_name: string;
  variant_name: string;
  option_values: unknown;
}

interface OrderRow {
  [key: string]: unknown;
  id: string;
  storefront_id: string;
  business_id: string;
  branch_id: string | null;
  customer_id: string;
  quote_id: string | null;
  public_reference: string;
  status: CommerceOrderStatus;
  payment_status: string;
  currency_code: string;
  subtotal_minor: number;
  delivery_fee_minor: number;
  discount_minor: number;
  tax_minor: number;
  total_minor: number;
  fulfilment_method: "delivery" | "collection";
  delivery_zone_id: string | null;
  delivery_slot_id: string | null;
  collection_point_id: string | null;
  delivery_address: unknown;
  requested_for: unknown;
  time_zone: string;
  contact_name: string;
  contact_email: string | null;
  contact_phone: string | null;
  guest_access_token_hash: string;
  guest_access_token_expires_at: unknown;
  idempotency_key: string | null;
  request_fingerprint: string;
  placed_at: unknown;
  cancelled_at: unknown;
  created_at: unknown;
  updated_at: unknown;
}

interface OrderLineRow {
  [key: string]: unknown;
  product_id: string;
  variant_id: string;
  sku: string;
  quantity: number;
  unit_price_minor: number;
  line_total_minor: number;
  product_name: string;
  variant_name: string;
  option_values: unknown;
}

const ORDER_SELECT = `
  SELECT id, storefront_id, business_id, branch_id, customer_id, quote_id,
         public_reference, status, payment_status, currency_code, subtotal_minor,
         delivery_fee_minor, discount_minor, tax_minor, total_minor, fulfilment_method,
         delivery_zone_id, delivery_slot_id, collection_point_id, delivery_address,
         requested_for, time_zone, contact_name, contact_email, contact_phone,
         guest_access_token_hash, guest_access_token_expires_at, idempotency_key,
         request_fingerprint, placed_at, cancelled_at, created_at, updated_at
    FROM commerce_orders
`;

export interface OrderView extends CommerceOrderResult {
  storefrontId: string;
  businessId: string;
  customerId: string;
  contactName: string;
  contactEmail: string | null;
  contactPhone: string | null;
  deliveryAddress: Record<string, unknown> | null;
  deliveryZoneId: string | null;
  deliverySlotId: string | null;
  collectionPointId: string | null;
  timeZone: string;
  cancelledAt: string | null;
  events?: Array<{ eventType: string; actorType: string; occurredAt: string }>;
}

export async function createOrder(
  client: SessionQueryClient,
  input: CommercePublicOrderCreateInput,
  context: QuoteContext & { idempotencyKey: string },
): Promise<OrderView> {
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(context.idempotencyKey)) {
    throw new ApiException(
      400,
      "validation_failed",
      "An Idempotency-Key header of 8-128 safe characters is required.",
    );
  }
  const storefront = await loadCheckoutStorefront(client);
  const fingerprint = requestFingerprint({
    quoteId: input.quoteId,
    customer: input.customer,
    consents: input.consents,
  });

  const existing = await client.query<OrderRow>(
    `${ORDER_SELECT} WHERE storefront_id = $1::uuid AND idempotency_key = $2 LIMIT 1`,
    [storefront.id, context.idempotencyKey],
  );
  if (existing.rows[0]) {
    const order = existing.rows[0];
    if (order.request_fingerprint !== fingerprint) {
      throw new ApiException(
        409,
        "idempotency_conflict",
        "This idempotency key was already used with a different request.",
      );
    }
    return loadOrderView(client, order, true);
  }

  const quote = await loadQuote(client, input.quoteId, storefront.id);
  if (!quote) {
    throw new ApiException(404, "quote_not_found", "Quote was not found or has expired.");
  }
  if (quote.status !== "open") {
    throw new ApiException(409, "quote_expired", "Quote is no longer open.");
  }
  if (new Date(String(quote.expires_at)).getTime() <= Date.now()) {
    throw new ApiException(409, "quote_expired", "Quote has expired.");
  }
  const quoteLines = await loadQuoteLines(client, quote.id);
  if (quoteLines.length === 0) {
    throw new ApiException(409, "quote_expired", "Quote has no lines.");
  }

  const priced = await priceRequestedItems(
    client,
    storefront.id,
    quoteLines.map((line) => ({
      productId: line.product_id,
      variantId: line.variant_id,
      quantity: line.quantity,
    })),
  );
  if (priced.currencyCode.trim() !== quote.currency_code.trim()) {
    throw new ApiException(409, "quote_changed", "Prices changed. Request a new quote.");
  }
  const matches = quotePricesMatch(
    quoteLines.map((line) => ({
      variantId: line.variant_id,
      quantity: line.quantity,
      unitPriceMinor: line.unit_price_minor,
    })),
    priced.lines.map((line) => ({
      variantId: line.variantId,
      quantity: line.quantity,
      unitPriceMinor: line.unitPriceMinor,
    })),
  );
  if (!matches) {
    throw new ApiException(409, "quote_changed", "Prices changed. Request a new quote.");
  }

  const subtotalMinor = calculateSubtotal(priced.lines);
  const now = new Date();
  let deliveryFeeMinor = 0;
  if (quote.fulfilment_method === "delivery") {
    if (!quote.delivery_zone_id) {
      throw new ApiException(409, "quote_changed", "The delivery zone is no longer available.");
    }
    const zone = await loadDeliveryZoneForStorefront(client, storefront.id, quote.delivery_zone_id);
    if (!zone.delivery_enabled) {
      throw new ApiException(409, "quote_changed", "Delivery is no longer available.");
    }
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
        "The order no longer meets the delivery minimum.",
      );
    }
    deliveryFeeMinor = fee.feeMinor;
    if (quote.delivery_slot_id) {
      const slot = await loadSlot(client, quote.delivery_slot_id);
      if (!slot || !quote.requested_for) {
        throw new ApiException(
          409,
          "slot_unavailable",
          "The delivery slot is no longer available.",
        );
      }
      await assertSlotAvailable(client, {
        zone,
        slot,
        requestedFor: new Date(String(quote.requested_for)),
        now,
        timeZone: quote.time_zone,
      });
    }
  } else if (quote.delivery_zone_id) {
    const zone = await loadDeliveryZoneForStorefront(client, storefront.id, quote.delivery_zone_id);
    if (!zone.collection_enabled) {
      throw new ApiException(409, "collection_unavailable", "Collection is no longer available.");
    }
  }
  const totals = calculateTotals({
    subtotalMinor,
    deliveryFeeMinor,
    discountMinor: quote.discount_minor,
    taxMinor: quote.tax_minor,
  });
  if (totals.totalMinor !== quote.total_minor) {
    throw new ApiException(409, "quote_changed", "The quote total changed. Request a new quote.");
  }

  await requirePrivacyConsent(client, {
    businessId: quote.business_id,
    consents: input.consents,
  });
  const customer = await findOrCreateGuestCustomer(client, {
    storefrontId: storefront.id,
    fullName: input.customer.fullName,
    email: input.customer.email,
    phone: input.customer.phone,
  });
  await recordConsents(client, {
    customerId: customer.id,
    storefrontId: storefront.id,
    businessId: quote.business_id,
    consents: input.consents,
    evidence: {
      source: "storefront",
      quoteId: quote.id,
      ip: context.ip,
      userAgent: context.userAgent,
      requestFingerprint: fingerprint,
    },
  });

  const guestToken = generateGuestAccessToken();
  const tokenDaysInput = Number.parseInt(process.env.STOREFRONT_GUEST_TOKEN_DAYS ?? "30", 10);
  const tokenDays =
    Number.isFinite(tokenDaysInput) && tokenDaysInput >= 1 && tokenDaysInput <= 365
      ? tokenDaysInput
      : 30;
  const tokenExpiresAt = new Date(Date.now() + tokenDays * 86_400_000);
  const reference = generateOrderReference();

  let order: OrderRow | null = null;
  try {
    const inserted = await client.query<OrderRow>(
      `INSERT INTO commerce_orders
         (tenant_id, storefront_id, business_id, branch_id, customer_id, quote_id,
          public_reference, status, payment_status, currency_code, subtotal_minor,
          delivery_fee_minor, discount_minor, tax_minor, total_minor, fulfilment_method,
          delivery_zone_id, delivery_slot_id, collection_point_id, delivery_address,
          requested_for, time_zone, contact_name, contact_email, contact_phone,
          guest_access_token_hash, guest_access_token_expires_at, idempotency_key, request_fingerprint)
       VALUES
         (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid,
          $6, 'pending', 'not_required', $7, $8, $9, $10, $11, $12, $13,
          $14::uuid, $15::uuid, $16::uuid, $17::jsonb, $18::timestamptz, $19,
          $20, $21, $22, $23, $24::timestamptz, $25, $26)
       RETURNING *`,
      [
        storefront.id,
        quote.business_id,
        storefront.branch_id,
        customer.id,
        quote.id,
        reference,
        priced.currencyCode,
        totals.subtotalMinor,
        totals.deliveryFeeMinor,
        totals.discountMinor,
        totals.taxMinor,
        totals.totalMinor,
        quote.fulfilment_method,
        quote.delivery_zone_id,
        quote.delivery_slot_id,
        quote.collection_point_id,
        quote.delivery_address ? JSON.stringify(quote.delivery_address) : null,
        quote.requested_for ? new Date(String(quote.requested_for)).toISOString() : null,
        quote.time_zone,
        input.customer.fullName,
        input.customer.email ?? null,
        input.customer.phone ?? null,
        hashToken(guestToken),
        tokenExpiresAt.toISOString(),
        context.idempotencyKey,
        fingerprint,
      ],
    );
    order = inserted.rows[0];
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (code === "23505") {
      throw new ApiException(
        409,
        "idempotency_conflict",
        "This idempotency key was already used. Retry the original request or request a new quote.",
      );
    }
    throw error;
  }
  if (!order) {
    throw new ApiException(409, "order_conflict", "Order could not be created.");
  }
  await insertOrderLines(client, order.id, priced.lines);
  await client.query(
    `INSERT INTO commerce_order_events (tenant_id, order_id, event_type, actor_type, actor_id, payload)
     VALUES (bomi.current_tenant_id(), $1::uuid, 'order_placed', 'customer', $2::uuid, $3::jsonb)`,
    [order.id, customer.id, JSON.stringify({ source: "storefront", quoteId: quote.id })],
  );
  const conversion = await client.query<{ converted: boolean }>(
    "SELECT bomi.storefront_convert_quote($1::uuid) AS converted",
    [quote.id],
  );
  if (conversion.rows[0]?.converted !== true) {
    throw new ApiException(409, "quote_expired", "Quote was already used by another order.");
  }
  await recordAudit(client, {
    action: "commerce.order_placed",
    objectType: "commerce_order",
    objectId: order.id,
    payload: {
      storefrontId: storefront.id,
      reference,
      totalMinor: totals.totalMinor,
      source: "storefront",
    },
  });
  const view = await loadOrderView(client, order, false);
  return {
    ...view,
    guestAccessToken: guestToken,
    guestAccessTokenExpiresAt: tokenExpiresAt.toISOString(),
  };
}

export async function getGuestOrder(
  client: SessionQueryClient,
  reference: string,
  token: string | undefined,
): Promise<OrderView> {
  if (!token || token.length < 16) {
    throw new ApiException(404, "order_not_found", "Order was not found.");
  }
  const result = await client.query<OrderRow>(
    `${ORDER_SELECT} WHERE storefront_id = bomi.current_storefront_id() AND public_reference = $1 LIMIT 1`,
    [reference],
  );
  const order = result.rows[0];
  if (!order) {
    throw new ApiException(404, "order_not_found", "Order was not found.");
  }
  if (
    !constantTimeEqualHex(hashToken(token), order.guest_access_token_hash) ||
    new Date(String(order.guest_access_token_expires_at)).getTime() <= Date.now()
  ) {
    throw new ApiException(404, "order_not_found", "Order was not found.");
  }
  return loadOrderView(client, order, false);
}

export async function listOrders(
  client: SessionQueryClient,
  query: CommerceOperatorOrderQuery,
): Promise<OrderView[]> {
  const params: unknown[] = [];
  let filter = "";
  if (query.status) {
    params.push(query.status);
    filter = `WHERE status = $${params.length}`;
  }
  params.push(query.limit);
  const limitParam = params.length;
  params.push(query.offset);
  const offsetParam = params.length;
  const result = await client.query<OrderRow>(
    `${ORDER_SELECT} ${filter}
     ORDER BY placed_at DESC, id
     LIMIT $${limitParam} OFFSET $${offsetParam}`,
    params,
  );
  return Promise.all(result.rows.map((row) => loadOrderView(client, row, false)));
}

export async function getOrder(client: SessionQueryClient, orderId: string): Promise<OrderView> {
  const result = await client.query<OrderRow>(`${ORDER_SELECT} WHERE id = $1::uuid`, [orderId]);
  const order = result.rows[0];
  if (!order) {
    throw new ApiException(404, "order_not_found", "Order was not found.");
  }
  const view = await loadOrderView(client, order, false);
  const events = await client.query<{
    event_type: string;
    actor_type: string;
    occurred_at: unknown;
  }>(
    `SELECT event_type, actor_type, occurred_at FROM commerce_order_events
      WHERE order_id = $1::uuid ORDER BY occurred_at, id`,
    [orderId],
  );
  return {
    ...view,
    events: events.rows.map((event) => ({
      eventType: event.event_type,
      actorType: event.actor_type,
      occurredAt: isoRequired(event.occurred_at),
    })),
  };
}

export async function updateOrderStatus(
  client: SessionQueryClient,
  orderId: string,
  input: CommerceOrderStatusUpdateInput,
): Promise<OrderView> {
  const result = await client.query<OrderRow>(`${ORDER_SELECT} WHERE id = $1::uuid`, [orderId]);
  const order = result.rows[0];
  if (!order) {
    throw new ApiException(404, "order_not_found", "Order was not found.");
  }
  await requireCommercePermission(client, "commerce.order.manage", order.business_id);
  if (!commerceOrderTransitionAllowed(order.status, input.status)) {
    throw new ApiException(
      409,
      "order_status_not_allowed",
      `Order cannot move from ${order.status} to ${input.status}.`,
    );
  }
  if (input.status === "out_for_delivery" && order.fulfilment_method !== "delivery") {
    throw new ApiException(
      409,
      "order_status_not_allowed",
      "Only delivery orders can be marked out for delivery.",
    );
  }
  if (
    input.status === "completed" &&
    order.fulfilment_method === "delivery" &&
    order.status !== "out_for_delivery"
  ) {
    throw new ApiException(
      409,
      "order_status_not_allowed",
      "A delivery order must be out for delivery before it is completed.",
    );
  }
  const actor = await currentActorId(client);
  await client.query(
    `UPDATE commerce_orders
        SET status = $2,
            cancelled_at = CASE WHEN $2 = 'cancelled' THEN now() ELSE cancelled_at END,
            updated_at = now()
      WHERE id = $1::uuid`,
    [orderId, input.status],
  );
  await client.query(
    `INSERT INTO commerce_order_events (tenant_id, order_id, event_type, actor_type, actor_id, payload)
     VALUES (bomi.current_tenant_id(), $1::uuid, $2, 'operator', $3::uuid, $4::jsonb)`,
    [
      orderId,
      `status_${input.status}`,
      actor,
      JSON.stringify({ from: order.status, to: input.status, reason: input.reason ?? null }),
    ],
  );
  await recordAudit(client, {
    action: "commerce.order_status_changed",
    objectType: "commerce_order",
    objectId: orderId,
    payload: { from: order.status, to: input.status, reason: input.reason ?? null },
  });
  return getOrder(client, orderId);
}

async function loadQuote(
  client: SessionQueryClient,
  quoteId: string,
  storefrontId: string,
): Promise<QuoteRow | null> {
  const result = await client.query<QuoteRow>(
    `SELECT id, storefront_id, business_id, status, currency_code, subtotal_minor,
            delivery_fee_minor, discount_minor, tax_minor, total_minor, fulfilment_method,
            delivery_zone_id, delivery_slot_id, collection_point_id, delivery_address,
            requested_for, time_zone, expires_at
       FROM commerce_quotes
      WHERE id = $1::uuid AND storefront_id = $2::uuid
      LIMIT 1`,
    [quoteId, storefrontId],
  );
  return result.rows[0] ?? null;
}

async function loadQuoteLines(
  client: SessionQueryClient,
  quoteId: string,
): Promise<QuoteLineRow[]> {
  const result = await client.query<QuoteLineRow>(
    `SELECT product_id, variant_id, quantity, unit_price_minor, line_total_minor,
            product_name, variant_name, option_values
       FROM commerce_quote_lines
      WHERE quote_id = $1::uuid
      ORDER BY position, id`,
    [quoteId],
  );
  return result.rows;
}

async function insertOrderLines(
  client: SessionQueryClient,
  orderId: string,
  lines: readonly PricedItem[],
): Promise<void> {
  let position = 0;
  for (const line of lines) {
    await client.query(
      `INSERT INTO commerce_order_lines
         (tenant_id, order_id, product_id, variant_id, sku, quantity, unit_price_minor,
          line_total_minor, product_name, variant_name, option_values, position)
       VALUES
         (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid, $4, $5, $6, $7, $8, $9, $10::jsonb, $11)`,
      [
        orderId,
        line.productId,
        line.variantId,
        line.sku,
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

async function loadOrderView(
  client: SessionQueryClient,
  order: OrderRow,
  idempotentReplay: boolean,
): Promise<OrderView> {
  const lines = await client.query<OrderLineRow>(
    `SELECT product_id, variant_id, sku, quantity, unit_price_minor, line_total_minor,
            product_name, variant_name, option_values
       FROM commerce_order_lines
      WHERE order_id = $1::uuid
      ORDER BY position, id`,
    [order.id],
  );
  return {
    id: order.id,
    reference: order.public_reference,
    status: order.status,
    paymentStatus: order.payment_status,
    currencyCode: order.currency_code.trim(),
    subtotalMinor: numberOrZero(order.subtotal_minor),
    deliveryFeeMinor: numberOrZero(order.delivery_fee_minor),
    discountMinor: numberOrZero(order.discount_minor),
    taxMinor: numberOrZero(order.tax_minor),
    totalMinor: numberOrZero(order.total_minor),
    fulfilmentMethod: order.fulfilment_method,
    requestedFor: iso(order.requested_for),
    placedAt: isoRequired(order.placed_at),
    lines: lines.rows.map((line) => ({
      productId: line.product_id,
      variantId: line.variant_id,
      sku: line.sku,
      quantity: line.quantity,
      unitPriceMinor: numberOrZero(line.unit_price_minor),
      lineTotalMinor: numberOrZero(line.line_total_minor),
      productName: line.product_name,
      variantName: line.variant_name,
      optionValues: objectOrEmpty(line.option_values),
    })),
    storefrontId: order.storefront_id,
    businessId: order.business_id,
    customerId: order.customer_id,
    contactName: order.contact_name,
    contactEmail: order.contact_email,
    contactPhone: order.contact_phone,
    deliveryAddress: order.delivery_address ? objectOrEmpty(order.delivery_address) : null,
    deliveryZoneId: order.delivery_zone_id,
    deliverySlotId: order.delivery_slot_id,
    collectionPointId: order.collection_point_id,
    timeZone: order.time_zone,
    cancelledAt: iso(order.cancelled_at),
    idempotentReplay: idempotentReplay || undefined,
  };
}
