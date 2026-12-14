import {
  calculateDeliveryFee,
  calculateSubtotal,
  calculateTotals,
  quotePricesMatch,
  requestFingerprint,
} from "./pricing";

describe("commerce pricing", () => {
  it("calculates the subtotal from server-side unit prices only", () => {
    expect(
      calculateSubtotal([
        { quantity: 2, unitPriceMinor: 250_000 },
        { quantity: 1, unitPriceMinor: 100_000 },
      ]),
    ).toBe(600_000);
  });

  it("rejects orders below the minimum and applies the free-delivery threshold", () => {
    expect(
      calculateDeliveryFee({
        subtotalMinor: 99_999,
        deliveryFeeMinor: 50_000,
        minimumOrderMinor: 100_000,
        freeDeliveryThresholdMinor: 500_000,
      }),
    ).toEqual({ ok: false, reason: "minimum_order_not_met" });
    expect(
      calculateDeliveryFee({
        subtotalMinor: 150_000,
        deliveryFeeMinor: 50_000,
        minimumOrderMinor: 100_000,
        freeDeliveryThresholdMinor: 500_000,
      }),
    ).toEqual({ ok: true, feeMinor: 50_000 });
    expect(
      calculateDeliveryFee({
        subtotalMinor: 500_000,
        deliveryFeeMinor: 50_000,
        minimumOrderMinor: 100_000,
        freeDeliveryThresholdMinor: 500_000,
      }),
    ).toEqual({ ok: true, feeMinor: 0 });
  });

  it("keeps totals integral and rejects negative totals", () => {
    expect(
      calculateTotals({ subtotalMinor: 250_000, deliveryFeeMinor: 50_000, taxMinor: 0 }),
    ).toEqual({
      subtotalMinor: 250_000,
      deliveryFeeMinor: 50_000,
      discountMinor: 0,
      taxMinor: 0,
      totalMinor: 300_000,
    });
    expect(() =>
      calculateTotals({
        subtotalMinor: 100,
        deliveryFeeMinor: 0,
        discountMinor: 101,
      }),
    ).toThrow("total cannot be negative");
  });

  it("detects a price or quantity change between quote and order", () => {
    const quote = [
      { variantId: "v1", quantity: 2, unitPriceMinor: 250_000 },
      { variantId: "v2", quantity: 1, unitPriceMinor: 100_000 },
    ];
    expect(quotePricesMatch(quote, quote)).toBe(true);
    expect(
      quotePricesMatch(quote, [
        { variantId: "v1", quantity: 2, unitPriceMinor: 260_000 },
        { variantId: "v2", quantity: 1, unitPriceMinor: 100_000 },
      ]),
    ).toBe(false);
    expect(
      quotePricesMatch(quote, [
        { variantId: "v1", quantity: 3, unitPriceMinor: 250_000 },
        { variantId: "v2", quantity: 1, unitPriceMinor: 100_000 },
      ]),
    ).toBe(false);
    expect(
      quotePricesMatch(quote, [{ variantId: "v1", quantity: 2, unitPriceMinor: 250_000 }]),
    ).toBe(false);
  });

  it("fingerprints the same request consistently and separates changed requests", () => {
    const first = requestFingerprint({ quoteId: "q", items: [{ id: "a", quantity: 1 }] });
    const second = requestFingerprint({ items: [{ quantity: 1, id: "a" }], quoteId: "q" });
    const changed = requestFingerprint({ quoteId: "q", items: [{ id: "a", quantity: 2 }] });
    expect(first).toBe(second);
    expect(first).not.toBe(changed);
  });
});
