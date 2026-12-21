import {
  hostnameFromWebsiteUrl,
  type DiscoveryClass,
} from "./storefront-onboarding-route";
import {
  parseWebsiteCommerce,
  sanitizeDiscoveredHours,
  type DiscoveredWebsiteCommerce,
} from "./storefront-website-commerce";

export interface DiscoveredField {
  key: string;
  label: string;
  value: string;
  classification: DiscoveryClass;
  source: string;
}

export interface WebsiteDiscovery {
  websiteUrl: string;
  hostname: string;
  reachable: boolean;
  businessName: string;
  tagline: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  logoHint: string;
  routes: string[];
  productUrls: string[];
  policyPages: Array<{ type: string; url: string; draft: boolean }>;
  connection: {
    configured: boolean;
    connected: boolean;
    catalogueAvailable: boolean;
    state: string;
  } | null;
  commerce: DiscoveredWebsiteCommerce;
  fields: DiscoveredField[];
  fetchedAt: string;
}

const FETCH_MS = 8_000;
const MAX_BYTES = 400_000;

function decode(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function sameWebsiteHost(finalUrl: string, hostname: string): boolean {
  try {
    const parsed = new URL(finalUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return host === hostname || host === `www.${hostname}` || hostname === `www.${host}`;
  } catch {
    return false;
  }
}

async function fetchText(url: string, hostname: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      method: "GET",
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_MS),
      headers: { accept: "text/html,application/json,application/xml;q=0.9,*/*;q=0.8" },
    });
    if (!response.ok) return null;
    if (!sameWebsiteHost(response.url || url, hostname)) return null;
    const buffer = Buffer.from(await response.arrayBuffer());
    return buffer.subarray(0, MAX_BYTES).toString("utf8");
  } catch {
    return null;
  }
}

function firstMatch(html: string, pattern: RegExp): string {
  const match = html.match(pattern);
  return match?.[1] ? decode(match[1]) : "";
}

function jsonLdObjects(html: string): Record<string, unknown>[] {
  const blocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const objects: Record<string, unknown>[] = [];
  for (const block of blocks) {
    try {
      const parsed: unknown = JSON.parse(block[1] ?? "");
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === "object") objects.push(item as Record<string, unknown>);
        }
      } else if (parsed && typeof parsed === "object") {
        objects.push(parsed as Record<string, unknown>);
      }
    } catch {
      // Ignore unstructured JSON-LD blocks.
    }
  }
  return objects;
}

function addressFromJsonLd(value: unknown): string {
  if (!value || typeof value !== "object") return "";
  const address = value as Record<string, unknown>;
  return [address.streetAddress, address.addressLocality, address.addressRegion]
    .filter((part) => typeof part === "string" && part.trim())
    .join(", ");
}

export function parseWebsiteDiscovery(input: {
  websiteUrl: string;
  hostname: string;
  pages: Record<string, string | null>;
}): WebsiteDiscovery {
  const html = Object.values(input.pages).filter((page): page is string => Boolean(page)).join("\n");
  const jsonLd = jsonLdObjects(html);
  const business = jsonLd.find((item) => {
    const type = item["@type"];
    const types = Array.isArray(type) ? type.map(String) : [String(type ?? "")];
    return types.some((entry) => /restaurant|bakery|organization|localbusiness|store/i.test(entry));
  });
  const title = firstMatch(html, /<title>([^<]+)<\/title>/i).replace(/\s+\|\s+.*$/, "");
  const businessName =
    (typeof business?.name === "string" && business.name) ||
    title ||
    firstMatch(html, /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i);
  const description =
    (typeof business?.description === "string" && business.description) ||
    firstMatch(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
  const contactEmail =
    (typeof business?.email === "string" && business.email) ||
    firstMatch(html, /mailto:([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/i);
  const rawPhone =
    (typeof business?.telephone === "string" && business.telephone) ||
    firstMatch(html, /tel:([+\d][\d\s()-]{6,})/i) ||
    firstMatch(html, /(\+?234[\s-]?\d{3}[\s-]?\d{3}[\s-]?\d{3,4}|0\d{2}[\s-]?\d{3}[\s-]?\d{4,5})/);
  const address =
    addressFromJsonLd(business?.address) ||
    firstMatch(html, /(?:Find us(?: in)?|Address|Located at)[:\s]+([^.<]{8,120})/i) ||
    firstMatch(html, /([A-Z][A-Za-z0-9 ,.'-]{8,80}(?:LGA|State)[^<]{0,40})/);
  const logoHint =
    firstMatch(html, /<link[^>]+rel=["'](?:icon|apple-touch-icon)["'][^>]+href=["']([^"']+)["']/i) ||
    firstMatch(html, /<img[^>]+(?:logo|brand)[^>]+src=["']([^"']+)["']/i);
  const sitemap = input.pages["/sitemap.xml"] ?? "";
  const routes = [
    ...new Set([
      ...[...html.matchAll(/href=["'](\/[a-z0-9\-/?=&]*)["']/gi)].map((match) => match[1] ?? ""),
      ...[...sitemap.matchAll(/https?:\/\/[^/]+(\/[a-z0-9\-/?=&]*)/gi)].map((match) => match[1] ?? ""),
    ]),
  ]
    .filter((path) => path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/schemas/") && !/\.(png|ico|webmanifest|svg|jpg|xml)$/i.test(path))
    .slice(0, 24);
  const commerce = parseWebsiteCommerce({
    websiteUrl: input.websiteUrl,
    pages: input.pages,
  });
  const productUrls = [
    ...new Set([
      ...[...html.matchAll(/\/products\/([a-z0-9-]+)/gi)].map((match) => `/products/${match[1]}`),
      ...[...sitemap.matchAll(/\/products\/([a-z0-9-]+)/gi)].map((match) => `/products/${match[1]}`),
      ...commerce.products.map((product) => `/products/${product.slug}`),
    ]),
  ].filter((path) => !path.includes("error-"));
  const policyPages = [
    { type: "privacy", path: "/privacy" },
    { type: "terms", path: "/terms" },
    { type: "returns", path: "/refunds" },
    { type: "allergens", path: "/allergens" },
  ]
    .filter((page) => Boolean(input.pages[page.path]) || html.includes(`href="${page.path}"`))
    .map((page) => ({
      type: page.type,
      url: `${input.websiteUrl}${page.path}`,
      draft: /draft/i.test(input.pages[page.path] ?? html),
    }));
  let connection: WebsiteDiscovery["connection"] = null;
  const statusRaw = input.pages["/api/storefront/status"];
  if (statusRaw) {
    try {
      const status = JSON.parse(statusRaw) as Record<string, unknown>;
      connection = {
        configured: status.configured === true,
        connected: status.connected === true,
        catalogueAvailable: status.catalogueAvailable === true,
        state: typeof status.state === "string" ? status.state : "unknown",
      };
    } catch {
      connection = null;
    }
  }
  const fields: DiscoveredField[] = [
    field("businessName", "Business name", businessName, "already_available", "Existing website"),
    field("contactPhone", "Contact phone", formatPhone(rawPhone), "needs_confirmation", "Existing website"),
    field("contactEmail", "Contact email", contactEmail, "needs_confirmation", "Existing website"),
    field("address", "Business address", address, "needs_confirmation", "Existing website"),
    field(
      "branding",
      "Logo and visual identity",
      logoHint && !/favicon/i.test(logoHint) ? logoHint : "Existing website branding",
      "already_available",
      "Existing website",
    ),
    field("routes", "Navigation and customer routes", routes.slice(0, 8).join(", "), "already_available", "Existing website"),
    field(
      "productUrls",
      "Existing product URLs",
      productUrls.length
        ? `${productUrls.length} product addresses found`
        : "Product pages exist; catalogue mapping still needs approval",
      productUrls.length ? "needs_confirmation" : "needs_business_input",
      "Existing website",
    ),
    field(
      "commerceProducts",
      "Website products, variants and prices",
      commerce.products.length
        ? `${commerce.products.length} products found on the existing website`
        : "",
      commerce.products.length ? "needs_confirmation" : "needs_business_input",
      "Existing website",
    ),
    field(
      "fulfilment",
      "Delivery and collection",
      commerce.fulfilment.length
        ? commerce.fulfilment
            .map((option) => `${option.name} · ${option.chargeMinor / 100} naira`)
            .join("; ")
        : "",
      commerce.fulfilment.length ? "needs_confirmation" : "needs_business_input",
      "Existing website",
    ),
    field(
      "hours",
      "Opening hours",
      sanitizeDiscoveredHours(commerce.hoursNote),
      commerce.hoursNote ? "needs_confirmation" : "needs_business_input",
      "Existing website",
    ),
    field(
      "policies",
      "Customer policies",
      policyPages.length
        ? policyPages.map((page) => `${page.type}${page.draft ? " (draft)" : ""}`).join(", ")
        : "",
      policyPages.length ? "needs_confirmation" : "needs_business_input",
      "Existing website",
    ),
    {
      key: "connection",
      label: "Website connection",
      value: connection
        ? `${connection.state}${connection.configured ? " · configured" : ""}${
            connection.connected ? " · connected" : " · catalogue unpublished"
          }`
        : "Connection status not yet verified from the website",
      classification: "bomi_integration",
      source: "BOMI",
    },
  ];
  return {
    websiteUrl: input.websiteUrl,
    hostname: input.hostname,
    reachable: Boolean(html),
    businessName,
    tagline: firstMatch(html, /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i),
    description,
    contactEmail,
    contactPhone: formatPhone(rawPhone),
    address,
    logoHint,
    routes,
    productUrls,
    policyPages,
    connection,
    commerce,
    fields,
    fetchedAt: new Date().toISOString(),
  };
}

function field(
  key: string,
  label: string,
  value: string,
  classification: DiscoveryClass,
  source: string,
): DiscoveredField {
  return {
    key,
    label,
    value,
    classification: value ? classification : "needs_business_input",
    source,
  };
}

function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  const local =
    digits.startsWith("234") && digits.length === 13 ? `0${digits.slice(3)}` : digits;
  if (local.startsWith("0") && local.length === 11) {
    return `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
  }
  return value.trim();
}

export async function discoverExistingWebsite(websiteUrl: string): Promise<WebsiteDiscovery | null> {
  const hostname = hostnameFromWebsiteUrl(websiteUrl);
  if (!hostname) return null;
  const origin = `https://${hostname}`;
  const paths = [
    "/",
    "/contact",
    "/about",
    "/menu",
    "/products",
    "/privacy",
    "/terms",
    "/refunds",
    "/allergens",
    "/sitemap.xml",
    "/api/storefront/status",
    "/api/storefront/catalogue",
  ];
  const entries = await Promise.all(
    paths.map(async (path) => [path, await fetchText(`${origin}${path}`, hostname)] as const),
  );
  const pages = Object.fromEntries(entries);
  const scriptPaths = scriptPathsFromPages(pages).slice(0, 16);
  const scripts = await Promise.all(
    scriptPaths.map(async (path) => [path, await fetchText(`${origin}${path}`, hostname)] as const),
  );
  for (const [path, body] of scripts) pages[path] = body;
  return parseWebsiteDiscovery({
    websiteUrl: origin,
    hostname,
    pages,
  });
}

function scriptPathsFromPages(pages: Record<string, string | null>): string[] {
  const html = Object.values(pages)
    .filter((page): page is string => Boolean(page))
    .join("\n");
  return [
    ...new Set(
      [...html.matchAll(/(?:src|href)=["'](\/_next\/static\/[^"']+\.js)["']/gi)].map(
        (match) => match[1] ?? "",
      ),
    ),
  ].filter((path) => path.startsWith("/_next/static/") && !path.includes("polyfills"));
}
