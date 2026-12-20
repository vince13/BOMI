import { parseWebsiteDiscovery } from "./storefront-website-discovery.server";

describe("existing website discovery", () => {
  it("reuses published identity without treating draft policies as approved", () => {
    const discovery = parseWebsiteDiscovery({
      websiteUrl: "https://dsamsovenandtable.com",
      hostname: "dsamsovenandtable.com",
      pages: {
        "/": `<html><head><title>D Sams Oven & Table | Bakery</title>
          <meta name="description" content="Bakery, restaurant and celebration kitchen in Okposi." />
          </head><body>
          <a href="/menu">Menu</a>
          <a href="/privacy">Privacy</a>
          <p>Find us in Court Area Okposi, Ohaozara LGA, Ebonyi State.</p>
          <p>070 483 11757</p>
          <a href="mailto:hello@dsamsovenandtable.com">Email</a>
          </body></html>`,
        "/privacy": "<html><title>Privacy notice (Draft)</title><p>Draft structure only</p></html>",
        "/sitemap.xml":
          "<urlset><url><loc>https://dsamsovenandtable.com/</loc></url><url><loc>https://dsamsovenandtable.com/menu</loc></url></urlset>",
        "/api/storefront/status":
          '{"configured":true,"connected":false,"catalogueAvailable":false,"state":"storefront_unavailable"}',
      },
    });
    expect(discovery.businessName).toContain("D Sams Oven & Table");
    expect(discovery.contactEmail).toBe("hello@dsamsovenandtable.com");
    expect(discovery.contactPhone).toBe("070 483 11757");
    expect(discovery.address).toContain("Court Area Okposi");
    expect(discovery.connection?.configured).toBe(true);
    expect(discovery.connection?.connected).toBe(false);
    expect(discovery.policyPages[0]?.draft).toBe(true);
    expect(discovery.fields.find((field) => field.key === "policies")?.classification).toBe(
      "needs_confirmation",
    );
    expect(discovery.fields.find((field) => field.key === "connection")?.classification).toBe(
      "bomi_integration",
    );
  });
});
