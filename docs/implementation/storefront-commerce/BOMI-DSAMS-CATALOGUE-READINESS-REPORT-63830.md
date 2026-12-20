# BOMI — D Sams catalogue readiness and publication report

**Mandate ID:** `63830`  
**Parent mandate:** `63829` (remains **BLOCKED**)  
**Date:** 20 December 2026  
**Production website:** https://dsamsovenandtable.com  
**BOMI API:** https://bomi-gtxf.onrender.com  

This report distinguishes hosted inspection, catalogue readiness, business approval, publication, and production order verification. Signing secrets are not recorded here.

## Final verdict

**READY FOR BUSINESS APPROVAL**

The existing D Sams storefront is correctly associated, active, and unpublished. The production website remains in connected mode and reports `storefront_unavailable`. The precise catalogue condition is that the D Sams business has no commerce products, categories, variants, prices, availability, media, fulfilment coverage, or policy versions, and no documented business-representative approval of those commercial terms. Publication was not attempted. No controlled test order was created.

| Gate | Result |
| --- | --- |
| Hosted identity and storefront association | Pass. One storefront exists on the existing tenant and business. No duplicate records were created. |
| Catalogue inspection | Complete. Commerce catalogue counts are zero. |
| Technical connection | Intact. Credential authenticates; unpublished catalogue is refused; demo fallback remains suppressed. |
| Business approval | Missing. No authoritative catalogue, media, fulfilment, policy, or publication approval was found. |
| Publication | Stopped at the business-publication gate. |
| Production connected / order verification | Not reached. Catalogue is unpublished. |

## 1. Storefront and catalogue record identifiers

| Record | Identifier | State |
| --- | --- | --- |
| Tenant | `b98b020f-3696-4309-bf8d-30870d0890fa` | Active. Legal name D Sams Oven & Table. |
| Legal entity | `93d3ec9a-24f5-4606-bcd2-1be9fc478ce7` | Active. Name D Sams Oven & Table. |
| Business | `4f7342ef-3379-48dc-94df-ec7c6329c752` | Active. Name D Sams Oven & Table. Tenant matches. |
| Branch | `ec056d3b-6f93-4ad2-8b00-ee1894d107d1` | Main. Active. Belongs to the D Sams business. |
| Storefront | `127c440f-a853-4794-a00b-53dacaed8564` | Active / unpublished. Slug `dsams-oven-and-table`. |
| Domain | `1dde1707-ede3-47d8-84d5-6c2510f56501` | `dsamsovenandtable.com`, primary, active. |
| Credential | `3b8f8b1e-d3ea-4c64-87af-e1d0749127f0` | Active. Prefix `sf_c27bf29d309daea4`. Bound only to this storefront. |
| Production deployment | `dpl_BY3JwSi256bTjvgDKRWEZFoLG7Qf` | Ready. Aliased to https://dsamsovenandtable.com. |

Exactly one storefront exists on tenant `b98b020f-…`. Staging smoke storefront `82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3` / `staging-smoke-mxnoso8g` remains on tenant `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` and was not reused.

Storefront currency is `NGN`. Time zone is `Africa/Lagos`. `public_config` is `{}`. Capabilities remain: catalogue, delivery, collection, guest checkout, order tracking and consent enabled; `online_payment` and `registered_accounts` disabled.

Operator `GET /api/v1/commerce/storefronts/127c440f-a853-4794-a00b-53dacaed8564` returned HTTP 200 with matching tenant, business, domain and credential association. Operator product list for this tenant returned HTTP 200 and count `0`.

## 2. Current publication and availability states

| Surface | Current state | Evidence |
| --- | --- | --- |
| BOMI storefront status | `active` | Hosted row and operator GET. |
| BOMI publication | `unpublished` | Hosted row and operator GET. |
| Production connection | Configured, not catalogue-available | `GET /api/storefront/status` returned `configured: true`, `connected: false`, `catalogueAvailable: false`, `state: storefront_unavailable`. |
| Production catalogue | Unavailable | `GET /api/storefront/catalogue` returned HTTP 503 `catalogue_unavailable`. |
| Signed BOMI catalogue | Unpublished | Signed `GET /api/v1/storefront/catalogue` returned HTTP 404 `storefront_not_published`. |
| Signed BOMI policies | Unpublished | HTTP 404 `storefront_not_published`. |
| Signed BOMI delivery options | Unpublished | HTTP 404 `storefront_not_published`. |
| Checkout context | Unpublished | `GET /api/storefront/checkout-context` returned HTTP 404 `storefront_not_published`. |
| Homepage / product routes | HTTP 200, catalogue unavailable | `/`, `/products/party-jollof-rice` and `/products/this-product-does-not-exist-xyz` returned 200. Product page copy: “This product cannot be shown just now.” Demonstration products were not listed. |

An earlier probe in this mandate returned `temporarily_unavailable` and a catalogue timeout while the Render API was waking. After `/health` recovered, status returned the accepted `storefront_unavailable` state. Product-page HTTP 200 handling did not regress.

## 3. Exact technical blockers

The production site is unavailable because the BOMI storefront is unpublished. The storefront cannot be published under this mandate because the business catalogue is empty and unapproved.

### Catalogue emptiness

D Sams commerce counts are all zero:

| Record type | Count |
| --- | --- |
| Products | 0 |
| Categories | 0 |
| Variants | 0 |
| Prices / price lists | 0 / 0 |
| Availability | 0 |
| Media / product media | 0 / 0 |
| Storefront catalogue publications | 0 |
| Delivery zones / areas / slots | 0 / 0 / 0 |
| Collection points | 0 |
| Service periods | 0 |
| Policy versions | 0 |
| Orders | 0 |

Public catalogue reads require `status=active` and `publication_state=published`. The D Sams storefront is active and unpublished, so signed reads fail closed with `storefront_not_published`. The website BFF maps that to `storefront_unavailable` and catalogue HTTP 503. Connected mode does not restore demonstration products.

### What is not the blocker

- Tenant, business, branch, storefront, domain and credential association are present and consistent.
- The credential is active. `last_used_at` advanced to `2026-12-20T15:41:31.139Z` during this inspection.
- Vercel Production still has `BOMI_API_URL`, `BOMI_STOREFRONT_KEY_PREFIX` and `BOMI_STOREFRONT_SIGNING_SECRET`.
- Unsigned BOMI catalogue reads return HTTP 401 `storefront_unauthorized`.
- An invalid signing secret returns HTTP 401. Auth event `signature_invalid` was recorded at `2026-12-20T15:38:43.856Z`.

### Related technical gaps that are not commercial inventions

These remain open. None of them authorises publication, and none was changed in this mandate.

1. `BOMI_PUBLIC_MEDIA_BASE_URL` is still absent from D Sams Vercel Production. Render has the names `COMMERCE_PUBLIC_MEDIA_BASE_URL` and `COMMERCE_PUBLIC_MEDIA_BUCKET`. The deployed media origin value was not readable from Render MCP. A commented local note was not treated as verified configuration.
2. Storefront `public_config` is empty, so the BOMI workspace publication checklist cannot complete identity or appearance steps.
3. Production HTML still contains leftover demonstration chrome, including “Frontend demonstration” and “Sample menu”.
4. Duplicate cart-unavailable banners remain in source: catalogue-load failure sets the same message on both `persistenceWarning` and `cartError`.
5. While the catalogue cannot be read, unknown product URLs currently return HTTP 200 with the catalogue-unavailable page rather than a distinct not-found page. This is the accepted unpublished behaviour from `63829` and was not reopened.

No hosted configuration write was required to keep the current fail-closed connection. Filling identity, appearance, media origin, catalogue, fulfilment or policies would establish customer-facing terms and was not done.

## 4. Business approval register

No documented approval of a D Sams storefront catalogue, prices, media, fulfilment terms, policies or publication was found in:

- `docs/implementation/approval-register.md`
- `docs/implementation/D-SAMS-GATE-A-OWNER-APPROVAL-001.md` (operating policy only; does not establish catalogue or commercial terms)
- Gate B records, which remain deferred / not validated for live trading
- `docs/pilot/d-sams-production.local.json`, which is marked `provisionalMasterData: true`

The 35 website demonstration products were not treated as approved inventory. Provisional F&B and inventory rows were not treated as storefront products.

### 4.1 Commercial decisions that block publication

| Item | Identifier | Missing or invalid field | Current value | Required business decision | Blocks publication | Business representative must approve |
| --- | --- | --- | --- | --- | --- | --- |
| Storefront catalogue | `127c440f-a853-4794-a00b-53dacaed8564` | Published products | 0 published catalogue rows | Supply and approve the actual sellable catalogue | Yes | Yes |
| Categories | D Sams business | Category records | 0 | Approve category names and membership | Yes, if the approved catalogue uses categories | Yes |
| Products | D Sams business | Name, description, slug, status | 0 products | Approve each product’s customer-facing identity | Yes | Yes |
| Variants | D Sams business | Variant / option set | 0 | Approve variants and required options | Yes | Yes |
| Prices | D Sams business | Price list and variant prices | 0 | Approve currency amounts. Product publication already requires a price on every active variant. | Yes | Yes |
| Availability / stock | D Sams business | Availability records | 0 | Approve availability and any stock rule | Yes | Yes |
| Product media | D Sams business | Approved photographs and rights | 0 media rows | Approve images, or explicitly keep existing website photographs with no BOMI replacement | Yes for BOMI image precedence; website can keep local images only after catalogue exists | Yes |
| URL continuity | Existing website routes | Mapping of approved products to current slugs | No BOMI products to map | Decide which current URLs must continue, using `websiteSlug`, `legacySlug` or `legacyProductId` only after product approval | Yes for existing mapped URLs | Yes |
| Delivery coverage | D Sams storefront | Zones, areas, fees, times | 0 zones | Approve whether delivery is offered, coverage, fees and service times | Yes if delivery remains a customer option | Yes |
| Collection | D Sams storefront | Collection points and terms | 0 collection points. Collection capability is already enabled. | Approve collection location, hours and customer terms | Yes if collection remains a customer option | Yes |
| Privacy policy | D Sams business | Active privacy version | 0 | Approve and publish the privacy notice customers accept | Yes for checkout and workspace publication | Yes |
| Terms policy | D Sams business | Terms version | 0 | Approve customer terms if the website will present them at checkout | Yes for the current connected checkout copy if terms are shown | Yes |
| Storefront identity | `public_config` | Contact email and address | `{}` | Approve customer-facing contact details if the BOMI workspace checklist is used | Yes for workspace publication checklist | Yes |
| Storefront appearance | `public_config` | Tagline and hero image | `{}` | Approve tagline and hero image if the workspace checklist is used | Yes for workspace publication checklist | Yes |
| Publication | Storefront publication state | `publication_state` | `unpublished` | Explicitly authorise publication after the approved catalogue, fulfilment and privacy records exist | Yes | Yes |

Workspace publication also requires at least one published active product, an active delivery zone with areas and delivery or collection, and an active privacy policy. The operator API can set `publicationState=published` on an active storefront, but this mandate still forbids that step without documented business approval.

### 4.2 Existing records that are not approved storefront inventory

| Item | Identifier | Current value | Why it is not approved catalogue | Blocks publication |
| --- | --- | --- | --- | --- |
| Provisional F&B product | `deb10334-466b-4d78-858d-9baf7bf1fe4b` | `BRD-LOAF — House bread loaf` | Operational master data from provisional pilot configuration. No storefront price, variant, media or publication. | No, unless the representative later approves it as a storefront product |
| Provisional F&B product | `95fd4ed6-5c63-4a0c-8111-35f912bfd6b1` | `MNU-PLATE — Restaurant plated meal (manual price at order)` | Same. Manual-price operational row, not a priced storefront product. | Same |
| Provisional F&B menu | `82a3d8d8-6b82-4ea4-9365-59ae7fc1f03b` | `REST-DINNER — Restaurant service menu` | Operational menu, not a commerce category. | No |
| Provisional inventory item | `db91bbf6-32bf-41ef-b0a6-4231b2c55678` | `FLR-001 — Bakery flour (unit owner-defined)` | Ingredient master data, not a sellable storefront product. | No |
| Smoke inventory items | 9 `M6 smoke item …` rows | Hosted smoke names | Test residue, not catalogue. | No |
| Staging commerce product | `97d17989-8f09-4836-95c1-b2f2c08a9735` | Staging Smoke Dish on another tenant | Not D Sams inventory. D Sams operator product list remains empty. | No |

### 4.3 Legacy demonstration products — continuity candidates only

These 35 website records are sample data. Their names, descriptions, prices, variants, availability and photographs are not approved. The representative must decide, for each intended live product, whether an existing URL should be preserved.

| Demo name | Existing slug |
| --- | --- |
| Party Jollof Rice | `party-jollof-rice` |
| Jollof & Grilled Fish | `jollof-and-grilled-fish` |
| Vegetable & Egg Fried Rice | `seafood-fried-rice` |
| Grilled Chicken & Couscous | `grilled-chicken-and-couscous` |
| Roasted Tomato Soup | `efo-riro-and-pounded-yam` |
| Grilled Chicken & Vegetables | `peppered-grilled-chicken` |
| Roasted Chicken Wings | `smoky-suya-skewers` |
| Fish & Chips | `grilled-fish-and-plantain` |
| Avocado Toast & Fried Egg | `noodles-and-fried-egg` |
| Cinnamon Pancake Stack | `cinnamon-pancake-stack` |
| Golden French Toast | `golden-french-toast` |
| Golden Potato Bites | `golden-fried-plantain` |
| Samosa Selection | `small-chops-selection` |
| Citrus Cooler | `house-chapman` |
| Fresh Orange Juice | `fresh-orange-juice` |
| Berry Smoothie | `tropical-smoothie` |
| House Coffee | `house-coffee` |
| Classic Sandwich Loaf | `classic-sandwich-loaf` |
| Golden Seeded Loaf | `golden-seeded-loaf` |
| Rustic Round Loaf | `wholegrain-brown-loaf` |
| Sliced Seeded Loaf | `sliced-rye-loaf` |
| Baguettes & Rolls | `artisan-baguette` |
| Bakery Bread Selection | `butter-breakfast-rolls` |
| Weekend Bread Box | `weekend-bread-box` |
| Sprinkle Celebration Cake | `vanilla-celebration-cake` |
| Chocolate Drip Cake | `chocolate-fudge-cake` |
| Red Velvet Layer Cake | `red-velvet-layer-cake` |
| Berry Layer Cake | `strawberry-dream-cake` |
| Wedding & Event Cake | `wedding-and-event-cake` |
| Golden Croissants | `butter-croissants` |
| Cinnamon Rolls | `cinnamon-rolls` |
| Chocolate Doughnuts | `chocolate-doughnuts` |
| Berry Cheesecake | `berry-cheesecake` |
| Bakery Cookies | `bakery-cookies` |
| The Sunday Table Bundle | `the-sunday-table-bundle` |

### 4.4 Technical items separated from commercial decisions

| Item | Type | Current value | Decision owner | Blocks this mandate’s publication gate |
| --- | --- | --- | --- | --- |
| Unpublished storefront with empty catalogue | Combined technical/business | `unpublished`, 0 products | Business representative, then operator publication | Yes |
| `BOMI_PUBLIC_MEDIA_BASE_URL` unset | Technical / platform | Absent on Vercel Production | Platform owner after verifying the live media origin | No for current unpublished state. Yes before approved BOMI images can take precedence. |
| Empty `public_config` | Technical readiness for workspace checklist | `{}` | Business representative for customer-facing values | Yes if publication is done through the workspace checklist |
| Duplicate cart banners | Website defect | Same unavailable message set twice | Engineering, after a later website deploy | No |
| Leftover demonstration chrome | Website copy | “Frontend demonstration”, “Sample menu” | Business / website owner | No for catalogue publication, but it remains customer-facing |
| Cross-storefront live replay with a staging secret | Security verification residual | Staging signing secret was not available | Platform operator | No for this approval gate. Must be retested after publication. |

## 5. Corrections completed and evidence

No hosted catalogue, fulfilment, policy or publication write was made. No tenant, business, storefront, product or credential was created. No production redeploy was made.

Inspection and read-only verification completed:

- Hosted tenant, business, legal entity, branch, storefront, domain, capability and credential records confirmed.
- Commerce catalogue, fulfilment, policy, media and order counts confirmed at zero.
- F&B and inventory rows identified as operational / provisional, not storefront catalogue.
- Approval registers and Gate A / Gate B documents searched. No catalogue publication approval found.
- Operator storefront GET confirmed association.
- Signed unpublished catalogue, policies and delivery reads confirmed `404 storefront_not_published`.
- Production status, catalogue, homepage, product route, checkout context and media-proxy rejection rechecked.
- Current production deployment confirmed as `dpl_BY3JwSi256bTjvgDKRWEZFoLG7Qf`.

## 6. Publication readiness verdict

**READY FOR BUSINESS APPROVAL**

Publication readiness checks prepared for use after approval:

1. Confirm the same tenant, business and storefront identifiers above. Do not create replacements.
2. Confirm every intended product has an approved name, description, slug, active variant, price and availability.
3. Confirm products are published onto storefront `127c440f-a853-4794-a00b-53dacaed8564` only after those fields exist.
4. Confirm at least one fulfilment path is approved: collection point and/or delivery zone with coverage, fees and times.
5. Confirm an active privacy policy exists, and terms if checkout will present them.
6. Confirm media approval, or an explicit decision to keep existing website photographs.
7. Confirm `BOMI_PUBLIC_MEDIA_BASE_URL` only after the live public-media origin is verified.
8. Confirm documented business-representative approval of catalogue, fulfilment, policies and publication.
9. Only then publish the storefront.
10. Re-run the production connection, security and controlled-order procedure below.

Current readiness result: steps 2 to 8 are unmet. Publication remains closed.

## 7. Publication result

Not authorized. Publication was not performed.

The storefront remains `active` / `unpublished`. The approved BOMI catalogue remains unpublished.

## 8. Production connection and security test results

These checks describe the current unpublished production connection. They do not satisfy the post-publication standard.

| Test | Result | Evidence |
| --- | --- | --- |
| Production deployment unchanged | Pass | `dpl_BY3JwSi256bTjvgDKRWEZFoLG7Qf` remains Ready and aliased to the production hostname. |
| Status connected and catalogue available | Not met | Status remains `storefront_unavailable`. |
| Production catalogue retrieval | Not met | Catalogue HTTP 503 `catalogue_unavailable`. |
| Published products match BOMI | Not met | No published D Sams catalogue exists. |
| Existing product URLs continue working | Partial | `/products/party-jollof-rice` returns 200 and does not substitute another product. The product cannot be shown while unpublished. |
| Unknown product URL not-found | Deferred | Unknown slug currently returns 200 catalogue-unavailable, as in `63829`. Retest after publication. |
| Approved BOMI images take precedence | Not met | No approved D Sams media exists. Media origin remains unset. |
| Cart continuity | Partial | Connected mode keeps the cart when the catalogue cannot load. Unambiguous rematch needs a published catalogue. |
| Delivery and collection match approved configuration | Not met | No fulfilment records exist. Checkout context returns unpublished. |
| Catalogue failure does not restore demo products | Pass | Homepage and product page state that demonstration products are not shown. `prod-party-jollof` was not present in homepage HTML. |
| Unsigned catalogue rejected | Pass | HTTP 401 `storefront_unauthorized`. |
| Invalid credential rejected | Pass | Wrong secret returned HTTP 401. |
| Operator routes session-protected | Pass | Unauthenticated storefront and order lists returned HTTP 401 `unauthenticated`. |
| D Sams operator cannot read staging storefront | Pass | `GET` of staging storefront `82a0aa37-…` with the D Sams tenant returned HTTP 404 `storefront_not_found`. |
| Staging credential cannot read D Sams catalogue | Not live-tested | Staging signing secret was not available. Credential row remains bound to the D Sams storefront only. |
| Media proxy rejects unapproved origins | Pass | `/api/storefront/media?src=https://evil.example/x.jpg` returned 404. |
| Demo fallback suppressed | Pass | Connected mode did not restore the 35 demonstration products. |

Authentication, tenant isolation and media-origin restrictions were not weakened.

### Controlled production verification procedure after publication

Use this only after documented approval and publication:

1. Confirm `/api/storefront/status` reports connected and catalogue available.
2. Confirm `/api/storefront/catalogue` succeeds and matches BOMI names, prices, variants and availability.
3. Confirm existing mapped product URLs still resolve, and an unknown slug returns not-found.
4. Confirm approved BOMI images take precedence, local images remain where no replacement exists, and unapproved media origins remain rejected.
5. Confirm cart rematch, preserved quantities, and visible unresolved items.
6. Confirm delivery and collection options match the approved configuration.
7. Confirm catalogue failure still does not restore demonstration products.
8. Confirm unsigned, invalid and cross-storefront credentials are rejected.
9. Place one fictitious order with `paymentMethod: not_required`. Do not initiate payment.
10. Confirm the order is visible in BOMI for business `4f7342ef-…` and storefront `127c440f-…`, and record the order reference.

## 9. Controlled order reference

No test order was created. D Sams order count remains 0. There is no BOMI order reference.

Online payments, Moniepoint activation and cash-on-delivery remain excluded.

## 10. Remaining owner or business-representative decisions

1. Approve the actual D Sams storefront catalogue: categories, names, descriptions, slugs, variants, prices and availability.
2. Decide URL continuity against the 35 demonstration slugs without treating those sample records as approved inventory.
3. Approve product photographs and whether BOMI media should replace corresponding local images.
4. Approve collection and/or delivery coverage, fees, times and customer terms.
5. Approve and publish privacy, and terms if checkout will present them.
6. Approve customer-facing storefront identity and appearance values if the BOMI workspace checklist will be used.
7. Explicitly authorise publication of storefront `127c440f-a853-4794-a00b-53dacaed8564` after the approved records exist.
8. Platform owner: verify the live public-media origin before setting `BOMI_PUBLIC_MEDIA_BASE_URL`.
9. After publication, complete the production connection, security and fictitious `not_required` order checks.

Parent mandate `63829` remains **BLOCKED** until the published catalogue is available in production and a controlled order is verified in BOMI.
