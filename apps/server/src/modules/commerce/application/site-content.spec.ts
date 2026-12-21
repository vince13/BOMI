import { normalizeSiteContent } from "./site-content";

describe("public site content", () => {
  it("returns confirmed hours and only published policies with approved wording", () => {
    const content = normalizeSiteContent({
      openingHoursNote: " 8:00am to 11:00pm ",
      websitePolicies: {
        privacy: {
          title: "Privacy notice",
          body: "This approved privacy notice explains how D Sams Oven and Table handles customer information for orders and enquiries.",
          status: "published",
          version: "1.0",
          publishedAt: "2026-12-21T00:00:00.000Z",
        },
        terms: {
          title: "Terms of use",
          body: "Too short",
          status: "published",
          version: "1.0",
        },
        allergens: {
          title: "Allergens",
          body: "Draft allergen notes that have not been approved for publication on the customer website.",
          status: "draft",
          version: "1.0",
        },
      },
    });

    expect(content.openingHoursNote).toBe("8:00am to 11:00pm");
    expect(content.websitePolicies.privacy?.title).toBe("Privacy notice");
    expect(content.websitePolicies.terms).toBeUndefined();
    expect(content.websitePolicies.allergens).toBeUndefined();
    expect(content.websitePolicyReviews.allergens?.status).toBe("draft");
  });

  it("returns review drafts separately and never treats them as published", () => {
    const content = normalizeSiteContent({
      openingHoursNote: "8:00am to 11:00pm",
      websitePolicies: {},
      websitePolicyReviews: {
        privacy: {
          title: "Privacy notice",
          body: "This review draft explains how D Sams Oven and Table handles customer information for owner approval.",
          status: "review",
          version: "draft-owner-review-63844-2026-12-21",
          updatedAt: "2026-12-21T00:00:00.000Z",
        },
      },
    });

    expect(content.websitePolicies.privacy).toBeUndefined();
    expect(content.websitePolicyReviews.privacy?.title).toBe("Privacy notice");
    expect(content.websitePolicyReviews.privacy?.status).toBe("review");
  });
});
