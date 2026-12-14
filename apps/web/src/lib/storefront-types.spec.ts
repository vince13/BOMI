import { cartTotals, formatMoney } from "./storefront-types";
import { SAMPLE_STOREFRONT } from "./storefront-sample";

const jollof = SAMPLE_STOREFRONT.products.find((product) => product.id === "sample-jollof")!;

describe("storefront cart totals", () => {
  it("prices variants and applies the delivery fee below the free threshold", () => {
    const variant = jollof.variants[0];
    const totals = cartTotals(
      [{ productId: jollof.id, variantId: variant.id, quantity: 1 }],
      SAMPLE_STOREFRONT.products,
      SAMPLE_STOREFRONT.delivery,
    );
    expect(totals.subtotalMinor).toBe(1_100_000);
    expect(totals.deliveryFeeMinor).toBe(50_000);
    expect(totals.totalMinor).toBe(1_150_000);
    expect(totals.freeDeliveryRemainingMinor).toBe(400_000);
    expect(totals.itemCount).toBe(1);
  });

  it("removes the delivery fee once the free threshold is reached", () => {
    const variant = jollof.variants[1];
    const totals = cartTotals(
      [{ productId: jollof.id, variantId: variant.id, quantity: 2 }],
      SAMPLE_STOREFRONT.products,
      SAMPLE_STOREFRONT.delivery,
    );
    expect(totals.subtotalMinor).toBe(2_700_000);
    expect(totals.deliveryFeeMinor).toBe(0);
    expect(totals.totalMinor).toBe(2_700_000);
    expect(totals.freeDeliveryRemainingMinor).toBe(0);
  });

  it("formats Nigerian naira without decimals", () => {
    expect(formatMoney(850_000, "NGN")).toContain("8,500");
  });
});
