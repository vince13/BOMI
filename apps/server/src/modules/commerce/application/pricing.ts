import { createHash } from "node:crypto";
import { canonicalJson } from "../../../infrastructure/storefront/credential-crypto";

export interface PricingLine {
  quantity: number;
  unitPriceMinor: number;
}

export type DeliveryFeeResult =
  { ok: true; feeMinor: number } | { ok: false; reason: "minimum_order_not_met" };

export function calculateSubtotal(lines: readonly PricingLine[]): number {
  return lines.reduce((total, line) => total + line.quantity * line.unitPriceMinor, 0);
}

export function calculateDeliveryFee(input: {
  subtotalMinor: number;
  deliveryFeeMinor: number;
  minimumOrderMinor: number;
  freeDeliveryThresholdMinor: number | null;
}): DeliveryFeeResult {
  if (input.subtotalMinor < input.minimumOrderMinor) {
    return { ok: false, reason: "minimum_order_not_met" };
  }
  if (
    input.freeDeliveryThresholdMinor !== null &&
    input.subtotalMinor >= input.freeDeliveryThresholdMinor
  ) {
    return { ok: true, feeMinor: 0 };
  }
  return { ok: true, feeMinor: input.deliveryFeeMinor };
}

export interface OrderTotals {
  subtotalMinor: number;
  deliveryFeeMinor: number;
  discountMinor: number;
  taxMinor: number;
  totalMinor: number;
}

export function calculateTotals(input: {
  subtotalMinor: number;
  deliveryFeeMinor: number;
  discountMinor?: number;
  taxMinor?: number;
}): OrderTotals {
  const discountMinor = input.discountMinor ?? 0;
  const taxMinor = input.taxMinor ?? 0;
  const totalMinor = input.subtotalMinor + input.deliveryFeeMinor - discountMinor + taxMinor;
  if (totalMinor < 0) {
    throw new Error("total cannot be negative");
  }
  return {
    subtotalMinor: input.subtotalMinor,
    deliveryFeeMinor: input.deliveryFeeMinor,
    discountMinor,
    taxMinor,
    totalMinor,
  };
}

export function requestFingerprint(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value), "utf8").digest("hex");
}

export function quotePricesMatch(
  snapshot: readonly { variantId: string; quantity: number; unitPriceMinor: number }[],
  repriced: readonly { variantId: string; quantity: number; unitPriceMinor: number }[],
): boolean {
  if (snapshot.length !== repriced.length) return false;
  const repricedByVariant = new Map(repriced.map((line) => [line.variantId, line] as const));
  for (const line of snapshot) {
    const current = repricedByVariant.get(line.variantId);
    if (
      !current ||
      current.quantity !== line.quantity ||
      current.unitPriceMinor !== line.unitPriceMinor
    ) {
      return false;
    }
  }
  return true;
}
