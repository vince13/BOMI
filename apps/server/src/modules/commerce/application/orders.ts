import { ApiException } from "../../../api/api-exception";
import type { SessionQueryClient } from "../../../infrastructure/database/authorised-session";
import {
  commerceOrderTransitionAllowed,
  commerceOrderTransitions,
  type CommerceGuestOrderResult,
  type CommerceOperatorOrderEvent,
  type CommerceOperatorOrderResult,
  type CommerceOrderStatus,
} from "@bomi/contracts";
import type {
  CommerceOperatorOrderQuery,
  CommerceOrderAssignInput,
  CommerceOrderOperatorsQuery,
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
import { structuredLog } from "../../../infrastructure/observability/structured-log";
import {
  assertSlotAvailable,
  loadDeliveryZoneForStorefront,
  loadSlot,
  zoneHasActiveDeliverySlot,
} from "./delivery";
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
import {
  assertCommerceBusinessMatchesOperating,
  operatingBusinessIdColumnFilterSql,
} from "./commerce-operating-context";
import {
  COMMERCE_ORDER_PAYMENT_METHODS,
  FULFILMENT_ADVANCE_STATUSES,
  isCashOnDeliveryMethod,
  isPrepaidCommercePaymentMethod,
  type CommerceOrderPaymentMethod,
} from "./payment-policy";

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
  payment_method: string;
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
  assigned_user_account_id: string | null;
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
         public_reference, status, payment_status, payment_method, currency_code, subtotal_minor,
         delivery_fee_minor, discount_minor, tax_minor, total_minor, fulfilment_method,
         delivery_zone_id, delivery_slot_id, collection_point_id, delivery_address,
         requested_for, time_zone, contact_name, contact_email, contact_phone,
         guest_access_token_hash, guest_access_token_expires_at, idempotency_key,
         request_fingerprint, placed_at, cancelled_at, assigned_user_account_id,
         created_at, updated_at
    FROM commerce_orders
`;

export interface OrderView extends CommerceOperatorOrderResult {
  events?: CommerceOperatorOrderEvent[];
}

export type GuestOrderView = CommerceGuestOrderResult;

export function allowedOrderTransitions(
  order: Pick<OrderRow, "status" | "fulfilment_method">,
): CommerceOrderStatus[] {
  return [...commerceOrderTransitions[order.status]].filter((next) => {
    if (next === "out_for_delivery" && order.fulfilment_method !== "delivery") return false;
    if (
      next === "completed" &&
      order.fulfilment_method === "delivery" &&
      order.status !== "out_for_delivery"
    ) {
      return false;
    }
    if (
      next === "completed" &&
      order.fulfilment_method === "collection" &&
      order.status !== "ready"
    ) {
      return false;
    }
    return commerceOrderTransitionAllowed(order.status, next);
  });
}

export async function createOrder(
  client: SessionQueryClient,
  input: CommercePublicOrderCreateInput,
  context: QuoteContext & { idempotencyKey: string },
): Promise<GuestOrderView> {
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

  const existing = await findOrderByIdempotencyKey(client, storefront.id, context.idempotencyKey);
  if (existing) {
    return replayOrder(client, existing, fingerprint);
  }

  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
    `commerce-quote:${input.quoteId}`,
  ]);
  const quote = await loadQuote(client, input.quoteId, storefront.id);
  const quoteUnavailable =
    !quote || quote.status !== "open" || new Date(String(quote.expires_at)).getTime() <= Date.now();
  if (quoteUnavailable) {
    const raced = await findOrderByIdempotencyKey(client, storefront.id, context.idempotencyKey);
    if (raced) return replayOrder(client, raced, fingerprint);
    if (!quote) {
      throw new ApiException(404, "quote_not_found", "Quote was not found or has expired.");
    }
    throw new ApiException(
      409,
      "quote_expired",
      quote.status !== "open" ? "Quote is no longer open." : "Quote has expired.",
    );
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
    if (!storefront.capabilities.delivery) {
      throw new ApiException(409, "delivery_unavailable", "Delivery is no longer available.");
    }
    if (!quote.delivery_zone_id) {
      throw new ApiException(409, "quote_changed", "The delivery zone is no longer available.");
    }
    const zone = await loadDeliveryZoneForStorefront(client, storefront.id, quote.delivery_zone_id);
    if (!zone.delivery_enabled) {
      throw new ApiException(409, "quote_changed", "Delivery is no longer available.");
    }
    if (!(await zoneHasActiveDeliverySlot(client, zone.id))) {
      throw new ApiException(409, "slot_unavailable", "No delivery slots are currently available.");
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
  } else {
    if (!storefront.capabilities.collection) {
      throw new ApiException(409, "collection_unavailable", "Collection is no longer available.");
    }
    if (quote.delivery_zone_id) {
      const zone = await loadDeliveryZoneForStorefront(
        client,
        storefront.id,
        quote.delivery_zone_id,
      );
      if (!zone.collection_enabled) {
        throw new ApiException(409, "collection_unavailable", "Collection is no longer available.");
      }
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
  await assertOrderItemQuantities(client, priced.lines);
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
  const paymentMethod = await resolveOrderPaymentMethod(client, {
    storefrontId: storefront.id,
    businessId: quote.business_id,
    requested: input.paymentMethod,
    fulfilmentMethod: quote.fulfilment_method,
  });

  let order: OrderRow | null = null;
  try {
    const inserted = await client.query<OrderRow>(
      `INSERT INTO commerce_orders
         (tenant_id, storefront_id, business_id, branch_id, customer_id, quote_id,
          public_reference, status, payment_status, payment_method, currency_code, subtotal_minor,
          delivery_fee_minor, discount_minor, tax_minor, total_minor, fulfilment_method,
          delivery_zone_id, delivery_slot_id, collection_point_id, delivery_address,
          requested_for, time_zone, contact_name, contact_email, contact_phone,
          guest_access_token_hash, guest_access_token_expires_at, idempotency_key, request_fingerprint)
       VALUES
         (bomi.current_tenant_id(), $1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::uuid,
          $6, 'pending', 'not_required', $27, $7, $8, $9, $10, $11, $12, $13,
          $14::uuid, $15::uuid, $16::uuid, $17::jsonb, $18::timestamptz, $19,
          $20, $21, $22, $23, $24::timestamptz, $25, $26)
       ON CONFLICT (storefront_id, idempotency_key) WHERE idempotency_key IS NOT NULL
       DO NOTHING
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
        paymentMethod,
      ],
    );
    order = inserted.rows[0] ?? null;
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    const constraint =
      typeof error === "object" && error !== null && "constraint" in error
        ? String((error as { constraint?: unknown }).constraint ?? "")
        : "";
    if (code === "23505" && constraint === "commerce_orders_one_per_quote") {
      throw new ApiException(409, "quote_expired", "Quote was already converted by another order.");
    }
    if (code === "23505") {
      const existingOrder = await findOrderByIdempotencyKey(
        client,
        storefront.id,
        context.idempotencyKey,
      );
      if (existingOrder) return replayOrder(client, existingOrder, fingerprint);
      throw new ApiException(
        409,
        "idempotency_conflict",
        "This idempotency key was already used. Retry the original request or request a new quote.",
      );
    }
    throw error;
  }
  if (!order) {
    const existingOrder = await findOrderByIdempotencyKey(
      client,
      storefront.id,
      context.idempotencyKey,
    );
    if (existingOrder) return replayOrder(client, existingOrder, fingerprint);
    throw new ApiException(409, "order_conflict", "Order could not be created.");
  }
  await insertOrderLines(client, order.id, priced.lines);
  const orderEvent = await client.query<{ id: string }>(
    `INSERT INTO commerce_order_events (tenant_id, order_id, event_type, actor_type, actor_id, payload)
     VALUES (bomi.current_tenant_id(), $1::uuid, 'order_placed', 'customer', $2::uuid, $3::jsonb)
     RETURNING id`,
    [order.id, customer.id, JSON.stringify({ source: "storefront", quoteId: quote.id })],
  );
  const orderEventId = orderEvent.rows[0]?.id;
  if (!orderEventId) {
    throw new ApiException(503, "notification_intent_failed", "Order event could not be recorded.");
  }
  await enqueueNotificationIntent(client, order.id, orderEventId, "order_placed");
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
  const view = await loadGuestOrderView(client, order, false);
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
): Promise<GuestOrderView> {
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
  return loadGuestOrderView(client, order, false);
}

export async function listOrders(
  client: SessionQueryClient,
  query: CommerceOperatorOrderQuery,
): Promise<OrderView[]> {
  const params: unknown[] = [];
  const filters: string[] = [];
  const add = (sql: string, value: unknown) => {
    params.push(value);
    filters.push(sql.replace("?", `$${params.length}`));
  };
  if (query.status) add("status = ?", query.status);
  if (query.storefrontId) add("storefront_id = ?::uuid", query.storefrontId);
  if (query.branchId) add("branch_id = ?::uuid", query.branchId);
  if (query.fulfilmentMethod) add("fulfilment_method = ?", query.fulfilmentMethod);
  if (query.fromDate) add("placed_at >= ?::date", query.fromDate);
  if (query.toDate) add("placed_at < (?::date + interval '1 day')", query.toDate);
  if (query.q) {
    params.push(`%${query.q}%`);
    const placeholder = `$${params.length}`;
    filters.push(
      `(public_reference ILIKE ${placeholder} OR contact_name ILIKE ${placeholder} OR COALESCE(contact_phone, '') ILIKE ${placeholder} OR COALESCE(contact_email, '') ILIKE ${placeholder})`,
    );
  }
  const operatingBusinessFilter = await operatingBusinessIdColumnFilterSql(
    client,
    params,
    "business_id",
  );
  if (operatingBusinessFilter) {
    filters.push(operatingBusinessFilter.replace(/^ AND /, ""));
  }
  if (query.storefrontId && operatingBusinessFilter) {
    const storefront = await client.query<{ business_id: string }>(
      `SELECT business_id FROM commerce_storefronts WHERE id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
      [query.storefrontId],
    );
    const storefrontBusinessId = storefront.rows[0]?.business_id;
    const operating = params[params.length - 1];
    if (
      storefrontBusinessId &&
      typeof operating === "string" &&
      storefrontBusinessId !== operating
    ) {
      throw new ApiException(
        403,
        "operating_context_scope_mismatch",
        "The selected storefront does not belong to the operating business.",
      );
    }
  }
  params.push(query.limit);
  const limitParam = params.length;
  params.push(query.offset);
  const offsetParam = params.length;
  const filter = filters.length > 0 ? `WHERE ${filters.join(" AND ")}` : "";
  const result = await client.query<OrderRow>(
    `${ORDER_SELECT} ${filter}
     ORDER BY placed_at DESC, id
     LIMIT $${limitParam} OFFSET $${offsetParam}`,
    params,
  );
  const views = await Promise.all(result.rows.map((row) => loadOrderView(client, row, false)));
  return decorateOrders(client, views);
}

export async function getOrder(client: SessionQueryClient, orderId: string): Promise<OrderView> {
  const result = await client.query<OrderRow>(`${ORDER_SELECT} WHERE id = $1::uuid`, [orderId]);
  const order = result.rows[0];
  if (!order) {
    throw new ApiException(404, "order_not_found", "Order was not found.");
  }
  await assertCommerceBusinessMatchesOperating(client, String(order.business_id));
  const view = await loadOrderView(client, order, false);
  const events = await loadOrderEvents(client, orderId);
  const [decorated] = await decorateOrders(client, [{ ...view, events }]);
  return decorated!;
}

export async function updateOrderStatus(
  client: SessionQueryClient,
  orderId: string,
  input: CommerceOrderStatusUpdateInput,
): Promise<OrderView> {
  const initial = await client.query<OrderRow>(`${ORDER_SELECT} WHERE id = $1::uuid`, [orderId]);
  const order = initial.rows[0];
  if (!order) {
    throw new ApiException(404, "order_not_found", "Order was not found.");
  }
  await assertCommerceBusinessMatchesOperating(client, String(order.business_id));
  await requireCommercePermission(client, "commerce.order.manage", order.business_id);
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
    `commerce-order:${orderId}`,
  ]);
  const result = await client.query<OrderRow>(`${ORDER_SELECT} WHERE id = $1::uuid`, [orderId]);
  const locked = result.rows[0];
  if (!locked) {
    throw new ApiException(404, "order_not_found", "Order was not found.");
  }
  order.status = locked.status;
  if (!commerceOrderTransitionAllowed(order.status, input.status)) {
    throw new ApiException(
      409,
      "order_status_not_allowed",
      `Order cannot move from ${order.status} to ${input.status}.`,
    );
  }
  if (
    FULFILMENT_ADVANCE_STATUSES.has(input.status) &&
    isPrepaidCommercePaymentMethod(locked.payment_method) &&
    locked.payment_status !== "paid"
  ) {
    throw new ApiException(
      409,
      "payment_required",
      "Prepaid orders cannot advance fulfilment until payment is confirmed.",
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
  const updated = await client.query<{ id: string }>(
    `UPDATE commerce_orders
        SET status = $2,
            cancelled_at = CASE WHEN $2 = 'cancelled' THEN now() ELSE cancelled_at END,
            updated_at = now()
      WHERE id = $1::uuid AND status = $3
      RETURNING id`,
    [orderId, input.status, order.status],
  );
  if (!updated.rows[0]) {
    throw new ApiException(
      409,
      "order_status_not_allowed",
      "Order status changed elsewhere. Reload and retry.",
    );
  }
  const statusEventType = `status_${input.status}`;
  const orderEvent = await client.query<{ id: string }>(
    `INSERT INTO commerce_order_events (tenant_id, order_id, event_type, actor_type, actor_id, payload)
     VALUES (bomi.current_tenant_id(), $1::uuid, $2, 'operator', $3::uuid, $4::jsonb)
     RETURNING id`,
    [
      orderId,
      statusEventType,
      actor,
      JSON.stringify({ from: order.status, to: input.status, reason: input.reason ?? null }),
    ],
  );
  const orderEventId = orderEvent.rows[0]?.id;
  if (!orderEventId) {
    throw new ApiException(503, "notification_intent_failed", "Order event could not be recorded.");
  }
  await enqueueNotificationIntent(client, orderId, orderEventId, statusEventType);
  await recordAudit(client, {
    action: "commerce.order_status_changed",
    objectType: "commerce_order",
    objectId: orderId,
    payload: { from: order.status, to: input.status, reason: input.reason ?? null },
  });
  return getOrder(client, orderId);
}

export async function assignOrder(
  client: SessionQueryClient,
  orderId: string,
  input: CommerceOrderAssignInput,
): Promise<OrderView> {
  const initial = await client.query<OrderRow>(`${ORDER_SELECT} WHERE id = $1::uuid`, [orderId]);
  const initialOrder = initial.rows[0];
  if (!initialOrder) {
    throw new ApiException(404, "order_not_found", "Order was not found.");
  }
  await assertCommerceBusinessMatchesOperating(client, String(initialOrder.business_id));
  await requireCommercePermission(client, "commerce.order.manage", initialOrder.business_id);
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
    `commerce-order:${orderId}`,
  ]);
  const result = await client.query<OrderRow>(`${ORDER_SELECT} WHERE id = $1::uuid`, [orderId]);
  const order = result.rows[0];
  if (!order) {
    throw new ApiException(404, "order_not_found", "Order was not found.");
  }
  if (order.assigned_user_account_id === input.assignedUserAccountId) {
    return getOrder(client, orderId);
  }
  let assignedToName: string | null = null;
  if (input.assignedUserAccountId) {
    const operators = await listOrderOperators(client, { businessId: order.business_id });
    const chosen = operators.find((operator) => operator.id === input.assignedUserAccountId);
    if (!chosen) {
      throw new ApiException(
        400,
        "validation_failed",
        "The assigned operator does not have order access in this business.",
      );
    }
    assignedToName = chosen.displayName;
  }
  const actor = await currentActorId(client);
  await client.query(
    `UPDATE commerce_orders
        SET assigned_user_account_id = $2::uuid, updated_at = now()
      WHERE id = $1::uuid`,
    [orderId, input.assignedUserAccountId],
  );
  await client.query(
    `INSERT INTO commerce_order_events (tenant_id, order_id, event_type, actor_type, actor_id, payload)
     VALUES (bomi.current_tenant_id(), $1::uuid, 'order_assigned', 'operator', $2::uuid, $3::jsonb)`,
    [
      orderId,
      actor,
      JSON.stringify({
        previousAssignedUserAccountId: order.assigned_user_account_id,
        assignedUserAccountId: input.assignedUserAccountId,
        assignedToName,
      }),
    ],
  );
  await recordAudit(client, {
    action: "commerce.order_assigned",
    objectType: "commerce_order",
    objectId: orderId,
    payload: {
      previousAssignedUserAccountId: order.assigned_user_account_id,
      assignedUserAccountId: input.assignedUserAccountId,
    },
  });
  return getOrder(client, orderId);
}

export async function listOrderOperators(
  client: SessionQueryClient,
  query: CommerceOrderOperatorsQuery,
): Promise<Array<{ id: string; displayName: string }>> {
  const businessId = query.businessId ?? null;
  const allowed = await client.query<{ allowed: boolean }>(
    `SELECT EXISTS (
       SELECT 1
         FROM commerce_permission_grants AS grant_row
         JOIN permissions AS permission ON permission.id = grant_row.permission_id
        WHERE grant_row.tenant_id = bomi.current_tenant_id()
          AND grant_row.actor_user_account_id = bomi.current_user_account_id()
          AND grant_row.status = 'active'
          AND permission.code = 'commerce.order.manage'
          AND (
            (grant_row.scope_type = 'tenant' AND grant_row.scope_id IS NULL)
            OR ($1::uuid IS NOT NULL AND grant_row.scope_type = 'business' AND grant_row.scope_id = $1::uuid)
          )
     ) AS allowed`,
    [businessId],
  );
  if (allowed.rows[0]?.allowed !== true) {
    throw new ApiException(403, "permission_denied", "Permission is not granted.");
  }
  const result = await client.query<{ user_account_id: string; display_name: string }>(
    `SELECT user_account_id, display_name
       FROM bomi.commerce_order_operators($1::uuid)
      ORDER BY display_name, user_account_id`,
    [businessId],
  );
  return result.rows.map((row) => ({
    id: row.user_account_id,
    displayName: row.display_name,
  }));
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

async function findOrderByIdempotencyKey(
  client: SessionQueryClient,
  storefrontId: string,
  idempotencyKey: string,
): Promise<OrderRow | null> {
  const result = await client.query<OrderRow>(
    `${ORDER_SELECT} WHERE storefront_id = $1::uuid AND idempotency_key = $2 LIMIT 1`,
    [storefrontId, idempotencyKey],
  );
  return result.rows[0] ?? null;
}

async function replayOrder(
  client: SessionQueryClient,
  order: OrderRow,
  fingerprint: string,
): Promise<GuestOrderView> {
  if (order.request_fingerprint !== fingerprint) {
    throw new ApiException(
      409,
      "idempotency_conflict",
      "This idempotency key was already used with a different request.",
    );
  }
  return loadGuestOrderView(client, order, true);
}

async function enqueueNotificationIntent(
  client: SessionQueryClient,
  orderId: string,
  orderEventId: string,
  eventCode: string,
): Promise<void> {
  try {
    await client.query("SELECT bomi.commerce_enqueue_notification_intent($1::uuid, $2::uuid, $3)", [
      orderId,
      orderEventId,
      eventCode,
    ]);
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code ?? "")
        : "";
    structuredLog("error", "notification_intent_failed", {
      code: code || "unknown",
      event_code: eventCode,
    });
    if (code === "42501") {
      throw new ApiException(403, "permission_denied", "Permission is not granted.");
    }
    if (code === "23505") {
      throw new ApiException(
        409,
        "notification_conflict",
        "A duplicate notification record already exists for this order event.",
      );
    }
    if (code === "23503" || code === "23514" || code === "22P02") {
      throw new ApiException(
        400,
        "validation_failed",
        "The request is not valid for the current notification configuration.",
      );
    }
    throw new ApiException(
      503,
      "notification_intent_failed",
      "The order could not be saved with its notification record. Retry the request.",
    );
  }
}

async function assertOrderItemQuantities(
  client: SessionQueryClient,
  lines: readonly PricedItem[],
): Promise<void> {
  const requested = new Map<string, number>();
  for (const line of lines) {
    requested.set(line.variantId, (requested.get(line.variantId) ?? 0) + line.quantity);
  }
  const variantIds = [...requested.keys()].sort();
  for (const variantId of variantIds) {
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [
      `commerce-variant:${variantId}`,
    ]);
  }
  const availability = await client.query<{ variant_id: string; quantity: number | null }>(
    `SELECT variant_id, quantity
       FROM commerce_availability
      WHERE tenant_id = bomi.current_tenant_id()
        AND variant_id = ANY($1::uuid[])
        AND location_id IS NULL
        AND quantity IS NOT NULL`,
    [variantIds],
  );
  for (const row of availability.rows) {
    const requestedForVariant = requested.get(row.variant_id) ?? 0;
    const committed = await client.query<{ quantity: number | string }>(
      "SELECT bomi.commerce_variant_committed_quantity($1::uuid) AS quantity",
      [row.variant_id],
    );
    const committedQuantity = numberOrZero(committed.rows[0]?.quantity);
    if (committedQuantity + requestedForVariant > numberOrZero(row.quantity)) {
      throw new ApiException(
        409,
        "item_unavailable",
        "The requested quantity is no longer available.",
      );
    }
  }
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
    paymentMethod: order.payment_method,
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
    branchId: order.branch_id,
    storefrontName: "Storefront",
    storefrontSlug: "",
    branchName: null,
    customerId: order.customer_id,
    contactName: order.contact_name,
    contactEmail: order.contact_email,
    contactPhone: order.contact_phone,
    deliveryAddress: order.delivery_address ? objectOrEmpty(order.delivery_address) : null,
    deliveryZoneId: order.delivery_zone_id,
    deliveryZoneName: null,
    deliverySlotId: order.delivery_slot_id,
    collectionPointId: order.collection_point_id,
    collectionPointName: null,
    timeZone: order.time_zone,
    cancelledAt: iso(order.cancelled_at),
    assignedUserAccountId: order.assigned_user_account_id,
    assignedToName: null,
    allowedTransitions: allowedOrderTransitions(order),
    idempotentReplay: idempotentReplay || undefined,
  };
}

async function loadOrderEvents(
  client: SessionQueryClient,
  orderId: string,
): Promise<CommerceOperatorOrderEvent[]> {
  const result = await client.query<{
    event_type: string;
    actor_type: "customer" | "operator" | "system" | "storefront";
    occurred_at: unknown;
    payload: unknown;
  }>(
    `SELECT event_type, actor_type, occurred_at, payload
       FROM commerce_order_events
      WHERE order_id = $1::uuid
      ORDER BY occurred_at, id`,
    [orderId],
  );
  return result.rows.map((event) => {
    const payload = objectOrEmpty(event.payload);
    return {
      eventType: event.event_type,
      actorType: event.actor_type,
      occurredAt: isoRequired(event.occurred_at),
      fromStatus: typeof payload.from === "string" ? payload.from : null,
      toStatus: typeof payload.to === "string" ? payload.to : null,
      reason: typeof payload.reason === "string" ? payload.reason : null,
      assignedToName: typeof payload.assignedToName === "string" ? payload.assignedToName : null,
    };
  });
}

async function loadGuestOrderView(
  client: SessionQueryClient,
  order: OrderRow,
  idempotentReplay: boolean,
): Promise<GuestOrderView> {
  const view = await loadOrderView(client, order, idempotentReplay);
  const events = await loadOrderEvents(client, order.id);
  return {
    reference: view.reference,
    status: view.status,
    paymentStatus: view.paymentStatus,
    paymentMethod: view.paymentMethod,
    contactName: view.contactName,
    currencyCode: view.currencyCode,
    subtotalMinor: view.subtotalMinor,
    deliveryFeeMinor: view.deliveryFeeMinor,
    discountMinor: view.discountMinor,
    taxMinor: view.taxMinor,
    totalMinor: view.totalMinor,
    fulfilmentMethod: view.fulfilmentMethod,
    requestedFor: view.requestedFor,
    placedAt: view.placedAt,
    cancelledAt: view.cancelledAt,
    lines: view.lines.map((line) => ({
      productName: line.productName,
      variantName: line.variantName,
      optionValues: line.optionValues,
      quantity: line.quantity,
      unitPriceMinor: line.unitPriceMinor,
      lineTotalMinor: line.lineTotalMinor,
    })),
    events: events
      .filter(
        (event) => event.eventType === "order_placed" || event.eventType.startsWith("status_"),
      )
      .map((event) => ({ eventType: event.eventType, occurredAt: event.occurredAt })),
    idempotentReplay: idempotentReplay || undefined,
  };
}

async function decorateOrders(
  client: SessionQueryClient,
  orders: readonly OrderView[],
): Promise<OrderView[]> {
  if (orders.length === 0) return [];
  const storefrontIds = [...new Set(orders.map((order) => order.storefrontId))];
  const branchIds = [
    ...new Set(
      orders.map((order) => order.branchId).filter((value): value is string => Boolean(value)),
    ),
  ];
  const zoneIds = [
    ...new Set(
      orders
        .map((order) => order.deliveryZoneId)
        .filter((value): value is string => Boolean(value)),
    ),
  ];
  const pointIds = [
    ...new Set(
      orders
        .map((order) => order.collectionPointId)
        .filter((value): value is string => Boolean(value)),
    ),
  ];
  const [storefronts, branches, zones, collectionPoints] = await Promise.all([
    client.query<{ id: string; name: string; slug: string }>(
      "SELECT id, name, slug FROM commerce_storefronts WHERE id = ANY($1::uuid[])",
      [storefrontIds],
    ),
    branchIds.length === 0
      ? Promise.resolve({ rows: [] as Array<{ id: string; name: string }> })
      : client.query<{ id: string; name: string }>(
          "SELECT id, name FROM branches WHERE id = ANY($1::uuid[])",
          [branchIds],
        ),
    zoneIds.length === 0
      ? Promise.resolve({ rows: [] as Array<{ id: string; name: string }> })
      : client.query<{ id: string; name: string }>(
          "SELECT id, name FROM commerce_delivery_zones WHERE id = ANY($1::uuid[])",
          [zoneIds],
        ),
    pointIds.length === 0
      ? Promise.resolve({ rows: [] as Array<{ id: string; name: string }> })
      : client.query<{ id: string; name: string }>(
          "SELECT id, name FROM commerce_collection_points WHERE id = ANY($1::uuid[])",
          [pointIds],
        ),
  ]);
  const storefrontMap = new Map(storefronts.rows.map((row) => [row.id, row] as const));
  const branchMap = new Map(branches.rows.map((row) => [row.id, row.name] as const));
  const zoneMap = new Map(zones.rows.map((row) => [row.id, row.name] as const));
  const pointMap = new Map(collectionPoints.rows.map((row) => [row.id, row.name] as const));
  const assignedNames = new Map<string, string>();
  const assignedByBusiness = new Map<string, Set<string>>();
  for (const order of orders) {
    if (!order.assignedUserAccountId) continue;
    const set = assignedByBusiness.get(order.businessId) ?? new Set<string>();
    set.add(order.assignedUserAccountId);
    assignedByBusiness.set(order.businessId, set);
  }
  for (const [businessId, ids] of assignedByBusiness) {
    const rows = await client.query<{ user_account_id: string; display_name: string }>(
      `SELECT user_account_id, display_name
         FROM bomi.commerce_order_operators($1::uuid)
        WHERE user_account_id = ANY($2::uuid[])`,
      [businessId, [...ids]],
    );
    for (const row of rows.rows) {
      assignedNames.set(`${businessId}:${row.user_account_id}`, row.display_name);
    }
  }
  return orders.map((order) => {
    const storefront = storefrontMap.get(order.storefrontId);
    return {
      ...order,
      storefrontName: storefront?.name ?? "Storefront",
      storefrontSlug: storefront?.slug ?? "",
      branchName: order.branchId ? (branchMap.get(order.branchId) ?? "Branch") : null,
      deliveryZoneName: order.deliveryZoneId
        ? (zoneMap.get(order.deliveryZoneId) ?? "Delivery zone")
        : null,
      collectionPointName: order.collectionPointId
        ? (pointMap.get(order.collectionPointId) ?? "Collection point")
        : null,
      assignedToName: order.assignedUserAccountId
        ? (assignedNames.get(`${order.businessId}:${order.assignedUserAccountId}`) ??
          "Assigned team member")
        : null,
    };
  });
}

async function resolveOrderPaymentMethod(
  client: SessionQueryClient,
  input: {
    storefrontId: string;
    businessId: string;
    requested?: CommerceOrderPaymentMethod;
    fulfilmentMethod: "delivery" | "collection";
  },
): Promise<CommerceOrderPaymentMethod> {
  const settings = await client.query<{ enabled: boolean }>(
    `SELECT enabled FROM commerce_storefront_payment_settings
      WHERE storefront_id = $1::uuid AND tenant_id = bomi.current_tenant_id()`,
    [input.storefrontId],
  );
  const paymentsEnabled = settings.rows[0]?.enabled === true;
  let method: CommerceOrderPaymentMethod = input.requested ?? "not_required";
  if (!input.requested && paymentsEnabled) {
    method = "online_prepaid";
  }
  if (!COMMERCE_ORDER_PAYMENT_METHODS.includes(method)) {
    throw new ApiException(400, "validation_failed", "Payment method is not supported.");
  }
  if (isCashOnDeliveryMethod(method)) {
    const expectedCod =
      input.fulfilmentMethod === "delivery" ? "cash_on_delivery" : "cash_on_collection";
    if (method !== expectedCod) {
      throw new ApiException(409, "payment_method_not_allowed", "COD method does not match fulfilment.");
    }
    const codPolicy = await client.query<{ allowed: boolean }>(
      `SELECT bomi.commerce_public_cod_allowed($1::uuid) AS allowed`,
      [input.storefrontId],
    );
    if (codPolicy.rows[0]?.allowed !== true) {
      throw new ApiException(409, "cod_not_allowed", "Cash on delivery is not available for this store.");
    }
  }
  if (!paymentsEnabled && (method === "online_prepaid" || method === "pos_prepaid")) {
    throw new ApiException(409, "payments_disabled", "Online payment is not enabled for this storefront.");
  }
  return method;
}
