# BOMI — D Sams Oven & Table production connection and deployment report

**Mandate ID:** `63829`  
**Date:** 20 December 2026  
**Production website:** https://dsamsovenandtable.com  
**BOMI API:** https://bomi-gtxf.onrender.com  

This report distinguishes hosting deployment, technical verification, catalogue readiness, and business acceptance. Signing secrets are not recorded here.

## Final verdict

**BLOCKED**

The production website is deployed in connected mode and uses a dedicated D Sams HMAC credential. The approved BOMI catalogue is not published, so the site cannot display approved products or submit a controlled test order that appears in BOMI. The mandate completion standard is therefore not met.

| Gate | Result |
| --- | --- |
| Hosting deployment | Successful. Production alias is live on Vercel deployment `dpl_BY3JwSi256bTjvgDKRWEZFoLG7Qf`. |
| Technical verification | Partial. Credential authentication, connected-mode no-demo-fallback, unsigned/invalid rejection, and operator-route protection passed. Catalogue, order, media-replacement, and published-URL checks could not complete. |
| Catalogue readiness | Not ready. D Sams tenant has zero commerce products, categories, prices, media, fulfilment coverage, and policy versions. |
| Business acceptance | Not recorded. Required catalogue, fulfilment, policy, and publication decisions remain with the business. |

## 1. Storefront ID and business/tenant association

Inspection before any write found:

- Existing tenant `b98b020f-3696-4309-bf8d-30870d0890fa`
- Existing business `4f7342ef-3379-48dc-94df-ec7c6329c752` named D Sams Oven & Table
- Zero storefronts on that tenant
- The only hosted storefront was staging smoke `82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3` / `staging-smoke-mxnoso8g` on a different tenant. It was not reused.

Created exactly one storefront:

| Field | Value |
| --- | --- |
| Storefront ID | `127c440f-a853-4794-a00b-53dacaed8564` |
| Tenant | `b98b020f-3696-4309-bf8d-30870d0890fa` |
| Business | `4f7342ef-3379-48dc-94df-ec7c6329c752` |
| Branch | `ec056d3b-6f93-4ad2-8b00-ee1894d107d1` (Main) |
| Name | D Sams Oven & Table |
| Slug | `dsams-oven-and-table` |
| Status | `active` |
| Publication | `unpublished` |
| Currency / timezone | `NGN` / `Africa/Lagos` |

Capabilities enabled for the approved journey: catalogue, delivery, collection, guest checkout, order tracking, consent. `online_payment` and `registered_accounts` remain disabled.

A recoverable pre-write export was stored locally under `.local/mandate-63829/pre-write-backup.json`. Staging storefront data was left unchanged.

## 2. Domain association and publication state

- Hostname `dsamsovenandtable.com` is recorded as the primary active domain on storefront `127c440f-a853-4794-a00b-53dacaed8564`.
- Publication remains `unpublished`.
- Public catalogue reads with the D Sams credential return `404 storefront_not_published`.
- Publication was stopped because the business has no approved publishable catalogue, fulfilment coverage, or privacy policy.

## 3. Credential issuance status, prefix and scope

| Field | Value |
| --- | --- |
| Status | Issued and active |
| Credential ID | `3b8f8b1e-d3ea-4c64-87af-e1d0749127f0` |
| Name | D Sams production website |
| Prefix | `sf_c27bf29d309daea4` |
| Scope | Storefront `127c440f-a853-4794-a00b-53dacaed8564` only |
| Algorithm | HMAC-SHA256 |
| Secret | Stored only in the D Sams Vercel Production secret store. Not printed. |

Signed catalogue probe with this credential authenticates and then returns unpublished. An invalid secret returns `401 storefront_unauthorized`.

## 4. Environment configuration status

Vercel project `d-sams-oven-and-table` (`prj_feqiRUluPa7UZXQsuUC9RF71Ihqs`) Production now has:

| Name | Present | Notes |
| --- | --- | --- |
| `BOMI_API_URL` | Yes | Production only; value not repeated here |
| `BOMI_STOREFRONT_KEY_PREFIX` | Yes | Matches issued prefix |
| `BOMI_STOREFRONT_SIGNING_SECRET` | Yes | Secret; not printed |
| `BOMI_PUBLIC_MEDIA_BASE_URL` | No | Not set |

Render service `BOMI` (`srv-dcbdslflk1mc73d6v2qg`) has the names `COMMERCE_PUBLIC_MEDIA_BASE_URL` and `COMMERCE_PUBLIC_MEDIA_BUCKET`. The deployed media base URL value could not be read from Render MCP or the dashboard in this session. A commented local note was not treated as verified configuration, and no bucket URL was invented. Until that origin is verified and set on the D Sams host, managed BOMI image proxying cannot be completed.

No `NEXT_PUBLIC_*` BOMI secret was configured. Browser HTML and sampled JavaScript chunks did not contain the signing-secret variable name or credential prefix.

## 5. Production repository commit and deployment evidence

D Sams git HEAD remains `ef0f3a5de59cfbad4485c96f5eacf95f83ce59c6` (`Final b4 Bomi integration v4`) on `main`. The connected implementation was uncommitted and was deployed from the local working tree with the Vercel CLI. No git commit or push was made.

| Attempt | Deployment ID | Result |
| --- | --- | --- |
| First production upload | `dpl_9ctXpuabYWrjqxJXavHJdhuR9xMd` | Failed. Build called the unpublished catalogue during `/products/[slug]` static generation. Production alias was unchanged. |
| Recovery deploy | `dpl_77MEzLeyFzeJ9mbyAKEVfPepAP9f` | Ready and aliased to https://dsamsovenandtable.com |
| Current production | `dpl_BY3JwSi256bTjvgDKRWEZFoLG7Qf` | Ready. URL https://d-sams-oven-and-table-3kks72bs0-vincents-projects-634c172c.vercel.app aliased to https://dsamsovenandtable.com and https://www.dsamsovenandtable.com |

The standalone Next.js site, branding, navigation, routes, cart, and checkout shell were preserved. The site was not rebuilt inside the BOMI template.

BOMI API remains on Render deployment `dep-dcjs2vss728c73c52o5g`, commit `d746efbe702393f4c90b01ec8678642f946cf9fc`. No BOMI platform deploy was required.

## 6. Catalogue publication status and outstanding business approvals

Publication was not attempted. Demo products were not imported.

Current D Sams commerce counts are all zero for products, categories, variants, prices, availability, media, delivery zones, collection points, and policy versions.

Outstanding owner/business decisions:

1. Approve and enter the real product catalogue: categories, names, descriptions, website slugs, variants, prices, and availability.
2. Approve product photographs and media rights, including whether BOMI media should replace existing D Sams images.
3. Configure collection points and/or delivery coverage, fees, and service times. Do not invent fulfilment terms.
4. Publish privacy and terms policy versions. Checkout currently has only draft website policy pages.
5. Complete storefront identity/appearance fields required by the BOMI setup checklist if the business workspace will be used for publication.
6. Publish the storefront only after the items above exist.
7. Confirm whether `BOMI_PUBLIC_MEDIA_BASE_URL` should be set to the verified Render public-media origin.

The 35 demonstration products remain website sample data only. They are not approved business inventory.

## 7. Production verification results

### Storefront and catalogue

| Test | Result | Evidence |
| --- | --- | --- |
| Production site loads | Pass | `GET /` returned 200. Homepage branding and navigation rendered. |
| Status is genuinely connected and available | Fail / blocked | `/api/storefront/status` returned `configured: true`, `connected: false`, `catalogueAvailable: false`, `state: storefront_unavailable`. |
| Published BOMI products appear, not demo products | Fail / blocked | `/api/storefront/catalogue` returned 503 `catalogue_unavailable`. Homepage, `/products`, and `/menu` showed the unavailable notice and did not list `prod-party-jollof` or `party-jollof-rice`. |
| Product detail pages resolve correctly | Blocked | `/products/party-jollof-rice` returned 200 with “This product cannot be shown just now.” It did not substitute a demo product. |
| Variants, prices, and availability match BOMI | Blocked | No published BOMI catalogue exists to compare. |

### Product URLs and images

| Test | Result | Evidence |
| --- | --- | --- |
| Existing mapped product URLs continue to work | Partial | `/products/party-jollof-rice` still resolves as a product route and does not redirect to another item. The product itself cannot be shown while unpublished. |
| Unknown product URLs return not-found | Blocked | `/products/this-product-does-not-exist-xyz` currently shows the same catalogue-unavailable page because the catalogue cannot be read. A true 404 can be retested after publication. |
| BOMI-approved media takes precedence | Blocked | No approved D Sams media exists, and the website media origin is unset. |
| Existing local images remain where no BOMI replacement exists | Pass for current pages | `/images/hero-bread.jpg` and `/images/bakery-table.jpg` returned 200. Catalogue cards are not rendered while unpublished. |
| Generic fallback only when neither source exists | Not exercised live | Covered by existing unit tests; live catalogue has no products. |
| Media proxy restricted to approved origins | Pass for rejection path | `/api/storefront/media?src=https://evil.example/x.jpg` returned 404. Allow-list cannot admit a BOMI origin until `BOMI_PUBLIC_MEDIA_BASE_URL` is set. |

### Cart

| Test | Result | Evidence |
| --- | --- | --- |
| Saved cart migrates only on unambiguous match | Partial | Production cart banner said the catalogue was unavailable and the saved cart was kept. Unambiguous BOMI rematch cannot be completed without a published catalogue. |
| Preserve quantities and valid variants | Blocked | No live BOMI variants to rematch. |
| Revalidate prices and availability | Blocked | Catalogue unavailable. |
| Explain unresolved items; never silently substitute or empty | Partial | Cart was not silently emptied. Full unresolved-item copy needs a published catalogue. |

### Checkout and orders

| Test | Result | Evidence |
| --- | --- | --- |
| Validate product, price, availability, fulfilment before quote/order | Pass as fail-closed | Checkout reported `Storefront is not published.` Order POST returned 503 and did not create an order. |
| Controlled test order with fictitious details | Not completed | Blocked by unpublished storefront and missing catalogue/policies/fulfilment. |
| Order visible in BOMI for the correct storefront/business | Not completed | D Sams order count remains 0. |
| Expected order reference and status | Not completed | No order was created. Payment remained unused. `paymentMethod: not_required` was not exercised as a successful order. |

## 8. Test order reference

No test order was created. There is no BOMI order reference to confirm.

A fictitious payload was posted only to prove checkout fails closed. It did not use real customer details and did not collect payment.

## 9. Security and cross-storefront isolation

| Test | Result | Evidence |
| --- | --- | --- |
| Unsigned public API requests rejected | Pass | `GET /api/v1/storefront/catalogue` returned 401 `storefront_unauthorized`. |
| Invalid credentials rejected | Pass | Signed request with a wrong secret returned 401. |
| Another storefront credential cannot access D Sams data | Partial | D Sams credential is bound in the database to storefront `127c440f-…` only. Staging smoke remains a separate published storefront. The staging signing secret was not available in this session, so a live cross-credential replay was not executed. |
| Operator routes remain session-protected | Pass | Unauthenticated `GET /api/v1/commerce/storefronts` and `/orders` returned 401 `unauthenticated`. |
| BOMI unpublished/unavailable does not fall back to demo catalogue | Pass | Connected mode showed unavailable copy and did not restore demonstration products. |
| No credentials or sensitive customer data in browser responses | Pass for sampled pages | Homepage HTML and sampled JS chunks did not include the signing secret or prefix. Status JSON contained only connection flags. |

Security controls and tenant isolation were not weakened.

## 10. Customer-facing production evidence

Screenshots:

- `docs/implementation/storefront-commerce/evidence-63829/dsams-prod-homepage.png`
- `docs/implementation/storefront-commerce/evidence-63829/dsams-prod-products-unavailable.png`
- `docs/implementation/storefront-commerce/evidence-63829/dsams-prod-product-unavailable.png`
- `docs/implementation/storefront-commerce/evidence-63829/dsams-prod-checkout.png`

Observed customer experience:

- Existing D Sams branding, navigation, and demonstration marketing copy remain.
- Catalogue surfaces state that demonstration products are not shown in place of the unavailable BOMI catalogue.
- Checkout states that payment is not taken, then reports that the storefront is not published.

## 11. Known defects, deferred capabilities, remaining owner decisions

Known defects / limitations:

1. Storefront is active but unpublished, so production is connected-but-unavailable.
2. While the catalogue cannot be read, unknown product URLs currently show catalogue-unavailable rather than a distinct not-found page.
3. Duplicate cart-unavailable banners appear in the production header.
4. Website chrome still says “Frontend demonstration / Sample menu”, which is leftover demonstration copy.
5. First production deploy failed because static generation required a published catalogue. Recovery builds now tolerate an unpublished catalogue.
6. `BOMI_PUBLIC_MEDIA_BASE_URL` is unset pending verification of the deployed Render public-media origin.
7. Cross-credential isolation against the staging secret was not live-tested.

Deferred / excluded capabilities, left intact:

- Online payments, Moniepoint checkout, payment webhooks, cash-on-delivery, refunds, and settlement.
- Import of the 35 demonstration products.
- Replacement or deletion of existing D Sams image assets.
- Paid infrastructure changes.

Remaining owner decisions are listed in section 6.

## 12. Recovery notes

- Pre-write backup captured empty D Sams commerce state and the existing staging storefront identity.
- Credential issuance was performed once.
- The failed first deploy did not replace production. After establishing that, the website was patched so unpublished catalogue reads no longer fail the build, then redeployed.
- Staging storefront `staging-smoke-mxnoso8g` remained published and separate.

## Next required actions

1. Business representative supplies and approves catalogue, fulfilment, media, and policies in BOMI.
2. Publish products onto storefront `127c440f-a853-4794-a00b-53dacaed8564`, then publish the storefront.
3. Verify the Render public-media origin and set `BOMI_PUBLIC_MEDIA_BASE_URL` on D Sams Production if managed images will be used.
4. Re-run catalogue, URL, image, cart-migration, and fictitious `not_required` order tests.
5. Record business acceptance only after a test order appears in BOMI for this storefront.
