/** OD-PAY-01 payment method helpers (shared server policy). */

export const COMMERCE_ORDER_PAYMENT_METHODS = [
  "online_prepaid",
  "pos_prepaid",
  "cash_on_delivery",
  "cash_on_collection",
  "manual_offline",
  "not_required",
] as const;

export type CommerceOrderPaymentMethod = (typeof COMMERCE_ORDER_PAYMENT_METHODS)[number];

export function isPrepaidCommercePaymentMethod(
  method: string | null | undefined,
): method is "online_prepaid" | "pos_prepaid" | "manual_offline" {
  return method === "online_prepaid" || method === "pos_prepaid" || method === "manual_offline";
}

export function isCashOnDeliveryMethod(method: string | null | undefined): boolean {
  return method === "cash_on_delivery" || method === "cash_on_collection";
}

/** Status transitions that advance fulfilment beyond placement. */
export const FULFILMENT_ADVANCE_STATUSES = new Set([
  "confirmed",
  "preparing",
  "ready",
  "out_for_delivery",
  "completed",
]);