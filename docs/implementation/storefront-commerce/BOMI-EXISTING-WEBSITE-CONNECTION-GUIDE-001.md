# BOMI existing-website connection guide 001

**Audience:** BOMI platform administrators and business representatives connecting an existing customer website to Storefront Commerce.  
**Scope:** Reusable connection process. D Sams Oven & Table is the first pilot, not a special-case integration.

This guide does not activate payments, notifications, or cash-on-delivery.

## What “connected” means

A website is connected only when all of the following are true:

1. The business has one BOMI storefront on the correct tenant and business.
2. The existing website hostname is recorded against that storefront.
3. A server-side storefront credential is issued and stored only on the website host.
4. Published catalogue reads succeed through the signed public API.
5. A guest order created on the website appears in BOMI Orders for that business.

Catalogue reads alone are not a complete connection.

## Who does what

| Role | Does | Does not receive |
| --- | --- | --- |
| Platform administrator | Confirm Render credential keys and public product-media settings; help issue or rotate credentials | Customer website source, payment-provider secrets |
| Business representative | Create/publish the storefront, catalogue, delivery/collection, and policies in BOMI | Render, R2, database, or signing secrets |
| Website host | Store `BOMI_API_URL`, key prefix, and signing secret as server environment variables | Browser-visible secrets |

## Platform configuration

These names must exist on the BOMI API host. Values stay in the secret store.

| Name | Public? | Purpose |
| --- | --- | --- |
| `STOREFRONT_CREDENTIAL_KEYS` | Secret | Encrypts storefront signing secrets at rest |
| `STOREFRONT_CREDENTIAL_KEY_VERSION` | Secret metadata | Active encryption key version |
| `COMMERCE_PUBLIC_MEDIA_BUCKET` | Internal | Separate public product-media bucket |
| `COMMERCE_PUBLIC_MEDIA_BASE_URL` | Public URL | HTTPS origin used to build product image URLs |
| `DATABASE_URL_APP` | Secret | Application database role |

The private evidence bucket `R2_BUCKET` is not a product-media CDN.

## Business setup in BOMI

1. Sign in as a user with business-scoped commerce permissions, including `commerce.storefront.write`.
2. Open **Commerce → Storefront** and create one storefront for the correct business. Do not create a second storefront if one already exists.
3. Add categories, products, variants, prices, availability, and photographs.
4. Publish products onto the storefront.
5. Configure collection points and/or delivery coverage.
6. New storefronts start with `collection` disabled. A platform operator must enable collection through `POST /api/v1/commerce/storefronts/<STOREFRONT_ID>/capabilities` with `{"capability":"collection","enabled":true}` when the business will offer collection. Delivery starts enabled.
7. Publish active privacy and terms policy versions. Checkout requires those consents.
8. Publish the storefront. Publishing is blocked until at least one priced product, fulfilment coverage, and an active privacy policy exist.
9. Record the existing website hostname on the storefront. Domain records are operator API actions; there is no in-app domain screen.
10. Issue a storefront credential through the operator API. Copy the key prefix and the one-time signing secret into the website host’s server environment. The secret is not shown again. There is no in-app credential screen.

## Website host configuration

Set these on the existing website deployment, server-side only:

```text
BOMI_API_URL=https://bomi-gtxf.onrender.com
BOMI_STOREFRONT_KEY_PREFIX=sf_…
BOMI_STOREFRONT_SIGNING_SECRET=…
BOMI_PUBLIC_MEDIA_BASE_URL=https://…
```

The existing D Sams website uses the same four server variables. Other existing websites should use this same contract rather than a business-specific integration.

The browser talks only to the website origin. The website server signs requests with:

- `x-storefront-key`
- `x-storefront-timestamp`
- `x-storefront-nonce`
- `x-storefront-signature`

Public BOMI routes used by the website:

- `GET /api/v1/storefront/catalogue`
- `GET /api/v1/storefront/catalogue/:slug`
- `GET /api/v1/storefront/delivery/options`
- `GET /api/v1/storefront/geography`
- `GET /api/v1/storefront/policies`
- `POST /api/v1/storefront/quotes`
- `POST /api/v1/storefront/orders`
- `GET /api/v1/storefront/orders/:reference`

Operator routes under `/api/v1/commerce/*` stay behind a user session.

## Transition safeguards for an existing website

Connecting an existing website must not replace the customer experience with a new storefront.

1. Keep existing product URLs. Prefer the current website slug. Use BOMI `websiteSlug`, `legacySlug` or `legacyProductId` when the BOMI slug differs. Do not treat slug equality as proof of identity.
2. If a previously valid URL no longer maps to one available product, show unavailable/not-found. Do not redirect to an unrelated product.
3. Migrate saved carts only when a demonstration or previous line can be matched unambiguously. Keep unmatched lines visible, preserve the rest of the cart, and refresh prices from BOMI.
4. Show an approved BOMI replacement image when present. Otherwise keep the existing website photograph. Use a generic fallback only when neither image exists.
5. After the website is configured, BOMI is the only catalogue. Do not mix or fall back to demonstration products if BOMI is unavailable.
6. Read `GET /api/storefront/status` for `not_configured`, `authentication_failed`, `storefront_unavailable`, `connected` or `temporarily_unavailable`. The response must not include secrets.

D Sams details are in `BOMI-DSAMS-TRANSITION-AND-IMAGE-HANDLING-001.md`.

## How to test

1. Open the existing website catalogue and confirm product names and prices match BOMI.
2. Confirm product images load.
3. Place a guest order with fictitious customer details and `paymentMethod` omitted or `not_required`.
4. Confirm the order appears under **Commerce → Orders** for the same business.
5. Confirm an unsigned request to `/api/v1/storefront/catalogue` returns `401`.
6. Confirm a credential from another storefront cannot read this catalogue or order.

## Common failures

| Symptom | Likely cause |
| --- | --- |
| Website still shows demonstration products | Website host is missing the three BOMI server variables, or it was not redeployed |
| Website shows a temporary catalogue error after credentials were added | Expected in connected mode. Demonstration products must not reappear. Check `/api/storefront/status` |
| `401 storefront_unauthorized` | Wrong prefix/secret, clock skew, or reused nonce |
| `404 storefront_not_published` | Storefront is still draft or unpublished |
| Empty catalogue | Products are not published onto the storefront, or variants have no price |
| Images fail | Public media base URL missing, or the website cannot fetch that origin |
| Checkout refuses the order | Missing collection point, delivery geography, or published privacy/terms policies |
| Order missing in BOMI | Website created a local demo order because it was not connected |

Do not put signing secrets, service-role keys, or database URLs in website JavaScript, screenshots, or tickets.
