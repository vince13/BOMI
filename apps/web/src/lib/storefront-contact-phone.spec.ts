import {
  isStorefrontContactPhone,
  normalizeStorefrontContactPhone,
} from "./storefront-contact-phone";

describe("storefront contact phone", () => {
  it("keeps Nigerian grouping spaces and trims stray spaces", () => {
    expect(normalizeStorefrontContactPhone("  070 483 11757  ")).toBe("070 483 11757");
    expect(isStorefrontContactPhone("070 483 11757")).toBe(true);
    expect(isStorefrontContactPhone("07048311757 ")).toBe(true);
    expect(isStorefrontContactPhone("+234 704 831 1757")).toBe(true);
  });

  it("rejects letters and other unexpected characters", () => {
    expect(isStorefrontContactPhone("call the bakery")).toBe(false);
    expect(isStorefrontContactPhone("070-ABC-11757")).toBe(false);
  });

  it("treats a blank phone as optional", () => {
    expect(isStorefrontContactPhone("")).toBe(true);
    expect(isStorefrontContactPhone("   ")).toBe(true);
  });
});
