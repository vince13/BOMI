import {
  representativeAvailabilityLabel,
  sourceLimitedAvailability,
} from "./storefront-availability-display";

describe("representative availability display", () => {
  it("shows limited source availability instead of ordinary in-stock", () => {
    expect(
      representativeAvailabilityLabel("in_stock", { websiteAvailability: "limited" }),
    ).toBe("limited");
    expect(sourceLimitedAvailability({ websiteAvailability: "limited" })).toBe(true);
  });

  it("keeps other BOMI availability labels unchanged", () => {
    expect(representativeAvailabilityLabel("made_to_order", { websiteAvailability: "available" })).toBe(
      "made to order",
    );
    expect(representativeAvailabilityLabel("preorder", { websiteAvailability: "pre-order" })).toBe(
      "preorder",
    );
    expect(sourceLimitedAvailability({ websiteAvailability: "available" })).toBe(false);
  });
});
