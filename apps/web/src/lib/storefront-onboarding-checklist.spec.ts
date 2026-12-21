import { checklistForRoute } from "./storefront-onboarding-checklist";
import type { WorkspaceStorefront } from "./storefront-workspace.server";

function storefront(overrides: Partial<WorkspaceStorefront> = {}): WorkspaceStorefront {
  return {
    id: "127c440f-a853-4794-a00b-53dacaed8564",
    tenantId: "b98b020f-3696-4309-bf8d-30870d0890fa",
    businessId: "4f7342ef-3379-48dc-94df-ec7c6329c752",
    businessName: "D Sams Oven & Table",
    legalEntityName: "D Sams Oven & Table",
    branchId: null,
    name: "D Sams Oven & Table",
    slug: "d-sams-oven-and-table",
    status: "active",
    publicationState: "unpublished",
    defaultCurrency: "NGN",
    timeZone: "Africa/Lagos",
    publicConfig: {
      contactEmail: "hello@dsamsovenandtable.com",
      address: "Court Area Okposi",
      retainExistingWebsiteImagery: true,
    },
    capabilities: [],
    domains: [{ id: "domain-1", hostname: "dsamsovenandtable.com", isPrimary: true, status: "active" }],
    createdAt: "2026-12-20T00:00:00.000Z",
    updatedAt: "2026-12-20T00:00:00.000Z",
    ...overrides,
  };
}

describe("route-aware onboarding checklist", () => {
  it("keeps new-website presentation requirements", () => {
    const steps = checklistForRoute({
      storefront: storefront({
        publicConfig: {
          contactEmail: "hello@acceptance.test",
          address: "12 Market Lane",
          websiteOnboardingRoute: "new_website",
        },
        domains: [],
      }),
      products: [],
      zones: [],
      policies: [],
      catalogue: [],
      credentialsActive: false,
      discovery: null,
    });
    expect(steps.map((step) => step.id)).toEqual([
      "identity",
      "appearance",
      "catalogue",
      "delivery",
      "policy",
      "publish",
    ]);
    expect(steps.find((step) => step.id === "appearance")?.complete).toBe(false);
  });

  it("does not require an existing website to recreate appearance", () => {
    const steps = checklistForRoute({
      storefront: storefront(),
      products: [],
      zones: [],
      policies: [],
      catalogue: [],
      credentialsActive: true,
      discovery: {
        websiteUrl: "https://dsamsovenandtable.com",
        hostname: "dsamsovenandtable.com",
        reachable: true,
        businessName: "D Sams Oven & Table",
        tagline: "",
        description: "",
        contactEmail: "hello@dsamsovenandtable.com",
        contactPhone: "070 483 11757",
        address: "Court Area Okposi, Ohaozara LGA, Ebonyi State",
        logoHint: "/favicon.ico",
        routes: ["/", "/menu"],
        productUrls: [],
        policyPages: [{ type: "privacy", url: "https://dsamsovenandtable.com/privacy", draft: true }],
        connection: {
          configured: true,
          connected: false,
          catalogueAvailable: false,
          state: "storefront_unavailable",
        },
        commerce: {
          products: [],
          categories: [],
          fulfilment: [],
          policies: [],
          hoursNote: "",
          publicationState: "unpublished",
          source: "none",
        },
        fields: [],
        fetchedAt: "2026-12-20T00:00:00.000Z",
      },
    });
    expect(steps.map((step) => step.id)).toEqual([
      "website",
      "identity",
      "connection",
      "catalogue",
      "delivery",
      "policy",
      "publish",
    ]);
    expect(steps.find((step) => step.id === "website")?.complete).toBe(true);
    expect(steps.find((step) => step.id === "identity")?.complete).toBe(true);
    expect(steps.find((step) => step.id === "connection")?.complete).toBe(true);
    expect(steps.find((step) => step.id === "catalogue")?.complete).toBe(false);
    expect(steps.find((step) => step.id === "publish")?.complete).toBe(false);
  });
});
