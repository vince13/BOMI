import {
  parseWebsiteCommerce,
  resolveDiscoveredImageDisplayUrl,
  sanitizeDiscoveredHours,
} from "./storefront-website-commerce";

const SCRIPT = `
let s=[{id:"prod-party-jollof",slug:"party-jollof-rice",name:"Party Jollof Rice",shortDescription:"Smoky tomato rice with your choice of protein.",description:"Our sample party-style jollof is cooked with a rich tomato base.",categoryId:"rice",kind:"restaurant",price:65e4,currency:"NGN",image:{src:"/images/jollof-rice.jpg",alt:"Rice and browned chicken portions on a white plate"},availability:"available",availabilityNote:"Made to order",variations:[o("Protein",[["Chicken",15e4],["Beef",15e4],["Grilled fish",2e5]]),o("Portion",[["Regular",0],["Large",15e4]])],tags:["bestseller"],featured:!0,servingNote:"Serves one"},{id:"prod-classic-loaf",slug:"classic-sandwich-loaf",name:"Classic Sandwich Loaf",shortDescription:"A sliced white loaf.",description:"A soft white sandwich loaf.",categoryId:"loaves",kind:"bread",price:25e4,currency:"NGN",image:{src:"/images/wholegrain-loaf.jpg",alt:"A rectangular white sandwich loaf"},availability:"available",availabilityNote:"Baked fresh daily",variations:[o("Size",[["Small",0],["Family",7e4]])]},{id:"prod-wedding-cake",slug:"wedding-and-event-cake",name:"Wedding & Event Cake",shortDescription:"A tiered statement cake designed after consultation.",description:"An elegant sample category for weddings and large occasions.",categoryId:"event-cakes",kind:"cake",price:15e7,currency:"NGN",image:{src:"/images/wedding-cake.jpg",alt:"A tiered white wedding cake decorated with flowers"},gallery:[{src:"/images/celebration-cake.jpg",alt:"Alternative design inspiration: a single-tier chocolate drip cake with piped swirls"},{src:"/images/vanilla-cake.jpg",alt:"Alternative design inspiration: a colourful sprinkle-finished layer cake"}],galleryNote:"Design inspiration only.",availability:"pre-order",availabilityNote:"Consultation required",enquiryOnly:!0,featured:!0,tags:["enquiry","consultation"]}];
let cats=[{id:"rice",name:"Rice dishes",description:"Fragrant rice favourites, made to order.",kind:"all",sortOrder:30},{id:"loaves",name:"Everyday loaves",description:"Soft, reliable loaves for the family table.",kind:"bread",sortOrder:110}];
let V=[{id:"collection",name:"Collect from D Sams",description:"Pick up your order from the confirmed business location.",charge:0,estimatedTime:"Sample preparation time: 30–45 minutes"},{id:"delivery",name:"Local delivery",description:"Sample delivery option. Final areas and charges must be confirmed by the business.",charge:25e4,estimatedTime:"Sample estimate: 45–75 minutes"}];
`;

describe("existing website commerce discovery", () => {
  it("reads products, variants, prices, media, fulfilment, hours and draft policies", () => {
    const commerce = parseWebsiteCommerce({
      websiteUrl: "https://dsamsovenandtable.com",
      pages: {
        "/contact": "<html><body><h2>Opening hours</h2><p>Hours to be confirmed</p></body></html>",
        "/privacy":
          "<html><title>Privacy notice (Draft)</title><body><h1>Privacy notice</h1><p>Draft structure only</p></body></html>",
        "/terms": "<html><title>Terms of use (Draft)</title><body>Draft structure only</body></html>",
        "/refunds":
          "<html><title>Refunds (Draft)</title><body>Draft structure only</body></html>",
        "/allergens":
          "<html><title>Allergens (Draft)</title><body>Draft structure only</body></html>",
        "/api/storefront/status":
          '{"configured":true,"connected":false,"catalogueAvailable":false,"state":"storefront_unavailable"}',
        "/_next/static/chunks/catalogue.js": SCRIPT,
      },
    });

    expect(commerce.products).toHaveLength(3);
    expect(commerce.products[0]?.slug).toBe("party-jollof-rice");
    expect(commerce.products[0]?.priceMinor).toBe(650000);
    expect(commerce.products[0]?.imageUrl).toBe("https://dsamsovenandtable.com/images/jollof-rice.jpg");
    expect(commerce.products[0]?.availabilityStatus).toBe("made_to_order");
    expect(commerce.products[0]?.variants).toHaveLength(6);
    expect(commerce.products[0]?.variants.find((variant) => variant.name === "Chicken / Regular")?.priceMinor).toBe(
      800000,
    );
    expect(commerce.products[0]?.variants.find((variant) => variant.name === "Grilled fish / Large")?.priceMinor).toBe(
      1000000,
    );
    expect(commerce.products[0]?.images).toHaveLength(1);
    expect(commerce.products[0]?.featured).toBe(true);
    expect(commerce.products[0]?.servingNote).toBe("Serves one");
    expect(commerce.products[1]?.variants).toHaveLength(2);
    expect(commerce.products[2]?.images.map((image) => image.src)).toEqual([
      "/images/wedding-cake.jpg",
      "/images/celebration-cake.jpg",
      "/images/vanilla-cake.jpg",
    ]);
    expect(commerce.products[2]?.enquiryOnly).toBe(true);
    expect(commerce.products[2]?.availabilityStatus).toBe("preorder");
    expect(commerce.categories.map((category) => category.slug)).toEqual(["rice", "loaves"]);
    expect(commerce.fulfilment).toHaveLength(2);
    expect(commerce.fulfilment[1]?.chargeMinor).toBe(250000);
    expect(commerce.hoursNote).toBe("Hours to be confirmed");
    const confirmed = parseWebsiteCommerce({
      websiteUrl: "https://dsamsovenandtable.com",
      pages: {
        "/contact": "<html><body><h2>Opening hours</h2><p>8:00am to 11:00pm</p></body></html>",
      },
    });
    expect(confirmed.hoursNote).toBe("8:00am to 11:00pm");
    const polluted = parseWebsiteCommerce({
      websiteUrl: "https://dsamsovenandtable.com",
      pages: {
        "/contact":
          '<html><body><h2>Opening hours</h2><p>8:00am to 11:00pm</p><script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite"}</script></body></html>',
      },
    });
    expect(polluted.hoursNote).toBe("8:00am to 11:00pm");
    expect(
      sanitizeDiscoveredHours(
        'Opening hours and fulfilment details appear only after business approval."},{"@context":"https://schema.org"',
      ),
    ).toBe("");
    expect(commerce.policies).toHaveLength(4);
    expect(commerce.policies.every((policy) => policy.draft)).toBe(true);
    expect(commerce.publicationState).toBe("unpublished");
    expect(commerce.source).toBe("website_script");
  });

  it("unwraps storefront media proxy tokens to direct website photograph URLs", () => {
    const token = Buffer.from(
      "https://dsamsovenandtable.com/images/milk-bread.jpg",
      "utf8",
    ).toString("base64url");
    const src = `/api/storefront/media/${token}`;
    expect(resolveDiscoveredImageDisplayUrl("https://dsamsovenandtable.com", src)).toBe(
      "https://dsamsovenandtable.com/images/milk-bread.jpg",
    );

    const commerce = parseWebsiteCommerce({
      websiteUrl: "https://dsamsovenandtable.com",
      pages: {
        "/api/storefront/catalogue": JSON.stringify({
          products: [
            {
              slug: "weekend-bread-box",
              name: "Weekend Bread Box",
              price: 10000,
              image: { src, alt: "Bread box" },
            },
          ],
        }),
      },
    });
    expect(commerce.products[0]?.imageUrl).toBe(
      "https://dsamsovenandtable.com/images/milk-bread.jpg",
    );
    expect(commerce.source).toBe("catalogue_api");
  });
});
