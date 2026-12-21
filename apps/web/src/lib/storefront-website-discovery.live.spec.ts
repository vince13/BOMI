import { discoverExistingWebsite } from "./storefront-website-discovery.server";

const live = process.env.BOMI_LIVE_WEBSITE_DISCOVERY === "1";

(live ? describe : describe.skip)("live existing website discovery", () => {
  it("reads D Sams identity without treating unpublished commerce as approved", async () => {
    const discovery = await discoverExistingWebsite("https://dsamsovenandtable.com");
    expect(discovery).not.toBeNull();
    expect(discovery?.reachable).toBe(true);
    expect(discovery?.businessName.toLowerCase()).toContain("d sams");
    expect(discovery?.contactEmail).toBe("hello@dsamsovenandtable.com");
    expect(discovery?.contactPhone.replace(/\D/g, "")).toContain("7048311757");
    expect(discovery?.address.toLowerCase()).toContain("okposi");
    expect(discovery?.connection?.configured).toBe(true);
    expect(discovery?.connection?.connected).toBe(false);
    expect(discovery?.policyPages.some((page) => page.draft)).toBe(true);
    expect(discovery?.contactPhone).toBe("070 483 11757");
    expect(discovery?.commerce.products.length).toBeGreaterThanOrEqual(30);
    expect(discovery?.commerce.products[0]?.variants.length).toBeGreaterThan(0);
    expect(
      discovery?.commerce.products.find((product) => product.slug === "wedding-and-event-cake")?.images.length,
    ).toBe(3);
    expect(discovery?.commerce.fulfilment.length).toBeGreaterThan(0);
    expect(discovery?.commerce.hoursNote.toLowerCase()).toMatch(
      /hours to be confirmed|\d{1,2}:\d{2}\s*(am|pm)\s+to\s+\d{1,2}:\d{2}\s*(am|pm)/i,
    );
    expect(discovery?.commerce.hoursNote).not.toMatch(/schema\.org|@context/i);
    expect(discovery?.commerce.publicationState).toBe("unpublished");
  }, 45_000);
});
