# BOMI — D Sams frontend deployment and live testing report

**Mandate ID:** `63832`  
**Parent:** `63831`  
**Date:** 20 December 2026  
**BOMI PWA:** https://bomi-murex.vercel.app  
**BOMI API:** https://bomi-gtxf.onrender.com  
**D Sams website:** https://dsamsovenandtable.com  

This report covers inspection, production deployment, environment-name verification, and browser testing of the current BOMI storefront-management frontend and the connected D Sams website. Signing secrets, tokens and passwords are not recorded here.

## Overall status

**FRONTENDS DEPLOYED — READY FOR OWNER LIVE TESTING**

Both existing production frontends are deployed and reachable. The D Sams website remains connected-but-unavailable and does not show demonstration products as inventory. The existing D Sams storefront remains unpublished. Catalogue approval, publication and a live customer order were not attempted.

The later milestones remain separate and are **not** reached:

| Milestone | Verdict |
| --- | --- |
| **FRONTENDS DEPLOYED — READY FOR OWNER LIVE TESTING** | **Reached.** |
| **READY FOR BUSINESS APPROVAL** | Separate. The 63831 approval pack remains unsigned. |
| **READY FOR PUBLICATION** | **Not reached.** |
| **CATALOGUE PUBLISHED** | **Not reached.** |
| **LIVE CUSTOMER JOURNEY VERIFIED** | **Not reached.** |

## Identity preserved

| Record | Value |
| --- | --- |
| Tenant | `b98b020f-3696-4309-bf8d-30870d0890fa` |
| Business | `4f7342ef-3379-48dc-94df-ec7c6329c752` |
| Storefront | `127c440f-a853-4794-a00b-53dacaed8564` |
| Domain | `dsamsovenandtable.com` |
| Credential prefix | `sf_c27bf29d309daea4` |
| Storefront state | Active, unpublished |
| Catalogue | Empty |

No duplicate Vercel project, domain or hosting application was created.

---

## BOMI

### Repository commit

| Item | Value |
| --- | --- |
| Onboarding deployment commit | `2612965` — `feat(web): ship D Sams storefront onboarding for hosted live testing` |
| Follow-up production commit | `a8ffa6c` — `fix(web): serve public brand assets on the hosted login page` |
| Branch | `main`, pushed to `origin/main` |

`zList/`, the nested D Sams checkout, local env files and credential files were not committed.

### Build and test results

| Check | Result |
| --- | --- |
| `@bomi/web` typecheck | Pass |
| `@bomi/web` production build | Pass |
| Storefront frontend lint | Pass after unused `hashPolicyText` removal. Remaining warning: `StorefrontImage.tsx` uses `<img>`. |
| Focused storefront unit tests | 9 suites, 53 passed |
| Full `pnpm test` | 10 failed / 106 passed suites. Failures were disposable HTTP/database suites contaminated by hosted database settings in local `.env.local`, not the storefront frontend. |

### Vercel deployment

| Item | Value |
| --- | --- |
| Project | existing `bomi` |
| First 63832 production deployment | `dpl_7K2wdQZdCySSjyGfU74QmY2P9sTN` from `2612965` |
| Current production deployment | `dpl_D8LgTQYSVuTjVpXZm94isvoBKARm` |
| Status | Ready |
| Production URL | https://bomi-murex.vercel.app |
| Alias URL | https://bomi-odhaw256k-vincents-projects-634c172c.vercel.app |

The later deployment serves public `/brand/*` assets. Direct `GET /brand/bomi/bomi-icon-96.png` now returns `image/png`. The hosted login logo loads.

### Environment-variable presence

Production Vercel names present, values not recorded:

- `BOMI_API_URL`
- `BOMI_CUSTOMER_AUTH_ENABLED`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `STOREFRONT_TEMPLATE_SIGNING_SECRET`
- `STOREFRONT_TEMPLATE_KEY_PREFIX`
- `STOREFRONT_TEMPLATE_SLUG`

Render service `srv-dcbdslflk1mc73d6v2qg` names include `COMMERCE_PUBLIC_MEDIA_BASE_URL` and `COMMERCE_PUBLIC_MEDIA_BUCKET`. Values were not read. That origin was not treated as verified for the D Sams website.

### Browser test results

Unauthenticated production checks:

- `GET /storefront` redirects to `/login?next=%2Fstorefront`.
- Customer email sign-in is shown. Operator assurance remains hidden on the production host.
- Login logo now loads after `a8ffa6c`.

Hosted authentication that could be completed:

- A stored acceptance account signed in through the normal customer form.
- That account belongs to **Pooler Rehearsal Tenant A**, not D Sams.
- `/storefront` then showed **Access restricted**. Commerce navigation was not available to that tenant.

Hosted D Sams representative walkthrough:

- The D Sams administrator email is known from earlier records.
- The password is not stored in this workspace. Earlier records state that the password must never be recorded.
- This session therefore could not complete the hosted path: sign in as the D Sams representative, select the D Sams business, and open the hosted onboarding screens.

Supplementary walkthrough of the same frontend against the hosted API:

A leftover local session on `http://127.0.0.1:3100`, signed in as **D Sams Administrator** for organisation **D Sams Oven & Table**, opened the current onboarding screens. This is current frontend code talking to the hosted API. It is not a substitute for the owner signing in on https://bomi-murex.vercel.app.

| Check | Result |
| --- | --- |
| Business identification | Pass. Organisation label is **D Sams Oven & Table**. No raw UUID entry was required. |
| Storefront listing | Pass. 1 storefront, 0 published, 1 in setup. Create-storefront is hidden. |
| Storefront detail | Pass. **Active**, **Not published**, `dsamsovenandtable.com`. |
| Missing business information | Pass. Checklist **0 of 6**. Tagline, introduction, contact and address empty. |
| Catalogue | Pass. Empty: **Your menu starts with one dish.** Empty save focused required **Name**. Availability starts at **Choose availability**. |
| Categories, variants, pricing | Forms present. No product was created. |
| Media | URL and library forms present. File upload to quarantine is disabled until public media storage is configured. |
| Delivery and collection | Fees empty. Delivery and Collection unchecked. Empty zone create focused required **Zone name**. |
| Appearance | Tagline empty. Retain-existing-photographs control visible. Accent currently shows template default `#b95b35`. |
| Policies | Wording and public URL fields present. No hash field. Version defaults to `1.0` and effective date defaults to today. |
| Preview | Empty draft. **Menu not set yet**. No sample products. |
| Publication gate | **Publish storefront** disabled. Copy states publication stays unavailable until remaining steps and business approval. |
| Orders | **0** visible orders. Storefront filter lists **D Sams Oven & Table**. |
| Payments | Remain off. Payments were not activated. |

No catalogue, fulfilment, policy or publication write was submitted during this mandate.

### Screenshots

Hosted:

- `evidence-63832/63832-bomi-login.png`
- `evidence-63832/63832-bomi-login-logo.png`
- `evidence-63832/63832-bomi-login-logo-fixed.png`
- `evidence-63832/63832-bomi-storefront-login-gate.png`
- `evidence-63832/63832-bomi-home-after-login.png`
- `evidence-63832/63832-bomi-storefront-after-login.png`
- `evidence-63832/63832-bomi-hosted-storefront-test-login.png`

Supplementary local D Sams administrator session:

- `evidence-63832/63832-local-bomi-storefront-list-recheck.png`
- `evidence-63832/63832-local-bomi-catalogue.png`
- `evidence-63832/63832-local-bomi-delivery.png`
- `evidence-63832/63832-local-bomi-preview.png`

### Outstanding issues

1. The owner still needs to sign in on the hosted PWA as the D Sams representative and walk the onboarding screens there.
2. Hosted login copy still mentions the operator assurance path even though that path is hidden in production.
3. Public BOMI media origin is not verified for D Sams. Local website images remain the live image source.
4. Media file upload remains unavailable until public media storage is configured.
5. Appearance still presents a template accent default. The business has not approved a colour.
6. Payments UI is present and payments remain off. Online payments, Moniepoint and cash on delivery remain excluded.

---

## D Sams

### Repository commit

| Item | Value |
| --- | --- |
| Commit | `ed659f4` — `feat: connect the website to BOMI without exposing unpublished demo inventory` |
| Branch | `main`, pushed to `origin/main` |
| Repository | https://github.com/vince13/DSams-Oven-and-Table.git |

### Build and test results

| Check | Result |
| --- | --- |
| Lint | Pass |
| Typecheck | Pass |
| Unit tests | 75 passed |
| Production build | Pass |

### Vercel deployment

| Item | Value |
| --- | --- |
| Project | existing `d-sams-oven-and-table` |
| Deployment ID | `dpl_5qktdWXaDXPU4xNLE9TRrLr54bkX` |
| Status | Ready |
| Production URL | https://dsamsovenandtable.com |
| Also aliased | https://www.dsamsovenandtable.com |

The earlier production deployment `dpl_BY3JwSi256bTjvgDKRWEZFoLG7Qf` is superseded by this Ready production deployment. The custom domain was not changed.

### Environment-variable presence

Production Vercel names present, values not recorded:

- `BOMI_API_URL`
- `BOMI_STOREFRONT_KEY_PREFIX`
- `BOMI_STOREFRONT_SIGNING_SECRET`

`BOMI_PUBLIC_MEDIA_BASE_URL` is **absent**. It was not set, because a verified public-media origin was not established for this website. Local image fallback remains in use.

The existing storefront credential was not rotated. Production status is `storefront_unavailable`, not `authentication_failed`, which is consistent with the working unpublished credential. Prefix `sf_c27bf29d309daea4` matches storefront `127c440f-a853-4794-a00b-53dacaed8564`. Signing secrets remain server-side. Homepage and product HTML did not contain the signing-secret name or credential prefix.

Local D Sams `.env.local` is separate and was not copied into source control. Production secrets were not written into local files by this mandate.

### Browser test results

| Check | Result |
| --- | --- |
| Homepage | HTTP 200. Brand, navigation and local hero imagery preserved. |
| Unavailable catalogue messaging | Single homepage notice: online ordering is not open yet; sample products are not shown. |
| Demonstration catalogue | Not shown. No Jollof product cards, no naira prices, no `/products/...` inventory links on the homepage. |
| Decorative local images | Homepage still loads local photographs such as `/images/hero-bread.jpg` and category imagery. Those photographs are not presented as priced inventory. |
| `/menu` | Same single unavailable notice. No demonstration dishes. |
| `/products/jollof-rice` | Original address preserved. **This product cannot be shown just now.** Sample product not substituted. |
| Unknown product address | Same fail-closed unavailable page while the catalogue is unpublished. |
| Cart | Empty connected copy. Ordering opens when the approved catalogue is published. Duplicate unavailable banners were not present. |
| Checkout | **Storefront is not published.** No order was submitted. |
| About | Enquiry handling is described as not live yet. |
| `/api/storefront/status` | `configured: true`, `connected: false`, `catalogueAvailable: false`, `state: storefront_unavailable` |
| `/api/storefront/catalogue` | HTTP 503 `catalogue_unavailable` |
| Browser console | No uncaught page errors. Chrome reports the expected catalogue HTTP 503 as a failed resource load. One earlier checkout pass also logged a 404; a later checkout reload recorded no failed responses. |
| Credentials in page source | Not present |

The production website does not show the 35 demonstration products as real inventory.

### Screenshots

- `evidence-63832/63832-dsams-home-live.png`
- `evidence-63832/63832-dsams-home-no-demo-products.png`
- `evidence-63832/63832-dsams-home.png`
- `evidence-63832/63832-dsams-home-top.png`
- `evidence-63832/63832-dsams-menu-unavailable.png`
- `evidence-63832/63832-dsams-product-jollof-unavailable.png`
- `evidence-63832/63832-dsams-product-unavailable.png`
- `evidence-63832/63832-dsams-cart.png`
- `evidence-63832/63832-dsams-cart-empty.png`
- `evidence-63832/63832-dsams-checkout-unpublished.png`

### Outstanding issues

1. `BOMI_PUBLIC_MEDIA_BASE_URL` remains unset. Local images continue to serve.
2. Catalogue 503 responses appear in the browser console as failed resource loads while the storefront is unpublished.
3. Unknown product addresses currently fail closed as catalogue unavailable rather than a distinct not-found page. That is acceptable while unpublished.
4. About-page story copy remains an editorial draft for business review.

---

## Publication and order boundaries

The D Sams storefront remains unpublished.

Confirmed after deployment and browser testing:

- Production status remains `storefront_unavailable`.
- Catalogue endpoint remains HTTP 503.
- BOMI checklist remains **0 of 6**.
- Publish control remains disabled.
- No product, category, price, media, delivery zone, policy or publication record was created.
- Demonstration products were not copied into BOMI.
- No production test order was created.
- Payments, Moniepoint and cash on delivery were not activated.

Publication still requires authorized business approval of products and variants, prices and availability, product-media decisions, delivery and collection terms, customer policies, and public publication.

After that approval and publication, the existing authorization still allows one controlled order using fictitious details and `paymentMethod: not_required`. That order was not placed.

## Owner live-testing path

1. Open https://bomi-murex.vercel.app/login?next=%2Fstorefront
2. Sign in with the D Sams organisation email.
3. Confirm the organisation is **D Sams Oven & Table**.
4. Open **Commerce → Storefront → D Sams Oven & Table**. Do not create a second storefront.
5. Walk Overview, Catalogue, Delivery, Appearance, Preview and Orders.
6. Leave publication disabled until the approval pack is signed and the approved answers have been entered.
7. Open https://dsamsovenandtable.com and confirm the unavailable catalogue state remains until publication.
