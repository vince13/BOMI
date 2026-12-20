import {
  existingWebsiteUrl,
  hostnameFromWebsiteUrl,
  resolveWebsiteOnboardingRoute,
  samePhone,
} from "./storefront-onboarding-route";

const domains = [{ hostname: "dsamsovenandtable.com", isPrimary: true, status: "active" }];

describe("website onboarding route", () => {
  it("keeps an explicit stored route", () => {
    expect(
      resolveWebsiteOnboardingRoute({
        name: "D Sams Oven & Table",
        slug: "d-sams-oven-and-table",
        publicConfig: { websiteOnboardingRoute: "existing_website" },
        domains,
      }),
    ).toBe("existing_website");
    expect(
      resolveWebsiteOnboardingRoute({
        name: "Acceptance Atelier",
        slug: "acceptance-atelier",
        publicConfig: { websiteOnboardingRoute: "new_website" },
        domains: [{ hostname: "atelier.example.test", isPrimary: true, status: "active" }],
      }),
    ).toBe("new_website");
  });

  it("infers an existing website from a retained domain, not from a domain alone", () => {
    expect(
      resolveWebsiteOnboardingRoute({
        name: "D Sams Oven & Table",
        slug: "d-sams-oven-and-table",
        publicConfig: { retainExistingWebsiteImagery: true },
        domains,
      }),
    ).toBe("existing_website");
    expect(
      resolveWebsiteOnboardingRoute({
        name: "Acceptance Atelier",
        slug: "acceptance-atelier",
        publicConfig: { tagline: "A neighbourhood kitchen" },
        domains: [{ hostname: "atelier.example.test", isPrimary: true, status: "active" }],
      }),
    ).toBe("new_website");
  });

  it("does not ask for a website URL that is already stored", () => {
    expect(
      existingWebsiteUrl({
        name: "D Sams Oven & Table",
        slug: "d-sams-oven-and-table",
        publicConfig: { existingWebsiteUrl: "https://dsamsovenandtable.com/" },
        domains,
      }),
    ).toBe("https://dsamsovenandtable.com");
  });

  it("rejects local or incomplete website addresses", () => {
    expect(hostnameFromWebsiteUrl("https://dsamsovenandtable.com")).toBe("dsamsovenandtable.com");
    expect(hostnameFromWebsiteUrl("localhost")).toBeNull();
    expect(hostnameFromWebsiteUrl("http://127.0.0.1")).toBeNull();
  });

  it("treats spaced and compact phone numbers as the same contact", () => {
    expect(samePhone("070 483 11757", "07048311757 ")).toBe(true);
  });
});
