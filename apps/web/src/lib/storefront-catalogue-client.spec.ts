import { parseCsvProducts, slugifyProduct } from "./storefront-catalogue-client";

describe("catalogue CSV import", () => {
  it("parses a menu CSV into product rows with prices in minor units", () => {
    const rows = parseCsvProducts(
      "name,price,category,description,image\nSmoked Jollof Rice,8500,mains,Slow-cooked,\nSuya,7000,grill,Charred,",
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      name: "Smoked Jollof Rice",
      slug: "smoked-jollof-rice",
      categorySlug: "mains",
      priceMinor: 850_000,
    });
  });

  it("rejects missing headers and invalid prices", () => {
    expect(() => parseCsvProducts("price,category\n100,mains")).toThrow(/name column/);
    expect(() => parseCsvProducts("name,price\nJollof,not-a-price")).toThrow(/invalid price/);
  });

  it("generates safe slugs", () => {
    expect(slugifyProduct("  Smoked Jollof — House Special! ")).toBe("smoked-jollof-house-special");
  });
});
