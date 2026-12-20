# D Sams transition and image-handling explanation 001

**Date:** 20 December 2026  
**Status:** Implementation complete locally. Owner acceptance not recorded. Hosted connection not started.  
**Scope:** Existing D Sams website adapter only. BOMI commerce platform reused without change.

This note explains how the existing D Sams website keeps customer URLs, carts and photographs continuous when it is later connected to BOMI.

## Modes

| Mode | When | Catalogue shown | Orders |
| --- | --- | --- | --- |
| Disconnected demonstration | `BOMI_API_URL`, key prefix and signing secret are unset | Existing 35 demonstration products | Local demo orders only |
| Connected production | Those three server variables are set | BOMI catalogue only | Signed BOMI quotes and orders |

Configured-but-unhealthy is still connected mode. The website does not fall back to demonstration products after a BOMI authentication, publication, timeout or availability failure.

`GET /api/storefront/status` reports:

- `not_configured`
- `authentication_failed`
- `storefront_unavailable`
- `connected`
- `temporarily_unavailable`

`configured` is true whenever credentials are present. `connected` is true only when a signed catalogue probe succeeds. Responses never include the signing secret, full credential, or upstream authentication details.

## Product URL continuity

Existing public URLs remain `/products/[slug]`.

BOMI products are mapped onto a website slug in this order:

1. `attributes.websiteSlug` or `attributes.legacySlug`
2. `attributes.legacyProductId` when it matches a known D Sams demonstration product and does not contradict the BOMI slug
3. The BOMI slug itself

Slug equality is not treated as identity. If BOMI supplies `legacyProductId` and it does not match the known D Sams product for that slug, the old URL is not served as that product.

If two BOMI products claim the same website slug, neither is chosen. The URL shows the unavailable/not-found experience. Customers are not redirected to an unrelated product.

Canonical metadata uses the resolved website slug, so an existing D Sams URL such as `/products/party-jollof-rice` remains the preferred public URL when the mapping is unambiguous. A distinct BOMI slug can still resolve to the same product when the alias is unique.

## Saved-cart continuity

Cart lines stay in the existing browser keys. After connection, restore uses the live BOMI catalogue.

Matching rules, applied in order:

1. Current BOMI product ID
2. Exact unique website slug
3. Saved demonstration product ID → known D Sams slug → unique BOMI product with that slug

Variant matching:

1. Current BOMI variant ID
2. Still-valid website option IDs
3. Unique option name
4. Single remaining BOMI variant

Ambiguous matches are not guessed. Unmatched, discontinued, sold-out or option-incomplete lines stay in the cart with an explanation. Other lines remain. Checkout is blocked until the customer removes or reselects those items.

Quantities are preserved when the match is reliable. Prices and availability always come from the current catalogue. Browser-stored prices are not trusted.

If the catalogue cannot be loaded in connected mode, the saved cart is kept and is not replaced with demonstration products.

## Image priority

1. Approved BOMI replacement image, if supplied
2. Existing D Sams photograph for the corresponding website slug
3. Generic fallback `/images/bakery-table.jpg` only when neither exists

Existing D Sams image files are not replaced. Image migration is not required before catalogue connection. A generic bakery photograph is not used when a corresponding existing product photograph is available.

Remote BOMI images are served through `/api/storefront/media/[token]`. The proxy allows only the configured `BOMI_PUBLIC_MEDIA_BASE_URL` origin, rejects credentials in the URL, refuses redirects, and accepts image responses only. Content Security Policy remains `img-src 'self'`.

## Catalogue and order integrity

Once configured, BOMI is the only catalogue source. Demonstration product IDs cannot be quoted or ordered. Before a quote or order, the website revalidates product identity, variant, and availability against the current BOMI catalogue.

## Remaining limitations

- Hosted D Sams storefront, credentials, published catalogue and domain record have not been created.
- Live connected URL, cart and image behaviour has not been exercised against a real D Sams BOMI catalogue.
- Demonstration products must not be imported as approved business products. Mapping depends on BOMI products reusing existing slugs or supplying `websiteSlug` / `legacyProductId`.
- Hosted verification must still confirm that a missing product URL returns HTTP 404 after the live catalogue is published.
