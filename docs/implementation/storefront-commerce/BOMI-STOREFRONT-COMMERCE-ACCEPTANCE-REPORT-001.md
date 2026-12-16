# BOMI Storefront Commerce — bounded acceptance review report 001

**Date:** 14 December 2026
**Packages reviewed:** SC-REG, SC-CAT, SC-DEL (combined acceptance review)
**Status:** **OWNER-ACCEPTED — LOCAL IMPLEMENTATION** for SC-REG/SC-CAT/SC-DEL (recorded 14 December 2026) and SC-ORD (recorded 15 December 2026); **SC-INT-PRE-01 OWNER-ACCEPTED — IMPLEMENTED AND VERIFIED STAGING SCOPE at final deployed commit `5fee48c24429a33deccfd25f586da6aba70c3b06`** (recorded 15 December 2026; reconciled 16 December 2026); separate defect `SC-DEF-001` open; SC-NOT proposal submitted for owner review only; complete hosted order/payment public customer journey not verified
**Authority:** Local engineering acceptance review under the owner instruction of 14 December 2026; staging deployment separately authorised after this review.

---

## 1. Acceptance conclusion

The owner accepted SC-REG, SC-CAT and SC-DEL as **OWNER-ACCEPTED — LOCAL IMPLEMENTATION** on 14 December 2026. Acceptance confirms the locally implemented scope and the verification evidence in this report. It does not claim that hosted migrations, production deployment, live credentials, external providers or real customer commerce have been verified.

The bounded review inspected the supplied desktop/mobile screenshots, exercised real authorised operator APIs rather than only the sample/preview surfaces, verified two independent disposable storefronts, completed delivery and collection customer journeys, proved preview mode cannot create live quotes/orders, checked media and availability boundaries, exercised SC-REG credential lifecycle/security controls and verified tenant/storefront authority boundaries.

Two material defects were found and fixed within package scope:

1. **SC-REG auth-event persistence (005):** pre-credential denied/rate-limited events (`credential_id = NULL`) failed to persist because the PL/pgSQL function read fields from an unassigned `record` variable. The function now uses scalar tenant/storefront variables and records the event. The fix is included in the local `005_storefront_registry_operations.sql` before hosted application.
2. **Storefront customer availability and multi-zone mapping (SC-CAT/SC-DEL frontend):** the public loader discarded per-variant availability, the product view could retain stale selection when moving between products, and the loader read only the first delivery zone for collection/delivery capability. The loader now preserves option availability, selects the first available option/price, aggregates delivery and collection capability across active zones, disables sold-out options, and resets product state per product. Media upload UI now verifies approval success, and non-external media must bind its object key to the tenant-scoped public path.

No broad redesign or new package scope was introduced.

## 2. Checks performed and evidence

### 2.1 Setup experience and supplied screenshots

All 14 supplied screenshots in `docs/implementation/storefront-commerce/screenshots/` were inspected: studio overview (desktop/mobile), catalogue, delivery, appearance, preview; template home (desktop/mobile), product (desktop/mobile), cart, checkout (desktop/mobile) and confirmation.

- Desktop and mobile layouts were reviewed for the setup workspace and customer template; navigation, pricing, options, empty states, preview banner and checkout disclosure are visible and legible.
- The template and studio are clearly labelled as sample/design-preview surfaces.
- Screenshots were recaptured after the review with a wait for image completion; the capture script is `apps/web/scripts/capture-storefront-screenshots.mjs`.
- Real operator setup pages remain at `/storefront`, `/storefront/[id]`, `/storefront/[id]/catalogue`, `/delivery`, `/appearance` and `/preview`; sample surfaces remain separated at `/storefront-studio` and `/store/demo`.

### 2.2 Actual authorised business setup through operator APIs

Added and ran `apps/server/test/storefront-acceptance-http-database.spec.ts` against a disposable PostgreSQL 16 database through the real NestJS HTTP application, real JWT guard, tenant selection, RLS and operator permission checks. The suite performs setup via the real operator endpoints (no sample/preview records):

- Tenant A (Acceptance Atelier) creates a storefront with branding, category, price list, two products, an option set with `in_stock`, `out_of_stock` and `preorder` variants, prices, availability, approved/pending/private media links, service periods (one withdrawn), delivery zone with locality coverage, slot, collection point, privacy/marketing policies, publication, credential lifecycle and a delivery order.
- Tenant B (Acceptance Bistro) independently creates its own storefront with different branding, catalogue, two active options, collection-only delivery zone, collection point, service period, publication and a collection order after creating its own privacy policy.
- An unpublished draft storefront cannot be read publicly.

### 2.3 Two independent disposable storefronts and isolation

- Tenant A and Tenant B use different business/storefront identities, branding (`publicConfig` hero/title/accent), catalogues, prices, delivery configurations and credentials.
- Tenant B cannot list or read Tenant A storefronts, cannot read Tenant A orders, and cannot create a storefront for Tenant A's business through the API.
- Tenant A credential cannot read Tenant B's product/order; Tenant B credential cannot read Tenant A's product/order; sibling storefront/public credential scope was also verified by the existing disposable isolation checks.
- Public catalogue, prices, media, delivery options, service periods and policies are scoped to the credential's storefront/tenant; pending and private media are excluded.
- Operator order lists show only the selected tenant's orders.

### 2.4 Complete customer journey

Verified through signed storefront public API calls:

- catalogue and product detail with three options and server prices;
- geography and policies reads;
- delivery options with slot, collection point and fees;
- server-authoritative delivery quote: subtotal `850000`, delivery `50000`, total `900000`, slot binding;
- rejected out-of-stock option quote (`item_unavailable`), rejected out-of-coverage delivery (`delivery_unavailable`) and rejected tampered quote body (`validation_failed`);
- order placement with server totals, guest access token, privacy/marketing consent evidence and audit events;
- idempotent retry returns the same order, conflicting retry is rejected (`idempotency_conflict`), reused quote is rejected (`quote_expired`);
- guest tracking requires the guest token and wrong/missing tokens are not disclosed;
- operator-confirmed status is reflected in subsequent customer tracking; invalid delivery completion transition is rejected;
- Tenant B collection-only journey prices the second variant (`Large` × 2 = `1700000`), blocks ordering before a privacy policy exists (`privacy_policy_not_configured`), then succeeds after policy creation, and rejects delivery attempts.

### 2.5 Preview mode boundary

- The reusable demo at `/store/demo` uses only local simulated checkout state. A Playwright test records browser network requests during browse → bag → checkout → preview confirmation and asserts **zero** `/api/store/` calls.
- Direct BFF calls to `/api/store/demo/quote` and `/api/store/demo/order` return HTTP `409` with `demo_mode`.
- The sample/preview confirmation is labelled `PREVIEW-*` and states no order/payment was created.
- Real BFF routes `/api/store/[slug]/quote`, `/order` and `/order/[reference]` are separate and require configured server-side signing credentials.

### 2.6 Media upload, failure handling and approval/publication boundaries

- `media-upload.spec.ts` verifies fail-closed behaviour when no public bucket is configured, refusal to reuse the private evidence bucket, and successful tenant-prefixed public upload intent generation with a separate public bucket.
- The HTTP acceptance suite rejects use of the private evidence bucket and mismatched tenant/commerce media paths (`media_bucket_not_allowed`), verifies upload-intent failure when public media storage/credentials are unavailable (`public_media_not_configured`), approves a pending media record, hides pending/private media from the public catalogue, and shows only approved public media.
- The setup media panel now checks the approval response and reports pending status honestly if approval fails instead of claiming approval.

### 2.7 Missing/incomplete geography, delivery configuration and availability

- At bounded acceptance the authoritative Nigeria state/LGA/locality dataset was still absent, so the UI displayed an explicit pending-dataset message and did not invent coverage.
- **Follow-up 15 December 2026:** owner-approved sources (OCHA COD-AB Nigeria CC BY-IGO; GRID3 NGA Settlement Names CC BY 4.0) were validated and imported to hosted staging under additive `0034`/`030`: 37 states, 774 LGAs and 7,449 Ebonyi communities, with provenance/licence/attribution in `geo_sources`. 272 duplicate-name records across 125 groups were withheld and no area/neighbourhood rows were invented because the owner-specific Ebonyi dataset has not been supplied; details in `BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-IMPORT-001.md`.
- Disposable synthetic geography fixtures continue to exercise coverage matching in the test database.
- Public delivery filtering for an unconfigured state returns no zones; out-of-coverage delivery is refused; collection-only storefronts refuse delivery; missing privacy policy blocks order creation; unpublished storefronts return `storefront_not_published`; withdrawn products disappear from catalogue/product reads; withdrawn service periods disappear; out-of-stock variants cannot be quoted.
- Template checkout disables unavailable delivery/collection methods and explains missing coverage/collection configuration; consent button is disabled without an active privacy policy.

### 2.8 SC-REG credential and security controls

- HTTP acceptance verifies credential expiry (`credential_expired`), revocation (`credential_revoked`), rotation (old credential rejected, rotated credential accepted), wrong signature, stale timestamp, nonce replay rejection, authenticated security posture reporting, and HTTP rate limiting returning `429 rate_limited`.
- Database auth events are asserted for expired/revoked/signature-invalid/nonce-replay and rate-limit outcomes.
- Existing unit/integration tests cover credential encryption key versions/re-encryption, trusted proxy client-IP resolution, cleanup retention, auth monitoring and security maintenance scheduling.
- Storefront-signed headers cannot authenticate to operator `/api/v1/commerce/*` endpoints (401); operator JWT/tenant/grant checks remain authoritative.

### 2.9 Permissions and authority boundaries

- Operator routes require a valid operator JWT, selected authorised tenant and exact commerce permission checks; tenant B cannot read tenant A records or use tenant A's business id.
- Public routes require a verified storefront credential with HMAC signature, timestamp/nonce and storefront-scoped transaction context; no operator token, service-role key, database credential or signing secret is exposed to browser code.
- Browser storefront template only calls its own BFF routes; signing secrets remain server-side.

## 3. Verification results

- **Disposable PostgreSQL suite:** `66/66` checks passed, including fresh schema through `0034`/`030` and existing-baseline migration paths, isolation, media, quote/order, SC-ORD order operations/concurrency tests, geography provenance schema and the application suite (24 Jest tests including 6 acceptance HTTP tests and 5 SC-ORD HTTP tests).
- **Full Jest suite:** `66` passed suites / `251` passed tests; `12` skipped suites / `52` skipped tests (`303` total).
- **Browser E2E:** `7/7` passed (`storefront-demo.spec.ts` 4 including preview-network isolation, and `storefront-orders.spec.ts` 3 operator workspace desktop/mobile tests).
- **Typecheck:** passed for database, validation, permissions/contracts, server and web.
- **Production web build:** passed.
- **Lint/format/diff checks:** ESLint changed files, Prettier changed files, `git diff --check` recorded in the closeout report.

## 4. Remaining limitations and deferred scope

- Owner-approved Nigeria state/LGA and Ebonyi GRID3 community staging import is complete (37 states, 774 LGAs, 7,449 communities); owner Ebonyi area/neighbourhood dataset, duplicate-name disambiguation (125 groups/272 rows withheld), delivery commercial rules and production import remain open. No fabricated geography is seeded.
- Public media bucket/CDN/custom domain provisioning and hosted credentials are infrastructure/owner actions; external HTTPS image URLs remain supported. Owner Render/Vercel/R2 account access was unavailable, so staging environment completion and the hosted signed public journey remain blocked.
- Hosted/staging migration application, deployment and live verification are recorded separately in the staging deployment report and do not change the local acceptance boundary by themselves.
- Real payments, registered customer accounts, online-payment capability, notifications and real customer commerce remain separately gated (SC-CUS/SC-PAY/SC-NOT/SC-INT and production gates); SC-ORD is owner-accepted as a local implementation and hosted public guest-order journey is not verified.
- Dedicated menus beyond categories/service periods, inventory/F&B automatic availability sync, role-template UI, media unlink/replace polish, dispatch foundations, map provider decision and branch/location authority remain deferred.
- D Sams Oven & Table remains independent and untouched at `ef0f3a5`; it is not merged into `apps/web`.

## 5. Acceptance disposition

**Owner decision:** **OWNER-ACCEPTED — LOCAL IMPLEMENTATION** for SC-REG, SC-CAT and SC-DEL on 14 December 2026.

**Recommended next package:** SC-ORD — Quote, Order, Idempotency, Tracking and Operations, building on the accepted contracts without rebuilding SC-FND/SC-REG/SC-CAT/SC-DEL. Payment integration remains provider-neutral and separately gated; production launch and real customer commerce remain separate approvals.

## 6. Staging deployment addendum (14 December 2026)

After local acceptance, owner-authorised staging deployment was performed and recorded in `BOMI-STOREFRONT-COMMERCE-STAGING-DEPLOYMENT-REPORT-001.md`: hosted migrations `0030`/`004`/`027`, `0031`/`005`/`028` and `0032`/`029` were applied after backup and postflight passed; the API and web commits were pushed/deployed; health, OpenAPI routes, auth denials, authorised synthetic operator catalogue/media/delivery/service-period/policy/storefront writes, sample template/studio routes and demo BFF preview refusal were verified. A follow-up web fix (`5b77263`) makes unconfigured `/store/[slug]` show the explicit not-configured state instead of “Storefront not found”.

Hosted credential issuance and the live signed public customer journey remain **blocked on owner Render/Vercel/R2 environment access/settings** (`STOREFRONT_CREDENTIAL_KEYS`, `STOREFRONT_CREDENTIAL_KEY_VERSION`, `STOREFRONT_TEMPLATE_SLUG`, `STOREFRONT_TEMPLATE_KEY_PREFIX`, `STOREFRONT_TEMPLATE_SIGNING_SECRET`, and separate public product-media bucket/CDN variables). No Render/Vercel/Cloudflare account tokens or dashboard sessions were available to the agent; no key, bucket or public-media setting was fabricated. No hosted-complete claim is made for the live public storefront; production launch, payments and real customer commerce remain not enabled.

**Follow-up 15 December 2026:** (1) **SC-ORD** was formally accepted by the owner as **OWNER-ACCEPTED — LOCAL IMPLEMENTATION** (`BOMI-STOREFRONT-COMMERCE-SC-ORD-IMPLEMENTATION-001.md`); its `0033` migration and hosted operator endpoints were verified, while the complete hosted public customer journey remains unverified. (2) Owner-approved Nigerian geography sources were imported to hosted staging under `0034`/`030` after backup and validation: 37 states, 774 LGAs and 7,449 Ebonyi GRID3 communities with source/licence metadata in `geo_sources`; 272 duplicate-name records withheld and owner area/neighbourhood dataset still required. See `BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-IMPORT-001.md`. (3) Documentation-only owner/infrastructure runbook (`BOMI-STOREFRONT-COMMERCE-STAGING-INFRASTRUCTURE-SETUP-001.md`), administrator guide (`BOMI-STOREFRONT-ADMIN-OPERATIONS-GUIDE-001.md`) and business user guide (`BOMI-BUSINESS-STOREFRONT-USER-GUIDE-001.md`) added with actual workspace screenshot capture; documentation does not configure infrastructure or close hosted verification blockers.

## 7. SC-INT-PRE-01 local acceptance addendum (15 December 2026)

Owner accepted SC-INT-PRE-01 local implementation, migration 0035 security design/implementation, disposable PostgreSQL migration verification, local regression testing, product-media quarantine/approval implementation, delivery/collection availability enforcement, and public-media remediation/orphan-inventory tooling as local implementation. Formal record: `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-OWNER-ACCEPTANCE-001.md`.

This acceptance was initially local-only and does not imply Supabase administrative role prerequisites, hosted migration application, hosted maintenance credentials/`DATABASE_URL_MAINTENANCE` compatibility, hosted R2 remediation or hosted public customer journey. Hosted staging migration/verification was separately authorised and tracked separately. Historical limitations in §§1–6 remain unchanged.

## 8. SC-INT-PRE-01 staging acceptance reconciliation, defect and SC-NOT proposal addendum (16 December 2026)

SC-INT-PRE-01 owner acceptance is reconciled to the **implemented and verified hosted staging scope at final deployed commit `5fee48c24429a33deccfd25f586da6aba70c3b06`** (`BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-OWNER-ACCEPTANCE-001.md`, `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-HOSTED-STAGING-VERIFICATION-001.md`): migration 0035 applied/security-verified on hosted staging 15 December 2026 (do not reapply); Render healthy/246 OpenAPI paths (deployment ID not independently retrieved); Vercel `dpl_NCfWkkuxXnqok1zcMNDRwvQmHKSy` READY; hosted media lifecycle 13/13, delivery 7/7, responsive browser/reliability 17/17, security regression 7/7; final local Jest 77/344 (397 total), disposable 110/110 + embedded 4 suites/25 tests. Acceptance is limited to that scope and does **not** imply production readiness or full commerce activation. All retained limitations remain explicit and open: positive collection with active collection point not hosted-tested; delivery-disabled negative not hosted-tested; hosted timeout/503 injection not performed; maintenance login/`DATABASE_URL_MAINTENANCE` unconfigured and scheduled cross-tenant cleanup inactive; broad hosted R2 inventory/legacy-media remediation not performed; Render deployment ID not independently retrieved; synthetic fixture (1 coverage area + 7 active slots), 2 open synthetic quotes and 12 withdrawn synthetic media retained in staging; no hosted order/payment/notification journey; production launch/payments/notifications/real customer commerce/D Sams changes remain outside scope. **Separate open defect `SC-DEF-001`** (missing storefront returns HTTP 200 instead of 404; root `apps/web/src/app/loading.tsx` streaming boundary) is tracked in `BOMI-STOREFRONT-COMMERCE-DEFECT-001-MISSING-STOREFRONT-HTTP-404.md`; it does not reopen SC-INT-PRE-01 and must be resolved before any production-ready declaration. **SC-NOT** architecture/implementation proposal submitted for owner review only (`BOMI-STOREFRONT-COMMERCE-SC-NOT-ARCHITECTURE-AND-IMPLEMENTATION-PROPOSAL-002.md`); no implementation, migration, provider activation, secrets or messages authorised. No hosted mutations, fixture alterations, synthetic-record removal or maintenance credentials occurred in this reconciliation.
