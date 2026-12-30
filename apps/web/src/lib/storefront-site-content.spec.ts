import {
  hoursAreConfirmed,
  looksLikeUnfinishedPolicyNotes,
  policyFormMatchesPublished,
  readPublishedWebsitePolicies,
  readWebsitePolicies,
  readWebsitePolicyHistory,
  savedOpeningHours,
} from "./storefront-site-content";

describe("storefront site content helpers", () => {
  it("treats saved hours as confirmed and ignores the website placeholder", () => {
    expect(savedOpeningHours({ openingHoursNote: "8:00am to 11:00pm" })).toBe("8:00am to 11:00pm");
    expect(hoursAreConfirmed("8:00am to 11:00pm")).toBe(true);
    expect(hoursAreConfirmed("Hours to be confirmed")).toBe(false);
  });

  it("reads review drafts without treating them as published", () => {
    const config = {
      websitePolicies: {
        privacy: {
          title: "Privacy notice",
          body: "Approved privacy wording for customers.",
          status: "published",
          version: "1.1",
          publishedAt: "2026-12-21T00:00:00.000Z",
        },
      },
      websitePolicyReviews: {
        terms: {
          title: "Terms of use",
          body: "Proposed terms wording for owner review before publication.",
          status: "review",
          version: "draft-owner-review-63844-2026-12-21",
          updatedAt: "2026-12-21T12:00:00.000Z",
        },
      },
      websitePolicyHistory: [
        {
          key: "terms",
          title: "Terms of use",
          version: "draft-owner-review-63844-2026-12-21",
          status: "review",
          updatedAt: "2026-12-21T12:00:00.000Z",
          contentHash: "sha256:abc",
        },
      ],
    };
    const policies = readWebsitePolicies(config);
    expect(policies.privacy?.status).toBe("published");
    expect(policies.terms?.status).toBe("review");
    expect(readPublishedWebsitePolicies(config).terms).toBeUndefined();
    expect(readWebsitePolicyHistory(config)).toHaveLength(1);
    expect(looksLikeUnfinishedPolicyNotes("Owner input required before publication")).toBe(true);
  });

  it("detects when the policy editor matches the published live wording", () => {
    const published = {
      title: "Privacy notice",
      body: "Approved privacy wording for customers.",
      status: "published" as const,
      version: "1.0",
      publishedAt: "2026-12-21T00:00:00.000Z",
      updatedAt: "2026-12-21T00:00:00.000Z",
      ownerApprovalStatus: "approved" as const,
      publicationStatus: "published" as const,
    };
    expect(
      policyFormMatchesPublished(published, {
        title: "Privacy notice",
        body: "Approved privacy wording for customers.",
        version: "1.0",
      }),
    ).toBe(true);
    expect(
      policyFormMatchesPublished(published, {
        title: "Privacy notice",
        body: "Approved privacy wording for customers with an update.",
        version: "1.0",
      }),
    ).toBe(false);
    expect(
      policyFormMatchesPublished(published, {
        title: "Privacy notice",
        body: "Approved privacy wording for customers.",
        version: "1.1",
      }),
    ).toBe(false);
  });
});
