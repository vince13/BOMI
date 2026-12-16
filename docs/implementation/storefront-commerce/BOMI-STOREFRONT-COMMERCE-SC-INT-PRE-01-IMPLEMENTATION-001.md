# BOMI Storefront Commerce — SC-INT-PRE-01 commerce integration readiness remediation

**Date:** 15 December 2026
**Package:** SC-INT-PRE-01 — Commerce Integration Readiness Remediation
**Mode:** Local implementation and tests only; read-only hosted verification only at implementation stage
**Status:** Local implementation initially **OWNER-ACCEPTED (LOCAL)** 15 December 2026; acceptance **RECONCILED 16 DECEMBER 2026** to the **implemented and verified hosted staging scope at final deployed commit `5fee48c24429a33deccfd25f586da6aba70c3b06`** (`BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-OWNER-ACCEPTANCE-001.md`, `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-HOSTED-STAGING-VERIFICATION-001.md`). Historical implementation-stage status below preserved; hosted staging migration 0035/application deployment/verification and retained limitations are recorded in the acceptance/verification addenda. Separate open defect `SC-DEF-001` (missing storefront HTTP 200 instead of 404) does not reopen SC-INT-PRE-01 and must be resolved before any production-ready declaration.

---

## 1. Initial findings and root causes

The SC-STAGE-01 read-only assessment found these blockers before controlled hosted transactional verification:

1. **Media publication gap:** presigned uploads targeted the public product-media bucket directly, so an uploaded object could be publicly retrievable before administrator approval. Approval only changed database status; it did not control object-level public access.
2. **Approval bypass:** `commerceMediaCreateSchema` accepted a caller-supplied `status: "approved"` at media creation, allowing a caller with `commerce.media.write` to create approved records directly. Product/media UI callers also sent approved status for external URLs.
3. **Collection capability mismatch:** the customer view derived collection availability from a zone's `collection_enabled` flag, ignoring the storefront-level `collection` capability and active collection-point existence. The hosted synthetic storefront displayed “Collection available” with capability disabled and zero points.
4. **Delivery presentation overpromised:** the public API returned all active zones with broad state/LGA/locality selectors even with zero coverage areas and zero active slots. Coverage matching also used an `OR` across state/LGA/locality ids on each coverage row, so a locality-level row storing parent ids could match addresses outside that locality.
5. **Mobile header overflow:** at 390px the long business name plus header actions produced a 462px scroll width.
6. **Synthetic fixture incomplete:** Smoke zone had delivery enabled, fee ₦500, lead time 30 minutes, zero coverage areas, zero active slots; collection capability false and zero collection points.
7. **Strict HTTP 404 limitation:** root `app/loading.tsx` commits a streaming HTTP 200 before route-level `notFound()`; the genuine not-found UI renders but status remains 200.

---

## 2. Files and modules inspected

Media/storage:
- `apps/server/src/infrastructure/storage/r2-object-storage.ts`, `r2-object-storage.spec.ts`, `create-r2-storage.ts`
- `apps/server/src/modules/commerce/application/media-upload.ts`, `media-upload.spec.ts`
- `apps/server/src/modules/commerce/application/catalogue.ts`, `catalogue-operations.ts`
- `packages/validation/src/storefront-commerce.ts`, `storefront-commerce.spec.ts`
- `database/migrations/0030_storefront_commerce_foundation.sql`, `database/functions/004_storefront_commerce.sql`, `database/policies/027_storefront_commerce_rls.sql`
- `apps/server/src/api/commerce.controller.ts`, `apps/server/src/api/commerce.controller.ts` BFF proxy `apps/web/src/app/api/bomi/[...path]/route.ts`
- Workspace media UI: `apps/web/src/components/storefront/setup/MediaPanel.tsx`, `ProductCreateForm.tsx`, `BulkImportPanel.tsx`, `apps/web/src/lib/storefront-catalogue-client.ts`, `storefront-workspace.server.ts`

Delivery/collection/storefront:
- `apps/server/src/modules/commerce/application/delivery.ts`, `delivery-availability.ts`, `quotes.ts`, `orders.ts`, `catalogue.ts`
- `packages/contracts/src/storefront-commerce.ts`
- `apps/web/src/lib/storefront-public.server.ts`, `storefront-types.ts`, `storefront-delivery.ts`, `storefront-sample.ts`, `storefront-workspace.server.ts`
- `apps/web/src/components/storefront/template/StorefrontExperience.tsx`, `StorefrontImage.tsx`, `setup/DeliveryManager.tsx`
- Tests: `storefront-public.server.spec.ts`, `storefront-delivery.spec.ts`, `storefront-public-resilience.spec.ts`, `storefront-demo.spec.ts`, `storefront-types.spec.ts`, `commerce.integration.spec.ts`, `storefront-acceptance-http-database.spec.ts`, `storefront-orders-http-database.spec.ts`, `scripts/database/storefront-commerce-disposable-test.mjs`

Routing/loading and operations:
- `apps/web/src/app/loading.tsx`, `(app)/loading.tsx`, `store/[slug]/page.tsx`, `store/[slug]/not-found.tsx`
- `apps/web/src/middleware.ts`
- `apps/server/src/infrastructure/storefront/storefront-security-maintenance.service.ts`, `modules/commerce/application/security.ts`
- `apps/server/test/storefront-acceptance-http-database.spec.ts`, `storefront-orders-http-database.spec.ts`

Documentation updated:
- `BOMI-STOREFRONT-COMMERCE-STAGING-INFRASTRUCTURE-SETUP-001.md`
- `BOMI-STOREFRONT-ADMIN-OPERATIONS-GUIDE-001.md`
- `BOMI-BUSINESS-STOREFRONT-USER-GUIDE-001.md`
- New: this report and `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-SYNTHETIC-FIXTURE-PROPOSAL-001.sql`

---

## 3. Architecture decisions and rationale

### 3.1 Quarantine-to-publication media workflow

- **Private quarantine location:** default quarantine bucket is the existing private `R2_BUCKET` with tenant-scoped key prefix `<tenant-id>/commerce-quarantine/<uuid>.<ext>`. A dedicated private bucket can be configured with `COMMERCE_MEDIA_QUARANTINE_BUCKET`; it must differ from `COMMERCE_PUBLIC_MEDIA_BUCKET`.
- **Upload intent:** presigned PUT now targets only the private quarantine bucket. The public bucket is never sent to the browser for upload.
- **Metadata creation:** caller-supplied status is removed from `commerceMediaCreateSchema` (strict schema rejects it) and rejected again in `createMedia`; new records are always server-created as `pending`. Managed records must use the quarantine bucket and matching quarantine path + planned public path; direct public-bucket or evidence-path creation is rejected. External HTTPS media records also start `pending`.
- **Metadata fields without migration:** existing `commerce_media.bucket`/`object_key`/`public_path` represent current storage location + planned public path while pending, and become published location/key only after successful copy + update. Existing `status` values (`pending`, `approved`, `withdrawn`) are the publication state. This keeps deployment compatible with the existing table schema; no hosted schema change is needed for core media workflow.
- **Preview:** authenticated operator endpoint `POST /api/v1/commerce/media/:id/preview` requires `commerce.media.write` and returns a short-lived signed GET URL (300s) only for the tenant's quarantine object; approved public media returns the public URL (requires base URL); external media returns its HTTPS URL; withdrawn media returns 409. Tenant isolation is enforced by RLS plus explicit tenant checks and quarantine key validation.
- **Approval:** `approveMedia` requires `commerce.media.write`, locks per media row, validates source is the configured quarantine key, performs HEAD source validation (image content type, ≤ 25 MiB, metadata type/size match), copies to public bucket key `<tenant>/<public_path>`, verifies destination HEAD, updates DB to `approved` + public bucket/key, records `commerce.media_approved` audit, and best-effort removes quarantine source. Copy failure leaves pending/unaudited; DB/audit failure after copy performs compensating public-object delete and leaves pending. Retrying approval is idempotent (already approved returns record; pending copy retried safely).
- **Rejection / withdrawal:** `POST /media/:id/reject` deletes quarantine (or legacy pending public) object before marking `withdrawn` and auditing `commerce.media_rejected`; failed delete leaves pending. `POST /media/:id/withdraw` deletes approved managed public object before marking `withdrawn` and auditing `commerce.media_withdrawn`; failed delete leaves approved. External media status transitions only.
- **Abandoned cleanup:** `COMMERCE_MEDIA_QUARANTINE_TTL_HOURS` (default 24, range 1–720) controls retention. `POST /api/v1/commerce/media/cleanup-quarantine` cleans pending managed media in the current operator/tenant context with media.write checks and audits `commerce.media_quarantine_expired`. Scheduled maintenance (`StorefrontSecurityMaintenanceService`) also runs cross-tenant cleanup using proposed database maintenance helpers in `database/migrations/0035_storefront_media_quarantine_cleanup.sql`; that SQL is **proposed, not applied to hosted staging** and must be owner-reviewed/applied before automatic maintenance can work. Maintenance deletes private object first, then marks withdrawn via the helper.
- **UI workflow:** Media library adds external/upload as pending only, offers Preview, Approve, Reject and Withdraw controls; uploads no longer auto-approve. Product creation/bulk import external image URLs are saved pending and require explicit approval before customers see them.

### 3.2 Capability-driven delivery and collection

- Public `GET /api/v1/storefront/delivery/options` now returns:
  - `capabilities: { delivery, collection }` from storefront capability rows;
  - `delivery: { serviceEnabled, available, coverageConfigured, hasActiveSlots, reason }` where `reason` is `capability_disabled | no_delivery_zone | no_coverage | no_slots | null`;
  - `collection: { available, reason, points }` where collection is available only when storefront capability `collection=true` **and** at least one active collection point exists;
  - zone effective flags (`deliveryEnabled`, `deliveryAvailable`, `coverageConfigured`, `hasActiveSlots`, `collectionEnabled`), `coverageAreas`, active `slots`, and `collectionPoints` only when effective collection is available.
- **Backend authority:** `createQuote` and `createOrder` now enforce storefront delivery/collection capabilities, require delivery zone coverage at the configured level, require an active delivery slot to exist for delivery, and resolve active collection points with tenant/storefront scope. Collection capability disabled returns `409 collection_unavailable`; delivery capability disabled returns `409 delivery_unavailable`; no active slots returns `409 slot_unavailable`; out-of-coverage address returns `409 delivery_unavailable`.
- **Level-aware coverage:** `addressMatchesCoverageArea` / SQL predicates now match state coverage only to state-level rows, LGA coverage only with matching LGA, locality coverage only with matching locality. Parent ids stored on locality rows no longer implicitly cover the whole LGA/state.
- **Customer UI:** checkout shows clear unavailable explanations for delivery/collection. Delivery is selectable only when effective availability and coverage geography exist; geography selectors are filtered to covered states/LGAs/localities; required LGA/locality selections are indicated; addresses outside configured coverage show a clear message and cannot submit order from UI. Available slot windows are shown. Collection selector shows the configured active point address/instructions; collection is not presented when capability is disabled or no active point exists. Homepage/product/cart copy no longer unconditionally advertises delivery/collection availability.
- **Backend quote resolver remains authoritative** and is tested with local disposable PostgreSQL integration tests and unit/service-projection tests.

### 3.3 Mobile header

- Header now uses `min-w-0 flex-1` brand area with truncated business name (full name in accessible label/title), `shrink-0` action group, compact spacing, single bag label, visible focus outline on header controls. Menu/bag remain visible and operable at 390px; desktop layout unchanged. Added Playwright coverage at 390px and 1280px with a long synthetic business name.

### 3.4 HTTP not-found assessment (no boundary change made)

Root `apps/web/src/app/loading.tsx` wraps all routes in a streaming Suspense boundary. When `/store/[slug]` later calls `notFound()`, the HTTP 200 streaming shell is already committed, so the route-specific “Storefront not found.” UI renders inside HTTP 200.

Options assessed:
- **Keep current behaviour (chosen for this package):** route-specific not-found UI works; HTTP status remains 200. No UX regression to loading shell.
- **Remove root `loading.tsx` (recommended future remediation path):** yields strict HTTP 404 for incorrect slug / unpublished storefront, but removes the generic root loading shell for `/store/*`, `/login`, `/register`, `/storefront-studio` and any other non-`(app)` routes. A safe separate task should remove/move root boundary and add targeted loading shells where desired (workspace `(app)/loading.tsx` already exists), then verify `/store/[slug]`, `/store/demo`, `/storefront-studio`, auth and public forms, plus SEO/status tests. Current experiment from SC-STAGE-01 confirmed removing root loading produces 404 while route UI remains.
- **Middleware slug pre-check:** could return 404 for wrong slug before streaming without removing root loading, but duplicates template slug configuration/session semantics, does not cover unpublished upstream 404, and adds edge-runtime config coupling. Not recommended as a substitute for backend not-found handling.
- **Route-group loading relocation:** move loading shells into route groups (e.g., `(app)` already has one, add groups for auth/public forms/studio) while leaving `/store` free of a streaming boundary at root — this is the safest long-term structure but requires moving/adding route files and browser regression tests; scoped to a separate UX/SEO task.

Recommendation: keep current route-specific not-found UI for this package; schedule a separate approved UX/SEO remediation to relocate root loading boundary and assert strict 404.

---

## 4. Implementation summary by work package

### Work Package A — media publication security (Critical)
- Added `r2-media-storage.ts` (private quarantine/public separation, key validation, presigned quarantine upload/preview, copy+HEAD verification, compensation delete, tenant-scoped deletes).
- Updated `media-upload.ts` to issue quarantine-only upload intents with `approvalRequired: true` metadata.
- Added `media-lifecycle.ts` with `createMedia`, `approveMedia`, `rejectMedia`, `withdrawMedia`, `previewMedia`, `cleanupAbandonedMedia`, `cleanupExpiredQuarantineAcrossTenants`.
- Removed caller `status` from `commerceMediaCreateSchema`; service rejects status payloads; inserts always pending.
- Added API routes: `POST media/:id/reject`, `POST media/:id/withdraw`, `POST media/:id/preview`, `POST media/cleanup-quarantine`.
- Updated MediaPanel workflow (pending/quarantine copy, Preview/Approve/Reject/Withdraw; no auto-approval) and product/bulk-import copy.
- Added proposed maintenance SQL migration `0035_storefront_media_quarantine_cleanup.sql` for scheduled cross-tenant abandoned cleanup.

### Work Package B — delivery and collection consistency
- Added pure availability/coverage helpers in `delivery-availability.ts` and client coverage helpers in `storefront-delivery.ts`.
- Updated contract types and `publicDeliveryOptions`, quote/order validation, level-aware coverage matching, collection capability/point checks, slot presence checks.
- Updated `StorefrontExperience` checkout/delivery/collection presentation, geography filtering, slot display, collection point display and unavailable explanations.
- Updated `DeliveryManager` copy to explain capability/slot/coverage rules.
- Tests cover all requested combinations and quote resolver authority.

### Work Package C — mobile storefront header
- Responsive header rewrite in `StorefrontExperience.tsx`.
- Added Playwright mobile/desktop tests with long business name and no-overflow assertions; existing demo mobile test now asserts no horizontal overflow.

### Work Package D — synthetic fixture preparation
- Created proposed owner SQL file `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-SYNTHETIC-FIXTURE-PROPOSAL-001.sql` (not executed): coverage area Ebonyi/Abakaliki/Achara Nkaleke, 7 daily 09:00–17:00 slots cut-off 15 capacity 5, expected behavior, validation queries, optional collection point/capability section commented, safe reversal/cleanup. See §8 for details.

### Work Package E — hosted transactional verification plan
- See §9 for controlled plan and complete persistent side-effect inventory/cleanup implications. Not executed.

### Work Package F — HTTP not-found status assessment
- Documented in §3.4 and infrastructure guide; no root loading boundary changes made.

---

## 5. Security properties established and limitations remaining

**Established**
- Unapproved managed uploads go to private quarantine only; browser presigned PUT cannot target public bucket; public bucket requires explicit approval server-side.
- Media creation cannot accept/request approved status; server starts pending; only dedicated approve endpoint transitions approved and records audit.
- Approval permission-controlled (`commerce.media.write`), tenant-scoped via RLS + explicit checks, audited, idempotent, and failure-compensated.
- Preview requires media.write and returns short-lived signed quarantine GET only for tenant quarantine keys; evidence keys are rejected.
- Rejection/withdrawal require media.write; object removal happens before withdrawn status; failures leave prior status intact; rejected/abandoned cleanup path + TTL maintenance helpers.
- Separate private evidence bucket is never made public; quarantine default prefix lives in private bucket; public bucket distinct; evidence bucket path creation rejected; no accidental exposure of private evidence objects.
- Delivery/collection capability checks and coverage matching enforced server-side in quote and order flows; UI filters and explains rather than overpromising.
- Mobile header fits 390px with long names; actions keep accessible labels and focus outlines.

**Limitations / residual**
- Existing legacy pending managed records created before this change may already reside in the public bucket; approval handles them without copy, and rejection/cleanup can delete the public object. They remain hidden from catalogue until approved.
- If a database transaction commit fails after successful copy + DB update/audit (rare after service returns), compensation within the service cannot run; public object may remain orphaned. Approval record would roll back to pending; retry is safe and operator cleanup can remove public object by path. Documented residual.
- External URL media is not under BOMI object control; withdrawal only hides the record, not the third-party URL.
- Our quarantine source delete after approval is best-effort; failure logs a warning and leaves an orphan, safe because it stays private; maintenance helper handles pending expired items and approved source cleanup requires operator check if failed.
- Proposed migration 0035 must be owner-applied for scheduled cross-tenant cleanup; per-operator cleanup endpoint and explicit reject already work without it. Core media approval/preview/reject/withdraw does not require schema migration.
- No real media upload, R2 call or hosted SQL was performed.

---

## 6. Tests run (exact commands and results)

All tests ran locally with mocks or the disposable local PostgreSQL Docker container at `127.0.0.1:54348`; no hosted database/bucket mutation.

- Focused Jest:
  `pnpm exec jest apps/server/src/modules/commerce/application/media-lifecycle.spec.ts apps/server/src/modules/commerce/application/media-upload.spec.ts apps/server/src/infrastructure/storage/r2-media-storage.spec.ts apps/server/src/infrastructure/storage/r2-object-storage.spec.ts apps/server/src/modules/commerce/application/delivery-availability.spec.ts packages/validation/src/storefront-commerce.spec.ts apps/web/src/lib/storefront-public.server.spec.ts apps/web/src/lib/storefront-delivery.spec.ts apps/web/src/lib/storefront-signing.spec.ts apps/web/src/lib/storefront-catalogue-client.spec.ts --runInBand`
  → **10 suites passed, 87 tests passed**.
- Full Jest: `pnpm test`
  → **76 passed suites, 12 skipped; 340 passed tests, 53 skipped (393 total)**. Skipped suites are repository environment-gated PostgreSQL/HTTP database suites (requiring local/test DB env); storefront-related DB suites were run through the disposable harness below.
- Disposable PostgreSQL harness: `pnpm test:storefront-disposable`
  → **66/66 script checks passed**; embedded Jest **4 suites / 25 tests passed** (`commerce.integration.spec.ts`, `storefront-http.integration.spec.ts`, `storefront-acceptance-http-database.spec.ts`, `storefront-orders-http-database.spec.ts`), including new quote authority capability/coverage/slots/collection tests and acceptance media status bypass checks. Fresh schema apply included proposed `0035` migration file on the disposable container only.
- Playwright resilience (local mock API + dev server):
  `PLAYWRIGHT_CHROME=1 BOMI_STOREFRONT_RESILIENCE_E2E=1 STOREFRONT_TEMPLATE_SLUG=acceptance-store STOREFRONT_TEMPLATE_KEY_PREFIX=sf_00000000000000aa STOREFRONT_TEMPLATE_SIGNING_SECRET=test-signing-secret BOMI_API_URL=http://127.0.0.1:4000 STOREFRONT_TEMPLATE_API_TIMEOUT_MS=1000 pnpm --filter @bomi/web exec playwright test tests/storefront-public-resilience.spec.ts --reporter=line --workers=1`
  → **9/9 passed** after follow-up (adds external image fallback test; healthy, not-found, timeout, 503, 390px/1280px long-name headers, delivery coverage/slots + hidden collection, external image fallback, demo isolation).
- Playwright storefront demo: `PLAYWRIGHT_CHROME=1 pnpm --filter @bomi/web exec playwright test tests/storefront-demo.spec.ts --reporter=line --workers=1`
  → **4/4 passed** (including 390px no-overflow assertion).
- Playwright workspace docs: `PLAYWRIGHT_CHROME=1 pnpm --filter @bomi/web exec playwright test tests/storefront-workspace-docs.spec.ts --reporter=line --workers=1`
  → **2/2 passed**.
- Typecheck: `pnpm typecheck` → passed all workspace projects + Prisma schema validation.
- Build: `pnpm build` → passed (including `/store/[slug]`, `/store/demo`, `/storefront-studio`, workspace routes).
- ESLint changed TS/TSX files → 0 errors; Prettier check changed TS/TSX files → all matched; `git diff --check` → exit 0.

---

## 7. Build/typecheck/mobile evidence

- Build and typecheck passed as above; production build route list includes storefront routes and workspace.
- Mobile evidence:
- Playwright resilience at 390px with `"The Extraordinarily Long Synthetic Staging Kitchen and Neighbourhood Table Collective"`: `document.documentElement.scrollWidth <= innerWidth` and `document.body.scrollWidth <= innerWidth`; Open menu/mobile nav and Open bag/cart remain visible and operable.
- Desktop 1280px with same name: no horizontal overflow; brand title/name, Storefront nav, View menu and bag controls visible/operable.
- Demo mobile 390px test asserts no horizontal overflow.

---

## 8. Proposed synthetic fixture (summary; full SQL in companion file)

File: `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-SYNTHETIC-FIXTURE-PROPOSAL-001.sql`

- References synthetic storefront `82a0aa37-cbb4-4a6c-97ce-f2be7a6efae3` / `staging-smoke-mxnoso8g`, tenant `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`, business `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab`, zone `4d0eff71-b3c4-4422-9962-599db2555831` (“Smoke zone”, fee 50000 minor, lead time 30 min, min order 0, free threshold none).
- Adds coverage area: locality `Achara Nkaleke` (`77bb6596-f701-4d24-926f-5c6198d72d93`), LGA Abakaliki (`800dc9b4-18e7-4f75-b50b-dab3c1906d79`), state Ebonyi (`f6b72f08-d6c9-438f-9377-0f1315463bd2`). Intended test address: Ebonyi / Abakaliki / Achara Nkaleke / “1 Synthetic Staging Road”.
- Adds 7 active delivery slots (day 0–6) 09:00–17:00 Africa/Lagos, cutoff 15 minutes, capacity 5 each; fees: ₦500 delivery, lead time 30 min; free delivery threshold null; min order ₦0.
- Collection: primary delivery test matrix does **not** require a collection point. Optional commented SQL adds synthetic point “Synthetic Staging Collection Point” and enables collection capability only if owner separately authorizes collection hosted verification; current capability collection=false intentionally stays unchanged.
- Before fixture (current): delivery options `available=false`, reason `no_coverage`; collection `available=false`, reason `capability_disabled`; checkout shows clear unavailable messaging, no misleading geography promises; cabinet `Collection` not advertised.
- After fixture: delivery options `serviceEnabled=true`, `available=true`, `reason=null`, coverage area list + slot windows returned; checkout filters geography to Ebonyi/Abakaliki/Achara Nkaleke, shows slot windows, allows delivery quote for that locality; out-of-coverage LGA/locality/state refused by backend `409 delivery_unavailable`; collection remains hidden/disabled unless optional section applied.
- Validation queries and reversal/cleanup instructions included in SQL file; owner must execute and verify; not executed by agent.

---

## 9. Hosted transactional verification plan (not executed) and side-effect inventory

### 9.1 Preconditions
- Owner reviews/accepts code; deploy separately authorized (Render API + Vercel web).
- Owner applies proposed SQL migration `0035` if scheduled cleanup is wanted (owner SQL, separately authorized).
- Owner applies primary synthetic fixture SQL and runs validation queries; owner verifies public storefront shows delivery covered/slots and collection remains hidden/disabled.
- No payments, notifications, receipts, or real customer data; synthetic names/email/phone only; use a fresh synthetic storefront/order fixture if owner prefers isolation over reusing `staging-smoke-mxnoso8g`.
- Hosted execution explicitly approved before any POST quote/order.

### 9.2 Controlled hosted test sequence
1. Read-only GET public storefront `/store/staging-smoke-mxnoso8g`, `/store/demo`, `/store/incorrect-slug`; verify HTML markers, delivery coverage/slots, collection hidden, no secret markers. Inspect DB pre-state counts.
2. Media publication states: use a separate owner-approved synthetic media test only if authorized; submit synthetic upload-intent (quarantine bucket only), upload disposable tiny image (not real/sensitive), create metadata (`pending`), verify direct public URL 404/unavailable, verify pending absent from public catalogue, preview via operator endpoint, approve (copy to public), verify public URL works and appears only after approval + link/product publish; reject/withdraw tests with synthetic images only. Confirm audit events and bucket separation. If hosted media upload not authorized yet, defer to local disposable/mock evidence and record not hosted-verified.
3. Quote for covered synthetic address + valid slot: POST signed/BFF quote with synthetic product/variant and Ebonyi/Abakaliki/Achara Nkaleke address, requestedFor a future Monday/time within 09:00–17:00 WAT and >30 min lead. Expect 201; verify server repriced subtotal, delivery fee 50000, total, expiry, zone/slot ids.
4. Negative quote checks: different locality/LGA/state -> 409 `delivery_unavailable`; collection request (capability disabled or no point) unless optional fixture enabled -> 409 `collection_unavailable`; no-slot case verified separately in disposable tests (do not mutate hosted slots during transaction test unless owner-approved).
5. Order creation: POST BFF `/api/store/[slug]/order` with quoteId, synthetic customer name/phone (and synthetic email), privacy consent referencing active privacy policy version `smoke-mxnoterg` id `6ce949df-076d-4545-868b-f8fa57a71c44`, fresh Idempotency-Key. Expect 201, reference `ORD-…`, status pending, paymentStatus not_required, totals match quote, guestAccessToken in server response only if direct API; BFF strips token and sets `sf_order_token` HttpOnly/SameSite=secure cookie.
6. Idempotency: repeat exact request same key -> 201/200 replay with same reference and `idempotentReplay: true`, no guestAccessToken, no duplicate records; same key different customer -> 409 `idempotency_conflict`; different key same converted quote -> 409 `quote_expired`.
7. Tracking: GET BFF order tracking with cookie -> 200 safe order (status, items, totals, events; no id/customerId/contactEmail/internal fields); without cookie or wrong token/reference -> 404 `order_not_found`; verify order reference alone not sufficient.
8. Operator visibility/isolation: authorised operator GET `/api/v1/commerce/orders?...` sees order with tenant/business scope; read-only permission sees but cannot status/assign; other tenant/storefront gets 404; invalid status transition 409; confirm audit/event rows.
9. Audit/log scan: query `audit_events` for `commerce.quote_created`, `commerce.order_placed` (plus media events if applicable); inspect structured logs absence of secrets/guest tokens/signatures/customer data; scan visitor HTML for secret markers.

### 9.3 Persistent side effects expected from successful delivery test (single run)
| Record / artefact | Table / location | Expected effect | Retention / cleanup |
|---|---|---|---|
| Quote header | `commerce_quotes` | +1 row (open→converted; totals, fulfilment, zone/slot, address JSON, TTL, fingerprint) | Retain as staging evidence; app RLS has no DELETE. Cleanup only owner-authorized SQL; never hide test activity silently. |
| Quote lines | `commerce_quote_lines` | +1 per item (price snapshot) | Retained with quote; no app DELETE. |
| Guest customer | `commerce_customers` via `bomi.storefront_guest_customer` | +1 guest (or reuse by email/phone), status guest | Can be anonymised/retained per owner privacy policy; no app DELETE. Use unique synthetic email/phone to isolate. |
| Customer-storefront link | `commerce_customer_storefronts` | +1 active link | Retained; no app DELETE. |
| Consent rows | `commerce_consents` | +1 privacy (+ optional marketing/terms if sent) with quote/fingerprint evidence | Retained evidence; no app DELETE. |
| Order header | `commerce_orders` | +1 row pending/not_required, reference, guest token hash+expiry, idempotency key, quote id, totals, contact | Retained staging evidence; status can move via operator workflow; no app DELETE. |
| Order lines | `commerce_order_lines` | +N snapshot rows | Retained. |
| Order event | `commerce_order_events` | `order_placed` event; later operator status events if any | Retained append-only. |
| Quote conversion | `commerce_quotes` status via `storefront_convert_quote` | quote marked converted/locked; second order rejected | Retained. |
| Audit events | `audit_events` (via `record_commerce_audit`) | `commerce.quote_created`, `commerce.order_placed` (plus any operator actions) | Append-only/audit; must not be deleted. |
| Order tracking cookie | Browser `sf_order_token` HttpOnly, SameSite=lax, Secure in prod, path `/`, 30 days | Client-side cookie only in test browser/context | Clear by closing test context/clearing cookies. |
| Auth/rate-limit/nonce telemetry | `commerce_storefront_auth_events`, nonces, rate limit counters | +allowed events/nonces/rate-limit hits per signed request | Normal retention cleanup; not business records. |
| Structured logs | Vercel/Render logs | Sanitized request/error events, no secrets | Provider retention; avoid printing tokens. |
| Media (if separately tested) | `commerce_media`, `commerce_product_media`, `audit_events`, R2 quarantine/public objects | pending→approved/withdrawn synthetic media; audit events; quarantine source removed on approval | Never use real images; approve/reject/withdraw cleanup; if retained, synthetic only. |

No payment, refund, notification, email/SMS/WhatsApp, receipt, or external customer side effects are implemented or triggered. No notification outbox provider is active for storefront orders.

### 9.4 Isolation and cleanup
- Identify synthetic records by dedicated synthetic email/phone (e.g., `sc-int-pre-01@example.test`, phone `08000000000`), synthetic test reference, and test run timestamp; record all IDs before/after in report.
- Prefer a fresh synthetic storefront/order fixture over reusing existing hosted records if owner wants minimal persistent footprint; however creating a new storefront also writes storefront/capability/audit records and needs template slug update; reusing `staging-smoke-mxnoso8g` with explicit evidence retention is simpler.
- Do not assume DELETE access: `bomi_app` has no DELETE grant on commerce tables; app RLS has no DELETE; API exposes no media delete (withdraw only). Owner SQL deletion is not an undocumented cleanup strategy. Retain quotes/orders/customers/consents/audits as staging evidence unless owner approves a separate documented data-retention cleanup.
- Reverse fixture after tests via SQL file section D: withdraw fixture slots (safe with historical references), remove coverage area; optional collection point/capability reversal if used.
- Idempotency isolation: use unique key per run e.g. `sc-int-pre-01-order-<timestamp>`; never reuse previous keys; wrong-customer conflict test uses same key; subsequent distinct-key test uses new key/quote.
- R2/media cleanup if approved: withdraw synthetic media via API (deletes public object) or reject pending (deletes quarantine); verify public URL stops serving; quarantine abandoned cleanup maintenance runs per TTL.

---

## 9.5 Hosted read-only verification (existing deployment unchanged)
Read-only checks were performed against the existing hosted staging deployment on 15 December 2026 without deployment/mutation:
- `GET https://bomi-murex.vercel.app/store/staging-smoke-mxnoso8g` → `200`, renders synthetic storefront (existing deployed release still shows old “Collection available” behaviour until new code is authorized/deployed).
- `GET /store/incorrect-slug` → `200` route-specific not-found UI; `GET /store/demo` → `200` sample; `GET /storefront-studio` → `200`.
- No signing-secret/key-prefix/signature/internal markers in HTML.
- `GET https://bomi-gtxf.onrender.com/health/ready` → `200` `status: ok`, `database_url: ok`, `r2_credentials: ok`.
- Read-only DB check before/after probes: orders 0, quotes 0, customers 0, consents 0, media 1, fixture areas 0, fixture slots 0, collection points 0, collection capability enabled 0 (all unchanged); auth events increased 200→208, all `allowed / ok` (normal signed-GET telemetry). No hosted SQL or business record mutation was performed.

---

## 10. Documentation updates

Updated/included:
- Infrastructure setup runbook: quarantine-to-public workflow, env vars, owner SQL migration 0035 note, fixture reference, media verification updated.
- Admin operations guide: media pending/preview/approve/reject/withdraw, permissions, quarantine/TTL, collection/delivery capability rules, fixture setup validation, troubleshooting updates.
- Business user guide: photos pending until approved, preview/reject/withdraw, collection/delivery requirements in plain language, what business users vs BOMI admins can do.
- This implementation report + synthetic fixture proposal SQL.

---

## 11. Remaining risks and blockers (historical implementation-stage record — superseded by §14 final deployment reconciliation)
- Hosted staging still runs previous release; new code not deployed/pushed (authorization boundary). Hosted read-only checks only confirm existing state unchanged/healthy.
- Proposed migration 0035 not applied; scheduled abandoned cleanup inactive until owner applies it (operator endpoint/unit cleanup available). Core media workflow does not require schema change.
- Synthetic fixture not applied; hosted storefront still shows no delivery coverage and collection hidden after new deployment until owner runs fixture SQL.
- Hosted transactional verification (quote/order/tracking/media upload) still requires separate owner authorization and deployment; not executed.
- Strict HTTP 404 still requires separate UX/SEO streaming-boundary remediation.
- Payments, notifications, receipts, registered customer accounts remain unimplemented/disabled.
- Hosted R2 bucket policy/CORS/public access not independently verified from this environment; no uploads performed.
- External media remains third-party URL controlled; legacy pending public-bucket records residual noted.

---

## 12. Changed-file inventory and local Git status (historical implementation stage — superseded by §14)
See final report for exact list. Changes remained uncommitted at the implementation stage; final commits `86e91b7`→`5fee48c` and pre-existing untracked `DSams Oven & Table/` / `zList` boundaries are recorded in §14.

---

## 13. Authorization confirmation
No hosted SQL, hosted DB mutation/schema/policy/RLS change, R2 upload, hosted quote/order/customer/consent/audit creation, payment, notification, deployment, push, merge, credential/env change, or D Sams modification occurred during the original local implementation stage. Hosted reads were read-only; local disposable PostgreSQL container tests only.

## 14. Final deployment and acceptance reconciliation addendum (16 December 2026)

Historical §§1–13 describe the local implementation and initial review stage; several statements there (for example deployment pending, migration/fixture not applied) were superseded by separately authorised later execution and are preserved as history. Final state: final deployed commit `5fee48c24429a33deccfd25f586da6aba70c3b06` on `origin/main` (commits `86e91b7`, `3a08ed5`, `c4c1e24`, `5fee48c`); Render healthy/246 OpenAPI paths (deployment ID not independently retrieved); Vercel `dpl_NCfWkkuxXnqok1zcMNDRwvQmHKSy` READY; migration 0035 applied/security-verified on hosted staging 15 December 2026 (do not reapply); hosted media lifecycle 13/13, delivery 7/7, responsive browser/reliability 17/17, security regression 7/7; final local Jest 77/344 (397 total), disposable 110/110 + embedded 4 suites/25 tests. Owner acceptance is reconciled to this implemented and verified staging scope, limited to SC-INT-PRE-01 scope and not implying production readiness/full commerce activation. All limitations remain explicit and open: positive collection with active point not hosted-tested; delivery-disabled negative not hosted-tested; hosted timeout/503 injection not performed; maintenance login/`DATABASE_URL_MAINTENANCE` unconfigured and scheduled cross-tenant cleanup inactive; broad hosted R2 inventory/legacy-media remediation not performed; Render deployment ID not independently retrieved; synthetic fixture (1 coverage area + 7 active slots), 2 open synthetic quotes and 12 withdrawn synthetic media retained in staging (no removal/alteration without separate authorisation); no hosted order/payment/notification journey. The §3.4 strict HTTP 404 limitation is now separately tracked as open defect `SC-DEF-001` (`BOMI-STOREFRONT-COMMERCE-DEFECT-001-MISSING-STOREFRONT-HTTP-404.md`): root `apps/web/src/app/loading.tsx` streaming boundary; required local resolution and automated 404/missing + 200/existing tests with intact UX/loading/error states and no unrelated routing changes; must be resolved before any production-ready declaration; does not reopen SC-INT-PRE-01. No additional hosted mutation or code change occurred in this reconciliation. SC-NOT architecture/implementation proposal is submitted for owner review only; no implementation/provider activation/secrets/messages authorised.
