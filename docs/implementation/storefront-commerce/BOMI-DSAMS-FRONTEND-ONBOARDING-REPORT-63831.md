# BOMI — D Sams frontend onboarding, business approval and live testing report

**Mandate ID:** `63831`  
**Parent:** `63829`  
**Preceded by:** `63830`  
**Date:** 20 December 2026  
**Production website:** https://dsamsovenandtable.com  
**BOMI API:** https://bomi-gtxf.onrender.com  

This report covers the business approval pack, the BOMI frontend onboarding walkthrough, draft testing, production chrome corrections, publication gating, and security reconfirmation. Signing secrets, tokens and credential files are not recorded here.

## Overall status

**READY FOR BUSINESS APPROVAL**

Independent frontend and draft-testing work is complete. The existing D Sams storefront remains active and unpublished. The commerce catalogue is still empty. The production website remains connected-but-unavailable and does not fall back to demonstration products. Publication, catalogue entry and live customer ordering were not attempted because the business approval pack is unsigned.

Parent mandate `63829` remains constrained by the same unpublished, unapproved catalogue.

## Milestone verdicts

| Milestone | Verdict |
| --- | --- |
| **FRONTEND ONBOARDING READY** | **Reached on the local BOMI frontend** against the hosted API. A signed-in D Sams administrator can open the existing storefront, see publication state, draft products, configure fulfilment and policies, preview, and see why publication is unavailable, without entering UUIDs. The hosted BOMI PWA at `https://bomi-murex.vercel.app` still serves the previous web build, so a representative using that hosted URL will not yet see these onboarding screens until the BOMI web application is deployed. |
| **DRAFT STOREFRONT TESTED** | **Reached.** The existing D Sams storefront was inspected and exercised while unpublished. Empty catalogue, draft save, required-field refusal, delivery empty-fee and unchosen fulfilment refusal, policy wording flow, preview empty state, and publication checklist were confirmed. No synthetic product, zone, policy or media record was written to the D Sams production catalogue. |
| **READY FOR BUSINESS APPROVAL** | **Reached.** The fillable pack is at `docs/implementation/storefront-commerce/BOMI-DSAMS-BUSINESS-APPROVAL-PACK-63831.md`. Unknown commercial fields are marked **Decision required**. The pack is unsigned. |
| **READY FOR PUBLICATION** | **Not reached.** Authoritative approval of catalogue, prices, availability, media, fulfilment, policies and public publication is missing. The BOMI publication checklist remains **0 of 6**. |
| **CATALOGUE PUBLISHED** | **Not reached.** Publication was not attempted. |
| **LIVE CUSTOMER JOURNEY VERIFIED** | **Not reached.** Live ordering cannot be verified while the storefront is unpublished. Management screens working is not a substitute for a customer order. |
| **BLOCKED** | **Reached for WP05–WP07.** The remaining blocker is the unsigned business approval pack and the empty approved catalogue. No commercial terms were invented to clear that gate. |

## 1. Business approval pack

**Deliverable:** `docs/implementation/storefront-commerce/BOMI-DSAMS-BUSINESS-APPROVAL-PACK-63831.md`

The pack is written for a nontechnical representative and covers:

- Section A — product catalogue, including continuity-only existing website addresses
- Section B — delivery and collection
- Section C — customer policies
- Section D — storefront presentation
- Section E — explicit publication approval

No prices, coverage, hours, policies or photograph replacements were filled in. The 35 current `/products/...` addresses are listed only so the business can keep or retire a URL. Listing an address does not approve the demonstration name, price or image.

**Business approval status:** not recorded. Section E is unsigned.

## 2. Frontend onboarding walkthrough

Walkthrough used the local BOMI web application on port 3100 against the hosted API, signed in as D Sams Administrator. Unauthenticated `/storefront` returned HTTP 307 to `/login?next=%2Fstorefront`.

Required capabilities:

| # | Capability | Result |
| --- | --- | --- |
| 1 | View the existing D Sams storefront | Pass. Commerce → Storefront shows one shop, **D Sams Oven & Table**. Create-storefront is hidden while that shop exists. |
| 2 | See publication and availability state | Pass. Readable labels: **Active**, **Not published**, hostname `dsamsovenandtable.com`. |
| 3 | Add and edit actual business products | Pass as a draft workflow. **Save draft product** does not publish. Product edit form is present once a product exists. No product was created during this mandate. |
| 4 | Configure categories, variants, prices and availability | Pass as forms. Empty save focuses required **Name**. Availability starts at **Choose availability**. Prep time starts empty. |
| 5 | Attach approved images or retain existing website images | Pass for the retain path. Catalogue copy says a blank image keeps the existing website photograph. Appearance has **Keep the existing website photographs unless a BOMI replacement is approved.** File upload to quarantine remains disabled until public media storage is configured. |
| 6 | Configure delivery and collection | Pass as forms. Fee, minimum, hours and collection fields start empty. Delivery and Collection start unchecked. Zone create refuses a missing fulfilment choice and a missing fee. |
| 7 | Review customer policies | Pass. Overview policy form accepts pasted approved wording and a public document URL. BOMI creates the content reference. No hash field is shown. |
| 8 | Review before publication | Pass. Preview shows draft emptiness: **Menu not set yet**, no sample Unsplash or sample kitchen fallback. |
| 9 | Explicitly approve and publish when authorized | Publish control is present and **disabled** until the checklist is complete. Publication was not used. |
| 10 | View storefront and order status | Pass. Orders shows **0** visible orders and a readable storefront filter **D Sams Oven & Table**. |

Evidence screenshots:

- `evidence-63831/63831-storefront-list-card.png`
- `evidence-63831/63831-overview-live.png`
- `evidence-63831/63831-catalogue-empty-final.png`
- `evidence-63831/63831-catalogue-form.png`
- `evidence-63831/63831-delivery-empty-final.png`
- `evidence-63831/63831-appearance-retain-imagery-final.png`
- `evidence-63831/63831-preview-empty-final.png`
- `evidence-63831/63831-orders-empty-final.png`

Representative path, without SQL, API calls or UUID entry:

1. Complete and sign the approval pack.
2. Sign in to BOMI.
3. Open **Commerce → Storefront → D Sams Oven & Table**. Do not create a second storefront.
4. **Overview:** enter approved contact details and policies.
5. **Catalogue:** add approved categories and products as drafts, then publish approved products to the storefront.
6. **Delivery:** enter approved coverage, fees, slots and collection points.
7. **Appearance:** enter the approved tagline and retain or replace photographs.
8. **Preview:** review the draft. Customers cannot order from Preview.
9. **Publish storefront:** only after Section E is signed and the checklist is complete.
10. **Commerce → Orders:** after publication, confirm a controlled test order.

Hosted login at `https://bomi-murex.vercel.app/login?next=%2Fstorefront` currently offers customer email sign-in. Operator assurance is hidden on that production host.

## 3. Frontend gaps found and fixes implemented

BOMI web, exercised locally against the hosted API:

- Product create previously published immediately. It now saves a draft.
- Product edit and existing website slug were missing. Both are now on the catalogue screens.
- Create-storefront action risked a duplicate shop. The create action is hidden when a storefront already exists.
- Status labels were raw. They now read **Active** / **Not published**.
- Policy activation previously required an opaque hash. The representative now pastes wording and a public URL.
- Delivery and service-period forms previously invented defaults. Commercial fields now start empty or unchosen. Delivery and Collection start unchecked. Slot day starts at **Choose day**.
- Preview previously used sample Unsplash imagery and invented kitchen copy. Preview now shows unset draft state.
- Appearance previously required a BOMI hero URL. Existing website imagery can be retained.
- Notifications previously asked for a customer UUID. That field was removed. Preferences are looked up by order reference.
- Publication copy now explains that the catalogue, prices, photographs, fulfilment and policies must be approved first.

D Sams production chrome, deployed as technical integration corrections, not as catalogue publication:

- Leftover demonstration header and sample marketing copy removed from the connected experience.
- Sample opening hours replaced with **Hours to be confirmed** / **Opening hours to be confirmed.**
- Cart and checkout now say **Confirmation** rather than **Demo confirmation**.
- Empty cart copy no longer invites a demo checkout.
- Duplicate catalogue-unavailable banners on the homepage were removed when the cart is empty.
- Unavailable product URLs stay on the original address and explain that sample products are not substituted.
- Existing local images such as `/images/hero-bread.jpg` remain in place.

Latest production deployment for those chrome corrections: `dpl_9hCrFbcLWACKrDvdMEhjL3NDYvyV`, aliased to https://dsamsovenandtable.com. This deployment did not publish a catalogue.

## 4. Draft configuration and validation test results

| Check | Result |
| --- | --- |
| Storefront list | 1 storefront, 0 published, 1 in setup. |
| Overview checklist | **0 of 6 ready**. Publish storefront disabled. |
| Identity fields | Store name present. Tagline, introduction, contact and address empty. No invented commercial values saved. |
| Catalogue | Empty. **Your menu starts with one dish.** |
| Empty product save | Browser required-field refusal on **Name**. No product created. |
| Availability default | **Choose availability**. |
| Service period day | **Choose day**. |
| Delivery | 0 zones. Delivery and Collection unchecked. Fee empty. |
| Appearance | Tagline empty. Retain-existing-photographs checkbox visible and unticked, awaiting a business decision. |
| Preview | Empty draft. No sample products. |
| Policies | 0 versions. |
| Payments | Remain off. Orders can later use `paymentMethod: not_required`. |
| Orders | 0. |

Operator record counts after testing, still empty:

| Record | Count |
| --- | --- |
| Storefronts on this tenant | 1 |
| Products | 0 |
| Categories | 0 |
| Price lists | 0 |
| Catalogue publications | 0 |
| Delivery zones | 0 |
| Service periods | 0 |
| Policy versions | 0 |
| Media | 0 |
| Orders | 0 |

Storefront `127c440f-a853-4794-a00b-53dacaed8564` remains `status=active`, `publicationState=unpublished`.

## 5. Confirmation that no unapproved catalogue data was published

No product, category, variant, price, availability, media, delivery zone, collection point, service period or policy was written to the D Sams production catalogue during this mandate. Demonstration products were not copied into BOMI. The production website still reports catalogue unavailability and does not list demonstration items.

## 6. Business approval status

Unsigned. The authorized representative must complete Sections A–E of the approval pack. Draft BOMI records, empty forms and unpublished production pages are not approval.

## 7. Publication result

Not authorized and not attempted. `READY FOR PUBLICATION` remains closed until Section E is signed and the approved answers have been entered through the BOMI frontend.

## 8. Production customer-facing frontend test results

These checks confirm the unpublished production experience. They are not a live ordering verification.

| Check | Result |
| --- | --- |
| Homepage HTTP | 200 |
| Homepage catalogue notice | Single notice: online ordering is not open yet; sample products are not shown. |
| Demonstration header | Absent |
| Sample dishes / bakery / cake copy | Absent |
| Opening hours | To be confirmed; sample times absent |
| Cart SSR and hydrated copy | **Confirmation**; no **Demo confirmation**; empty cart explains that ordering opens when the approved catalogue is published |
| Checkout | Connected checkout; **Storefront is not published.** |
| `/products/party-jollof-rice` | HTTP 200, fail-closed, original address preserved, sample product not substituted |
| `/images/hero-bread.jpg` | HTTP 200 |
| `/api/storefront/status` | `configured: true`, `connected: false`, `catalogueAvailable: false`, `state: storefront_unavailable` |
| `/api/storefront/catalogue` | HTTP 503 `catalogue_unavailable` |
| Secrets in homepage HTML | Not present |

Evidence:

- `evidence-63831/63831-production-home-single-notice.png`
- `evidence-63831/63831-production-cart-hydrated.png`
- `evidence-63831/63831-production-product-url-continuity.png`

Live customer journey items 1–12 from WP07 were not executed as a published ordering test. Variant selection, current prices, cart migration against a published catalogue, fulfilment selection, checkout submission and BOMI order visibility remain blocked.

## 9. Controlled order reference

None. No production order was created. `paymentMethod: not_required` remains the intended later test method. Payments, Moniepoint and cash on delivery were not activated.

## 10. Security verification results

| Check | Result |
| --- | --- |
| Unsigned BOMI public catalogue | HTTP 401 `storefront_unauthorized` |
| Invalid storefront credential headers | HTTP 401 `storefront_unauthorized` |
| Unauthenticated operator storefront list | HTTP 401 `unauthenticated` |
| Unauthenticated operator orders | HTTP 401 `unauthenticated` |
| Unauthenticated local `/storefront` | HTTP 307 to login |
| Media proxy evil origin | HTTP 404 |
| Production HTML secret scan | No signing secret or credential prefix in homepage HTML |
| Demo-product fallback while catalogue unavailable | Not triggered |
| Tenant isolation of the D Sams operator session | Operator product and storefront reads returned only this tenant’s empty D Sams records |

Residual: a signed unpublished-catalogue probe and a cross-storefront credential replay were not re-run in this closing pass because reading the raw storefront credential file was out of bounds for this session. Earlier mandate `63830` recorded signed unpublished reads as HTTP 404 `storefront_not_published`. That residual does not change the publication gate.

`BOMI_PUBLIC_MEDIA_BASE_URL` remains unset. BOMI-hosted public media is not in use. Existing website images remain the live image source. The media origin was not invented.

## 11. Exact remaining business decisions and blockers

The representative must decide and record:

1. Every sellable product name, description, category, variant, price, availability and restriction.
2. Which existing `/products/...` addresses to keep.
3. Whether each current website photograph is retained or replaced.
4. Delivery coverage, fees, days, timing and any minimum order.
5. Collection availability, location, hours and instructions.
6. Approved privacy, terms, refund and fulfilment wording, plus public document URLs.
7. Public contact email, phone, address, tagline and opening hours.
8. Explicit Section E publication approval.

Operational blockers after those decisions:

- Enter the approved answers through BOMI **Overview**, **Catalogue**, **Delivery**, **Appearance** and **Preview**.
- Deploy the current BOMI web onboarding screens to the hosted PWA before asking the representative to use `https://bomi-murex.vercel.app`.
- Keep payments off.
- Publish only after Section E is signed and the checklist is complete.
- After publication, run the live customer journey on https://dsamsovenandtable.com and place one controlled `paymentMethod: not_required` order.

Until those business decisions exist, the storefront must remain unpublished.
