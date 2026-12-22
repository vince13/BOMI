export interface DiscoveredWebsiteVariant {
  name: string;
  sku: string;
  optionValues: Record<string, string>;
  priceMinor: number;
}

export interface DiscoveredWebsiteImage {
  src: string;
  alt: string;
  url: string;
}

export interface DiscoveredWebsiteProduct {
  websiteProductId: string;
  slug: string;
  name: string;
  description: string;
  shortDescription: string;
  categoryId: string;
  categoryName: string;
  kind: string;
  priceMinor: number;
  currency: string;
  imageSrc: string;
  imageAlt: string;
  imageUrl: string;
  images: DiscoveredWebsiteImage[];
  galleryNote: string;
  tags: string[];
  mealPeriods: string[];
  featured: boolean;
  bestseller: boolean;
  enquiryOnly: boolean;
  servingNote: string;
  defaultVariantId: string;
  availability: string;
  availabilityNote: string;
  availabilityStatus: "in_stock" | "out_of_stock" | "preorder" | "made_to_order";
  variants: DiscoveredWebsiteVariant[];
}

export interface DiscoveredWebsiteCategory {
  id: string;
  slug: string;
  name: string;
  description: string;
  position: number;
}

export interface DiscoveredWebsiteFulfilment {
  id: string;
  name: string;
  description: string;
  chargeMinor: number;
  estimatedTime: string;
  method: "collection" | "delivery" | "other";
}

export interface DiscoveredWebsitePolicy {
  type: "privacy" | "terms" | "returns" | "allergens";
  url: string;
  draft: boolean;
  title: string;
  text: string;
}

export interface DiscoveredWebsiteCommerce {
  products: DiscoveredWebsiteProduct[];
  categories: DiscoveredWebsiteCategory[];
  fulfilment: DiscoveredWebsiteFulfilment[];
  policies: DiscoveredWebsitePolicy[];
  hoursNote: string;
  publicationState: "published" | "unpublished" | "unknown";
  source: "catalogue_api" | "website_script" | "html" | "none";
}

const PRODUCT_START = /\{id:"(prod-[^"]+|[^"]+)",slug:"([a-z0-9-]+)",name:"/g;

export function emptyWebsiteCommerce(): DiscoveredWebsiteCommerce {
  return {
    products: [],
    categories: [],
    fulfilment: [],
    policies: [],
    hoursNote: "",
    publicationState: "unknown",
    source: "none",
  };
}

export function parseWebsiteCommerce(input: {
  websiteUrl: string;
  pages: Record<string, string | null>;
}): DiscoveredWebsiteCommerce {
  const html = Object.entries(input.pages)
    .filter(([path, page]) => Boolean(page) && !path.endsWith(".js") && path !== "/api/storefront/catalogue")
    .map(([, page]) => page)
    .join("\n");
  const scripts = Object.entries(input.pages)
    .filter(([path, page]) => Boolean(page) && path.endsWith(".js"))
    .map(([, page]) => page as string);
  const catalogueApi = parseCatalogueApi(input.pages["/api/storefront/catalogue"] ?? "", input.websiteUrl);
  const scriptCommerce = parseScriptCommerce(scripts.join("\n"), input.websiteUrl);
  const products = catalogueApi.products.length > 0 ? catalogueApi.products : scriptCommerce.products;
  const categories =
    catalogueApi.categories.length > 0 ? catalogueApi.categories : scriptCommerce.categories;
  const fulfilment = scriptCommerce.fulfilment;
  const policies = parsePolicyPages(input.websiteUrl, input.pages);
  const hoursNote = parseHoursNote(input.pages, html);
  const publicationState = parsePublicationState(input.pages["/api/storefront/status"] ?? "", html);
  return {
    products,
    categories,
    fulfilment,
    policies,
    hoursNote,
    publicationState,
    source:
      catalogueApi.products.length > 0
        ? "catalogue_api"
        : products.length > 0
          ? "website_script"
          : policies.length > 0 || fulfilment.length > 0 || hoursNote
            ? "html"
            : "none",
  };
}

function parseCatalogueApi(raw: string, websiteUrl: string): {
  products: DiscoveredWebsiteProduct[];
  categories: DiscoveredWebsiteCategory[];
} {
  if (!raw.trim().startsWith("{") && !raw.trim().startsWith("[")) {
    return { products: [], categories: [] };
  }
  try {
    const parsed = JSON.parse(raw) as { products?: unknown; categories?: unknown };
    const products = Array.isArray(parsed.products)
      ? parsed.products
          .map((item) => productFromUnknown(item, websiteUrl, []))
          .filter((item): item is DiscoveredWebsiteProduct => Boolean(item))
      : [];
    const categories = Array.isArray(parsed.categories)
      ? parsed.categories
          .map(categoryFromUnknown)
          .filter((item): item is DiscoveredWebsiteCategory => Boolean(item))
      : [];
    return { products, categories };
  } catch {
    return { products: [], categories: [] };
  }
}

function parseScriptCommerce(script: string, websiteUrl: string): {
  products: DiscoveredWebsiteProduct[];
  categories: DiscoveredWebsiteCategory[];
  fulfilment: DiscoveredWebsiteFulfilment[];
} {
  if (!script) return { products: [], categories: [], fulfilment: [] };
  const categories = parseScriptCategories(script);
  const products = parseScriptProducts(script, websiteUrl, categories);
  return {
    products,
    categories,
    fulfilment: parseScriptFulfilment(script),
  };
}

function parseScriptProducts(
  script: string,
  websiteUrl: string,
  categories: DiscoveredWebsiteCategory[],
): DiscoveredWebsiteProduct[] {
  const starts = [...script.matchAll(PRODUCT_START)];
  const products: DiscoveredWebsiteProduct[] = [];
  for (let index = 0; index < starts.length; index += 1) {
    const start = starts[index]?.index ?? 0;
    const end = starts[index + 1]?.index ?? Math.min(script.length, start + 4000);
    const block = script.slice(start, end);
    const product = productFromScriptBlock(block, websiteUrl, categories);
    if (product) products.push(product);
  }
  return uniqueBy(products, (product) => product.slug);
}

function productFromScriptBlock(
  block: string,
  websiteUrl: string,
  categories: DiscoveredWebsiteCategory[],
): DiscoveredWebsiteProduct | null {
  const websiteProductId = first(block, /id:"([^"]+)"/);
  const slug = first(block, /slug:"([^"]+)"/);
  const name = first(block, /name:"([^"]+)"/);
  if (!slug || !name) return null;
  const priceMinor = jsNumber(first(block, /price:([0-9.eE+-]+)/));
  const imageSrc = first(block, /image:\{src:"([^"]+)"/);
  const imageAlt = first(block, /image:\{src:"[^"]+",alt:"([^"]+)"/);
  const availability = first(block, /availability:"([^"]+)"/) || "available";
  const availabilityNote = first(block, /availabilityNote:"([^"]+)"/);
  const categoryId = first(block, /categoryId:"([^"]+)"/);
  const categoryName = categories.find((category) => category.id === categoryId)?.name ?? categoryId;
  const variants = variantsFromBlock(block, slug, priceMinor);
  const images = imagesFromScriptBlock(block, websiteUrl, imageSrc, imageAlt, name);
  return {
    websiteProductId,
    slug,
    name: decodeJs(name),
    description: decodeJs(first(block, /description:"([^"]*)"/)),
    shortDescription: decodeJs(first(block, /shortDescription:"([^"]*)"/)),
    categoryId,
    categoryName,
    kind: first(block, /kind:"([^"]+)"/),
    priceMinor,
    currency: first(block, /currency:"([^"]+)"/) || "NGN",
    imageSrc,
    imageAlt: decodeJs(imageAlt),
    imageUrl: resolveDiscoveredImageDisplayUrl(websiteUrl, imageSrc),
    images,
    galleryNote: decodeJs(first(block, /galleryNote:"([^"]*)"/)),
    tags: stringList(block, /tags:\[(.*?)\]/),
    mealPeriods: stringList(block, /mealPeriods:\[(.*?)\]/),
    featured: flag(block, "featured"),
    bestseller: flag(block, "bestseller"),
    enquiryOnly: flag(block, "enquiryOnly"),
    servingNote: decodeJs(first(block, /servingNote:"([^"]*)"/)),
    defaultVariantId: first(block, /defaultVariantId:"([^"]*)"/),
    availability,
    availabilityNote: decodeJs(availabilityNote),
    availabilityStatus: mapAvailability(availability, availabilityNote),
    variants,
  };
}

function variantsFromBlock(
  block: string,
  slug: string,
  basePriceMinor: number,
): DiscoveredWebsiteVariant[] {
  const groups = [...block.matchAll(/o\("([^"]+)",\[(.*?)\]\)/g)].map((match) => ({
    name: match[1] ?? "Option",
    options: [...(match[2] ?? "").matchAll(/\["([^"]+)",([0-9.eE+-]+)\]/g)].map((option) => ({
      name: option[1] ?? "Option",
      delta: jsNumber(option[2] ?? "0"),
    })),
  }));
  if (groups.length === 0) {
    return [
      {
        name: "Standard",
        sku: skuFor(slug, 0),
        optionValues: {},
        priceMinor: basePriceMinor,
      },
    ];
  }
  const combinations = cartesian(groups);
  return combinations.slice(0, 50).map((combination, index) => ({
    name: combination.map((entry) => entry.option).join(" / "),
    sku: skuFor(slug, index),
    optionValues: Object.fromEntries(combination.map((entry) => [entry.group, entry.option])),
    priceMinor: basePriceMinor + combination.reduce((total, entry) => total + entry.delta, 0),
  }));
}

function parseScriptCategories(script: string): DiscoveredWebsiteCategory[] {
  const matches = [
    ...script.matchAll(
      /\{id:"([^"]+)",name:"([^"]+)",description:"([^"]*)",kind:"[^"]+",sortOrder:([0-9.eE+-]+)\}/g,
    ),
  ];
  return uniqueBy(
    matches.map((match) => ({
      id: match[1] ?? "",
      slug: match[1] ?? "",
      name: decodeJs(match[2] ?? ""),
      description: decodeJs(match[3] ?? ""),
      position: Math.max(0, Math.round(jsNumber(match[4] ?? "0"))),
    })),
    (category) => category.slug,
  ).filter((category) => category.slug.length >= 2);
}

function parseScriptFulfilment(script: string): DiscoveredWebsiteFulfilment[] {
  const matches = [
    ...script.matchAll(
      /\{id:"([^"]+)",name:"([^"]+)",description:"([^"]*)",charge:([0-9.eE+-]+),estimatedTime:"([^"]*)"\}/g,
    ),
  ];
  return matches.map((match) => {
    const id = match[1] ?? "";
    return {
      id,
      name: decodeJs(match[2] ?? ""),
      description: decodeJs(match[3] ?? ""),
      chargeMinor: jsNumber(match[4] ?? "0"),
      estimatedTime: decodeJs(match[5] ?? ""),
      method: id === "collection" ? "collection" : id === "delivery" ? "delivery" : "other",
    };
  });
}

function parsePolicyPages(
  websiteUrl: string,
  pages: Record<string, string | null>,
): DiscoveredWebsitePolicy[] {
  const mapping: Array<{ type: DiscoveredWebsitePolicy["type"]; path: string }> = [
    { type: "privacy", path: "/privacy" },
    { type: "terms", path: "/terms" },
    { type: "returns", path: "/refunds" },
    { type: "allergens", path: "/allergens" },
  ];
  return mapping.flatMap((entry) => {
    const html = pages[entry.path];
    if (!html) return [];
    const title = first(html, /<title>([^<]+)<\/title>/i).replace(/\s+\|\s+.*$/, "");
    return [
      {
        type: entry.type,
        url: `${websiteUrl}${entry.path}`,
        draft: /draft|awaiting|placeholder|not yet|owner input required/i.test(html),
        title: title || entry.type,
        text: htmlToText(html).slice(0, 4000),
      },
    ];
  });
}

function parseHoursNote(
  pages: Record<string, string | null | undefined>,
  fallbackHtml: string,
): string {
  const contactHtml = pages["/contact"] ?? "";
  const sourceHtml = contactHtml.trim().length > 0 ? contactHtml : fallbackHtml;
  const text = htmlToText(sourceHtml);
  return sanitizeDiscoveredHours(text) || hoursNoteFallback(sourceHtml, text);
}

function hoursNoteFallback(sourceHtml: string, text: string): string {
  if (/hours to be confirmed/i.test(sourceHtml) || /hours to be confirmed/i.test(text)) {
    return "Hours to be confirmed";
  }
  return "";
}

/** Keep only a short, human-readable hours note. Drop JSON-LD and scraped page debris. */
export function sanitizeDiscoveredHours(value: string): string {
  const raw = value.replace(/\s+/g, " ").trim();
  if (!raw) return "";
  const timeRange = raw.match(
    /\b\d{1,2}:\d{2}\s*(?:am|pm)\s+to\s+\d{1,2}:\d{2}\s*(?:am|pm)\b/i,
  );
  if (timeRange?.[0]) return timeRange[0].replace(/\s+/g, " ");
  if (/hours to be confirmed/i.test(raw)) return "Hours to be confirmed";
  const withoutJson = raw
    .replace(/\{[\s\S]*$/, " ")
    .replace(/\[[\s\S]*$/, " ")
    .replace(/["']?@context["']?\s*:.*/i, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!withoutJson || withoutJson.length > 80) return "";
  if (/[{}[\]@]|schema\.org|WebSite|OpeningHoursSpecification/i.test(withoutJson)) return "";
  return withoutJson;
}

function parsePublicationState(
  statusRaw: string,
  html: string,
): DiscoveredWebsiteCommerce["publicationState"] {
  try {
    const status = JSON.parse(statusRaw) as { catalogueAvailable?: boolean; connected?: boolean };
    if (status.catalogueAvailable === true && status.connected === true) return "published";
    if (statusRaw) return "unpublished";
  } catch {
    // Fall through to HTML wording.
  }
  if (/online ordering is not open|catalogue is unavailable|not published/i.test(html)) {
    return "unpublished";
  }
  return "unknown";
}

function productFromUnknown(
  value: unknown,
  websiteUrl: string,
  categories: DiscoveredWebsiteCategory[],
): DiscoveredWebsiteProduct | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const slug = typeof row.slug === "string" ? row.slug : "";
  const name = typeof row.name === "string" ? row.name : "";
  if (!slug || !name) return null;
  const image = row.image && typeof row.image === "object" ? (row.image as Record<string, unknown>) : {};
  const imageSrc = typeof image.src === "string" ? image.src : typeof row.imageUrl === "string" ? row.imageUrl : "";
  const imageAlt = typeof image.alt === "string" ? image.alt : name;
  const priceMinor = typeof row.price === "number" ? row.price : typeof row.priceMinor === "number" ? row.priceMinor : 0;
  const availability = typeof row.availability === "string" ? row.availability : "available";
  const availabilityNote = typeof row.availabilityNote === "string" ? row.availabilityNote : "";
  const categoryId = typeof row.categoryId === "string" ? row.categoryId : "";
  const images = imagesFromUnknown(row, websiteUrl, imageSrc, imageAlt);
  return {
    websiteProductId: typeof row.id === "string" ? row.id : slug,
    slug,
    name,
    description: typeof row.description === "string" ? row.description : "",
    shortDescription: typeof row.shortDescription === "string" ? row.shortDescription : "",
    categoryId,
    categoryName: categories.find((category) => category.id === categoryId)?.name ?? categoryId,
    kind: typeof row.kind === "string" ? row.kind : "",
    priceMinor,
    currency: typeof row.currency === "string" ? row.currency : "NGN",
    imageSrc,
    imageAlt,
    imageUrl: resolveDiscoveredImageDisplayUrl(websiteUrl, imageSrc),
    images,
    galleryNote: typeof row.galleryNote === "string" ? row.galleryNote : "",
    tags: Array.isArray(row.tags) ? row.tags.filter((tag): tag is string => typeof tag === "string") : [],
    mealPeriods: Array.isArray(row.mealPeriods)
      ? row.mealPeriods.filter((period): period is string => typeof period === "string")
      : [],
    featured: row.featured === true,
    bestseller: row.bestseller === true,
    enquiryOnly: row.enquiryOnly === true,
    servingNote: typeof row.servingNote === "string" ? row.servingNote : "",
    defaultVariantId: typeof row.defaultVariantId === "string" ? row.defaultVariantId : "",
    availability,
    availabilityNote,
    availabilityStatus: mapAvailability(availability, availabilityNote),
    variants: variantsFromUnknown(row, slug, priceMinor),
  };
}

function categoryFromUnknown(value: unknown): DiscoveredWebsiteCategory | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const id = typeof row.id === "string" ? row.id : typeof row.slug === "string" ? row.slug : "";
  const name = typeof row.name === "string" ? row.name : "";
  if (!id || !name) return null;
  return {
    id,
    slug: id,
    name,
    description: typeof row.description === "string" ? row.description : "",
    position: typeof row.sortOrder === "number" ? row.sortOrder : 0,
  };
}

function mapAvailability(
  availability: string,
  note: string,
): DiscoveredWebsiteProduct["availabilityStatus"] {
  if (/pre-?order/i.test(availability) || /pre-?order/i.test(note)) return "preorder";
  if (/unavailable|sold-?out|out of stock/i.test(availability)) return "out_of_stock";
  if (/made to order/i.test(note)) return "made_to_order";
  return "in_stock";
}

function imagesFromScriptBlock(
  block: string,
  websiteUrl: string,
  imageSrc: string,
  imageAlt: string,
  name: string,
): DiscoveredWebsiteImage[] {
  const images: DiscoveredWebsiteImage[] = [];
  const primarySrc = imageSrc;
  if (primarySrc) {
    images.push({
      src: primarySrc,
      alt: decodeJs(imageAlt) || name,
      url: resolveDiscoveredImageDisplayUrl(websiteUrl, primarySrc),
    });
  }
  const gallery = block.match(/gallery:\[(.*?)\]/)?.[1] ?? "";
  for (const match of gallery.matchAll(/\{src:"([^"]+)",alt:"([^"]*)"/g)) {
    const src = match[1] ?? "";
    if (!src || images.some((image) => image.src === src)) continue;
    images.push({
      src,
      alt: decodeJs(match[2] ?? "") || name,
      url: resolveDiscoveredImageDisplayUrl(websiteUrl, src),
    });
  }
  return images.filter((image) => image.url);
}

function imagesFromUnknown(
  row: Record<string, unknown>,
  websiteUrl: string,
  imageSrc: string,
  imageAlt: string,
): DiscoveredWebsiteImage[] {
  const images: DiscoveredWebsiteImage[] = [];
  if (imageSrc) {
    images.push({
      src: imageSrc,
      alt: imageAlt,
      url: resolveDiscoveredImageDisplayUrl(websiteUrl, imageSrc),
    });
  }
  if (Array.isArray(row.gallery)) {
    for (const entry of row.gallery) {
      if (!entry || typeof entry !== "object") continue;
      const image = entry as Record<string, unknown>;
      const src = typeof image.src === "string" ? image.src : "";
      if (!src || images.some((item) => item.src === src)) continue;
      images.push({
        src,
        alt: typeof image.alt === "string" ? image.alt : imageAlt,
        url: resolveDiscoveredImageDisplayUrl(websiteUrl, src),
      });
    }
  }
  return images.filter((image) => image.url);
}

function variantsFromUnknown(
  row: Record<string, unknown>,
  slug: string,
  basePriceMinor: number,
): DiscoveredWebsiteVariant[] {
  if (!Array.isArray(row.variations) || row.variations.length === 0) {
    return [{ name: "Standard", sku: skuFor(slug, 0), optionValues: {}, priceMinor: basePriceMinor }];
  }
  const groups = row.variations.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const group = entry as Record<string, unknown>;
    const name = typeof group.name === "string" ? group.name : "Option";
    const options = Array.isArray(group.options)
      ? group.options.flatMap((option) => {
          if (!option || typeof option !== "object") return [];
          const item = option as Record<string, unknown>;
          if (typeof item.name !== "string") return [];
          const delta =
            typeof item.priceDelta === "number"
              ? item.priceDelta
              : typeof item.delta === "number"
                ? item.delta
                : 0;
          return [{ name: item.name, delta }];
        })
      : [];
    return options.length > 0 ? [{ name, options }] : [];
  });
  if (groups.length === 0) {
    return [{ name: "Standard", sku: skuFor(slug, 0), optionValues: {}, priceMinor: basePriceMinor }];
  }
  return cartesian(groups)
    .slice(0, 50)
    .map((combination, index) => ({
      name: combination.map((entry) => entry.option).join(" / "),
      sku: skuFor(slug, index),
      optionValues: Object.fromEntries(combination.map((entry) => [entry.group, entry.option])),
      priceMinor: basePriceMinor + combination.reduce((total, entry) => total + entry.delta, 0),
    }));
}

function stringList(block: string, pattern: RegExp): string[] {
  const raw = block.match(pattern)?.[1] ?? "";
  return [...raw.matchAll(/"([^"]+)"/g)].map((match) => decodeJs(match[1] ?? "")).filter(Boolean);
}

function flag(block: string, key: string): boolean {
  return new RegExp(`${key}:(?:!0|true)`).test(block);
}

function cartesian(
  groups: Array<{ name: string; options: Array<{ name: string; delta: number }> }>,
): Array<Array<{ group: string; option: string; delta: number }>> {
  return groups.reduce<Array<Array<{ group: string; option: string; delta: number }>>>(
    (acc, group) => {
      if (group.options.length === 0) return acc;
      if (acc.length === 0) {
        return group.options.map((option) => [
          { group: group.name, option: option.name, delta: option.delta },
        ]);
      }
      return acc.flatMap((current) =>
        group.options.map((option) => [
          ...current,
          { group: group.name, option: option.name, delta: option.delta },
        ]),
      );
    },
    [],
  );
}

function skuFor(slug: string, index: number): string {
  return `${slug.toUpperCase().replace(/[^A-Z0-9]+/g, "-").slice(0, 24)}-${index + 1}`.slice(0, 80);
}

function absoluteUrl(websiteUrl: string, src: string): string {
  if (!src) return "";
  if (/^https:\/\//i.test(src)) return src;
  if (src.startsWith("/")) return `${websiteUrl.replace(/\/+$/, "")}${src}`;
  return "";
}

/** Resolve catalogue/BFF image paths for admin preview (unwrap media proxy tokens to /images/). */
export function resolveDiscoveredImageDisplayUrl(websiteUrl: string, src: string): string {
  if (!src) return "";
  let resolved = src;
  const token = src.match(/^\/api\/storefront\/media\/([^/?#]+)/);
  if (token?.[1]) {
    try {
      resolved = Buffer.from(token[1], "base64url").toString("utf8");
    } catch {
      return absoluteUrl(websiteUrl, src);
    }
  }
  const localPath = resolved.startsWith("/images/")
    ? resolved
    : (() => {
        try {
          const target = new URL(resolved);
          const site = new URL(websiteUrl);
          if (target.origin === site.origin && target.pathname.startsWith("/images/")) {
            return target.pathname;
          }
        } catch {
          return null;
        }
        return null;
      })();
  if (localPath) return absoluteUrl(websiteUrl, localPath);
  return absoluteUrl(websiteUrl, resolved);
}

function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function first(value: string, pattern: RegExp): string {
  return value.match(pattern)?.[1] ?? "";
}

function jsNumber(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.round(parsed) : 0;
}

function decodeJs(value: string): string {
  return value.replace(/\\"/g, '"').replace(/\\n/g, " ").trim();
}

function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const id = key(item);
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

export function formatNaira(amountMinor: number): string {
  return `₦${Math.round(amountMinor / 100).toLocaleString("en-NG")}`;
}
