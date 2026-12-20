import {
  commerceMediaCreateSchema,
  commerceOperatorOrderQuerySchema,
  commerceOrderAssignSchema,
  commercePublicOrderCreateSchema,
  commercePublicQuoteCreateSchema,
  commerceZoneAreaSchema,
  storefrontCreateSchema,
  storefrontUpdateSchema,
} from "./storefront-commerce";

const uuid = "11111111-1111-4111-8111-111111111111";

describe("storefront commerce validation", () => {
  it("rejects browser-submitted prices and totals on quote items", () => {
    const result = commercePublicQuoteCreateSchema.safeParse({
      items: [
        {
          productId: uuid,
          variantId: uuid,
          quantity: 1,
          unitPriceMinor: 1,
          lineTotalMinor: 1,
        },
      ],
      fulfilment: {
        method: "collection",
        collectionPointId: uuid,
      },
    });
    expect(result.success).toBe(false);
  });

  it("rejects browser-submitted totals on an order", () => {
    const result = commercePublicOrderCreateSchema.safeParse({
      quoteId: uuid,
      customer: { fullName: "Ada", phone: "08000000000" },
      consents: [{ policyVersionId: uuid, consentType: "privacy", granted: true }],
      totalMinor: 1,
    });
    expect(result.success).toBe(false);
  });

  it("requires an address for delivery and a collection point or zone for collection", () => {
    expect(
      commercePublicQuoteCreateSchema.safeParse({
        items: [{ productId: uuid, variantId: uuid, quantity: 1 }],
        fulfilment: { method: "delivery" },
      }).success,
    ).toBe(false);
    expect(
      commercePublicQuoteCreateSchema.safeParse({
        items: [{ productId: uuid, variantId: uuid, quantity: 1 }],
        fulfilment: { method: "collection" },
      }).success,
    ).toBe(false);
    expect(
      commercePublicQuoteCreateSchema.safeParse({
        items: [{ productId: uuid, variantId: uuid, quantity: 1 }],
        fulfilment: { method: "collection", collectionPointId: uuid },
      }).success,
    ).toBe(true);
  });

  it("requires an email or phone on a guest order and at least one consent", () => {
    expect(
      commercePublicOrderCreateSchema.safeParse({
        quoteId: uuid,
        customer: { fullName: "Ada" },
        consents: [{ policyVersionId: uuid, consentType: "privacy", granted: true }],
      }).success,
    ).toBe(false);
    expect(
      commercePublicOrderCreateSchema.safeParse({
        quoteId: uuid,
        customer: { fullName: "Ada", phone: "08000000000" },
        consents: [],
      }).success,
    ).toBe(false);
  });

  it("keeps marketing consent separate from privacy consent", () => {
    const result = commercePublicOrderCreateSchema.safeParse({
      quoteId: uuid,
      customer: { fullName: "Ada", phone: "08000000000" },
      consents: [
        { policyVersionId: uuid, consentType: "privacy", granted: true },
        { policyVersionId: uuid, consentType: "marketing", granted: false },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("accepts order operations filters and rejects invalid dates", () => {
    expect(
      commerceOperatorOrderQuerySchema.safeParse({
        status: "pending",
        fulfilmentMethod: "delivery",
        q: "ORD-ABCDEF",
        fromDate: "2026-12-01",
        toDate: "2026-12-31",
      }).success,
    ).toBe(true);
    expect(
      commerceOperatorOrderQuerySchema.safeParse({ fromDate: "2026-12-31", toDate: "2026-12-01" })
        .success,
    ).toBe(false);
    expect(commerceOperatorOrderQuerySchema.safeParse({ storefrontId: "not-a-uuid" }).success).toBe(
      false,
    );
    expect(commerceOrderAssignSchema.safeParse({ assignedUserAccountId: null }).success).toBe(true);
    expect(
      commerceOrderAssignSchema.safeParse({ assignedUserAccountId: "not-a-uuid" }).success,
    ).toBe(false);
  });

  it("does not accept caller-supplied media approval status", () => {
    const base = {
      businessId: uuid,
      bucket: "external",
      objectKey: "external/image",
      publicPath: "https://images.example.test/dish.jpg",
      contentType: "image/jpeg",
    };
    expect(commerceMediaCreateSchema.safeParse(base).success).toBe(true);
    expect(commerceMediaCreateSchema.safeParse({ ...base, status: "approved" }).success).toBe(
      false,
    );
    expect(commerceMediaCreateSchema.safeParse({ ...base, status: "pending" }).success).toBe(false);
  });

  it("requires a coverage level and matching geography identifier", () => {
    expect(
      commerceZoneAreaSchema.safeParse({
        coverageLevel: "state",
        stateId: null,
      }).success,
    ).toBe(false);
    expect(
      commerceZoneAreaSchema.safeParse({
        coverageLevel: "lga",
        stateId: uuid,
        lgaId: uuid,
      }).success,
    ).toBe(true);
    expect(
      commerceZoneAreaSchema.safeParse({
        coverageLevel: "locality",
        lgaId: uuid,
      }).success,
    ).toBe(false);
  });

  it("accepts spaced storefront contact phones and trims stray spaces", () => {
    const spaced = storefrontUpdateSchema.safeParse({
      publicConfig: { contactPhone: "  070 483 11757  " },
    });
    expect(spaced.success).toBe(true);
    if (spaced.success) {
      expect(spaced.data.publicConfig?.contactPhone).toBe("070 483 11757");
    }
    expect(
      storefrontUpdateSchema.safeParse({
        publicConfig: { contactPhone: "07048311757 " },
      }).success,
    ).toBe(true);
    expect(
      storefrontUpdateSchema.safeParse({
        publicConfig: { contactPhone: "call the bakery" },
      }).success,
    ).toBe(false);
    expect(
      storefrontCreateSchema.safeParse({
        businessId: uuid,
        name: "D Sams Oven & Table",
        slug: "d-sams-oven-and-table",
      }).success,
    ).toBe(true);
  });
});
