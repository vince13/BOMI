import {
  hoursAreConfirmed,
  readWebsitePolicies,
  savedOpeningHours,
} from "./storefront-site-content";

describe("storefront site content helpers", () => {
  it("treats saved hours as confirmed and ignores the website placeholder", () => {
    expect(savedOpeningHours({ openingHoursNote: "8:00am to 11:00pm" })).toBe("8:00am to 11:00pm");
    expect(hoursAreConfirmed("8:00am to 11:00pm")).toBe(true);
    expect(hoursAreConfirmed("Hours to be confirmed")).toBe(false);
  });

  it("reads only stored website policies", () => {
    const policies = readWebsitePolicies({
      websitePolicies: {
        privacy: {
          title: "Privacy notice",
          body: "Approved privacy wording for customers.",
          status: "published",
          version: "1.1",
          publishedAt: "2026-12-21T00:00:00.000Z",
        },
      },
    });
    expect(policies.privacy?.status).toBe("published");
    expect(policies.terms).toBeUndefined();
  });
});
