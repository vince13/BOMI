# BOMI App Hub — WP04 D Sams Customer-Facing Integration — Implementation and Acceptance Report 001

**Date:** 2 January 2027
**Work package:** WP04 — D Sams customer-facing integration
**Status:** ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED (owner decision, 2 January 2027)
**Authorization:** Owner WP04 GO following WP03 formal acceptance, 2 January 2027
**Scope boundary:** Local implementation, additive migration/function, disposable verification, local production builds and Playwright integration checks only. No push, merge, deployment, hosted migration, production credential/secret change, channel registration change, public website/event publication, live customer upload, or R2 CORS/storage change was performed.

---

## 1. Exact local commits

### BOMI repository

- `4267a91` — `feat(moments): WP04 signed storefront Moments contract and disposable verification`
- `08c3f01` — `fix(moments): remove unused storefront upload helper import`
- WP04 documentation commit follows this implementation commit (reported separately at handover).

### D Sams repository (`DSams Oven & Table`, independent local repository)

- `a39b048` — `feat(moments): integrate BOMI Moments events, galleries and guest upload entry`

### Preserved accepted commits

- WP01: `e861754`, `7132fed`, `9cdc6f4`
- WP02: `49cb438`, `5f0106b`, `5a18dfc`; D Sams adapter local `2c59397`
- WP03: `c4fa503`, `7a983a7`, `d621cbb`, `b154c2d`; closure `51abf8f`
- No accepted commit was rewritten, squashed or discarded. Neither repository was pushed and D Sams was not merged/deployed.

## 2. Customer-facing functionality implemented

### A. Events discovery

- D Sams resolves a customer-facing Moments route from the published dedicated-page placement configuration (`publicConfig.path`, for example `/events`) through a catch-all App Router route. The path is not hardcoded: absent, suspended, unpublished or malformed deployment entries return 404 and render nothing.
- Event cards display event name, category, celebrant/organiser, date and optional times, a short description, approved photo count, cover preview from the D Sams BFF media proxy, and an upload-open indicator where applicable.
- Discovery shows only events returned by BOMI's signed storefront contract; BOMI enforces event active status, published public gallery visibility/status, active installation and published app/version. Suspended, archived, draft, restricted, private, unpublished, pending-moderation and removed content cannot be exposed.
- Existing D Sams header/footer, navigation, typography, palette and commerce pages are preserved. Published `navigation_item` placements add navigation entries only when returned by BOMI.

### B. Individual event pages

- Dedicated `${placementPath}/${slug}` pages show the event title, category, celebrant/organiser, date/time, venue line and description.
- Galleries render only approved, processing-ready media returned by BOMI. Images and originals are delivered through same-origin D Sams BFF routes using public media references only.
- Empty gallery, empty event list, loading skeleton (streamed discovery), unavailable event/API error, not-found and closed-upload states are implemented with D Sams visual language and accessible labels.
- No tenant/business/installation/event UUIDs, bucket names, object keys, private paths, operator credentials or internal configuration are returned or rendered. BOMI's public projection omits those fields, and D Sams strict normalisers reject extra keys.

### C. Guest upload integration

- Event pages include a **Share your photos** panel. On explicit user action it calls the D Sams BFF to mint an event-specific guest upload link through the signed BOMI endpoint.
- The panel displays the BOMI-generated inert SVG QR code (validated before embedding as a data URI) and an **Open upload page** link. The QR/link target is the stable BOMI token-addressed route `/moments/upload/<token>` built by BOMI from `MOMENTS_PUBLIC_BASE_URL`.
- Guest camera capture, existing-photo selection, preview/confirm, upload progress, server-side validation, private storage, moderation and retry behaviour remain exclusively in BOMI WP03. D Sams does not implement a second upload system and requires no D Sams or BOMI account.
- Closed uploads return `upload_closed` (BFF 409; panel shows the closed state) and expired/revoked links remain enforced by BOMI.

### D. Secure D Sams BFF

- Reuses the existing server-only signed BOMI storefront client (`requestBomiStorefront`) and a new signed binary variant (`requestBomiStorefrontBinary`) with the existing HMAC credential configuration. Credentials never reach the browser.
- New BFF routes:
  - `GET /api/apps/moments/events`
  - `GET /api/apps/moments/events/:slug`
  - `GET /api/apps/moments/events/:slug/media/:reference?derivative=thumbnail|original`
  - `POST /api/apps/moments/events/:slug/upload-link`
- Strict exact-key response validation for events, event details, media entries, upload links, safe URLs and inert QR SVG. Malformed shapes, extra internal fields, unsafe references, bad dates/times, invalid MIME types and active SVG content are rejected.
- Fail-closed handling: missing/malformed deployment or absent published placement returns 404 `moments_not_published`; malformed BOMI responses return 502 `moments_invalid_response`; authentication failures, timeouts, network failures and upstream 5xx return 503 `moments_unavailable`; missing events/media return 404; closed uploads return 409; BOMI rate limits return 429.
- Responses set `Cache-Control: private, no-store`. Media proxy allowlists `image/jpeg`, `image/png`, `image/webp`, sets `X-Content-Type-Options: nosniff`, `Content-Disposition: inline`, and caps proxied bytes. No module-level caching or demo data fallback is used.

### E. Placement-controlled presentation

- Uses the finite approved registry `APPROVED_APP_PLACEMENTS` for `bomi.moments` contract `v1`.
- Supported published placement types:
  - `dedicated_page` — resolves the configured path and event detail route through a published-placement gate.
  - `page_section` — renders an events section on the D Sams home page only when returned in the signed deployment.
  - `embedded_component` — renders a contained events block on home only when returned in the signed deployment.
  - `navigation_item` — existing header/mobile navigation builder adds only safe same-site published items.
  - `contextual_action` — renders a safe internal action button only when published.
- Unknown apps, contract versions, placement types, unsafe paths, `javascript:`/external URLs and unpublished placements are ignored or not rendered. Existing D Sams pages/components existing on disk never expose Moments without a published placement.
- No arbitrary remote JavaScript, HTML execution, generic plugin runtime or remote component loading is introduced.

### F. UX and regression

- Responsive card/grid layouts across mobile, tablet and desktop; shared D Sams design tokens and components; optimised image handling via `next/image` with `unoptimized` same-origin BFF URLs to avoid public caching of private media.
- Home page only performs the Moments events call when a published page-section/embedded/contextual placement exists; failures render a contained unavailable notice without disrupting commerce.
- Existing D Sams commerce catalogue, cart, checkout, delivery, product, careers, enquiry and site navigation code paths are unchanged except the additive home placement slot, header already supported placement nav from WP02, and additive Moments routes/BFF.

## 3. BOMI-to-D Sams integration architecture

```
Browser (D Sams domain)
  ├─ D Sams RSC pages / catch-all dedicated route
  │    └─ loadAppDeployments() signed GET /api/v1/storefront/apps/deployments
  │         └─ placement gate (published approved bomi.moments surface)
  │              └─ loadMomentsEvents/Event() signed GET /api/v1/storefront/moments/...
  │                   └─ BOMI NestJS MomentsStorefrontController
  │                        └─ StorefrontRequestRunner HMAC + storefront session RLS context
  │                             └─ SECURITY DEFINER bomi.moments_storefront_* functions
  │                                  └─ PostgreSQL FORCE RLS tables
  ├─ D Sams BFF /api/apps/moments/* (same server-side service layer)
  │    └─ media proxy (private, no-store) / upload-link minting
  └─ Guest QR / upload link
       └─ BOMI stable route /moments/upload/<token> (BOMI WP03 guest experience)
            └─ BOMI public upload API -> private storage -> moderation -> BOMI public gallery contract
```

- BOMI additive migration `database/migrations/0102_moments_storefront_api.sql` allows `moments_upload_grants.created_by` to be null for credentials minted by a signed storefront website entry (operator-issued grants still record the operator).
- BOMI additive functions `database/functions/013_moments_storefront.sql` expose signed-storefront-only `SECURITY DEFINER` functions for public events, single event, event media metadata, private media object lookup and event-scoped upload-grant creation. They require an authenticated active/published storefront session, an active/published `bomi.moments` installation/app/version, and a published visible `bomi.moments` content placement (`dedicated_page`, `page_section`, `embedded_component`, `contextual_action`). `PUBLIC` execute is revoked; only `bomi_app` is granted.
- Upload-link creation: BOMI generates a random 32-byte token, stores only its SHA-256 hash, expires it in 2 hours, labels it `Website upload entry`, writes an append-only audit event with null guest actor and `source=storefront_website_entry`, and returns the token/path/absolute BOMI guest URL plus server-generated QR SVG.
- The guest then uses the existing WP03 public endpoints; BOMI validates the token, limits and image bytes, writes private originals/thumbnails, and sets media `pending`. Only after manual approval does the approved media appear in storefront event/gallery responses.
- Both BOMI and D Sams `PUBLIC` media responses are private/no-store; no public R2 bucket or public object URL is introduced.

## 4. Files and components changed

### BOMI (`4267a91`, `08c3f01`)

- Database: `database/migrations/0102_moments_storefront_api.sql`; `database/functions/013_moments_storefront.sql`; `database/prisma/schema.prisma` (nullable website-entry `created_by`).
- Contracts: `packages/contracts/src/moments.ts` (storefront event/detail/media/upload-link types).
- Server: `apps/server/src/modules/moments/application/moments-storefront.ts`; `moments-qr.ts` (absolute BOMI upload URL + QR SVG); `apps/server/src/api/moments-storefront.controller.ts`; `apps/server/src/bootstrap/app.module.ts`.
- Verification: `apps/server/test/app-hub-wp04-http-database.spec.ts`; `scripts/database/app-hub-wp04-disposable-schema.mjs`; `scripts/database/run-app-hub-wp04-http.mjs`; root `package.json` (`test:app-hub-wp04`).
- No BOMI web source was changed in WP04; the WP03 operator/guest UI build was re-verified.

### D Sams (`a39b048`)

- Services: `src/services/bomi/moments.ts`; `src/services/bomi/moments.test.mjs`; `src/services/bomi/client.ts` (signed binary fetch).
- Placement/contract: `src/lib/moments-placement.ts`; `src/components/apps/app-placement-registry.tsx`.
- UI: `src/components/moments/moments-ui.tsx`; `src/components/moments/moments-upload-panel.tsx`.
- Pages/routes: `src/app/[...sitePath]/page.tsx`; `src/app/[...sitePath]/error.tsx`; `src/app/api/apps/moments/events/route.ts`; `.../events/[slug]/route.ts`; `.../events/[slug]/media/[reference]/route.ts`; `.../events/[slug]/upload-link/route.ts`; `src/app/page.tsx`.
- Verification/docs: `scripts/verify-moments-bff-integration.mjs`; `package.json` test script; `docs/BOMI-INTEGRATION.md`.

## 5. Test commands and actual results

| Check | Command | Result |
|---|---|---|
| BOMI WP04 disposable PostgreSQL 16 + real NestJS HTTP + signed storefront auth + private local storage simulation | `node scripts/database/run-app-hub-wp04-http.mjs` / `pnpm test:app-hub-wp04` | **PASS — 5/5 tests** |
| BOMI WP03 regression | `node scripts/database/run-app-hub-wp03-http.mjs` | PASS — 5/5 |
| BOMI WP02 regression | `node scripts/database/run-app-hub-wp02-http.mjs` | PASS — 6/6 |
| BOMI WP01 regression | `node scripts/database/run-app-hub-wp01-http.mjs` | PASS — 5/5 |
| Existing storefront commerce disposable regression | `node scripts/database/storefront-commerce-disposable-test.mjs` | PASS — 149/149 |
| Full BOMI Jest | `npx jest --runInBand` | PASS — 150 suites passed (38 DB-gated skipped), 690 tests passed (242 skipped) |
| BOMI workspace typecheck + Prisma validate | `pnpm typecheck` | PASS — all 9 workspace projects |
| BOMI web production build | `pnpm --filter @bomi/web build` | PASS |
| BOMI lint | `pnpm lint` | PASS — 0 errors; 1 pre-existing unrelated warning (`StorefrontImage.tsx`) |
| D Sams unit/integration tests | `npm test` in `DSams Oven & Table` | PASS — 94/94 tests (90 existing + 4 new Moments contract/placement/client tests) |
| D Sams checkout validation regression | `npm run test:checkout` | PASS — 7/7 Playwright validation tests |
| D Sams typecheck | `npm run typecheck` | PASS |
| D Sams production build | `npm run build` | PASS |
| D Sams WP04 live local BFF/page integration (signed mock BOMI API + production D Sams server + Chrome/Playwright) | `node scripts/verify-moments-bff-integration.mjs` | **PASS — 11/11 checks** including mobile 390px, tablet 820px, desktop 1440px |
| D Sams lint | `npm run lint` | WP04 files: **0 errors/warnings**. Whole-repo lint reports **5 pre-existing errors / 2 warnings** in unrelated files (see limitations) |

### WP04 BOMI disposable suite coverage (5/5)

1. Signed public event discovery, event detail, approved-only media list, thumbnail/original private delivery headers, cover/count fields, omission of internal IDs/bucket/object keys/internal config, upload link token/hash-only storage, null guest actor audit, absolute BOMI guest URL/QR SVG and immediate public upload context acceptance.
2. Event suspended, gallery restricted/unpublished, upload closed, media hidden/rejected and pending moderation enforcement; closure of uploads keeps public gallery available; approved count/cover updates only after approval.
3. Published placement gating: suspending the placement hides events, event detail, media and upload links; republishing restores; unpublishing hides; state transitions verified.
4. Signed authentication failures (missing/bad signature/timestamp), channel/business/tenant isolation across A1/A2/B1, no-channel storefront fail-closed, cross-event 404 and public bytes only through signed storefront access.
5. Complete journey: D Sams signed upload-link mint -> guest public context -> session create -> private local-storage object -> completion with SHA-256 and `sharp` verification -> pending media hidden from storefront -> manual approval -> approved media visible/fetchable via storefront thumbnail and original.

### D Sams integration check coverage (11/11)

1. Full deployment renders home `page_section`, `embedded_component` and published navigation item.
2. Dedicated `/events` discovery, `/events/alpha-gala` detail with approved-only media, no pending/internal leakage, unknown/nested event 404.
3. BFF events/detail normalisation, no internal fields, media proxy bytes/headers/no-store/nosniff, unapproved and invalid references 404.
4. BFF upload-link POST returns BOMI guest URL + inert QR SVG and all mock signed BOMI requests carry valid HMAC signatures.
5. Section-only deployment keeps home section but hides dedicated page and navigation item.
6. No placement and malformed deployment fail closed: home renders nothing, dedicated page/BFF/media/upload-link 404.
7. BOMI auth failure, 503 downtime and network destroy: pages render graceful unavailable state; BFF returns 503 `moments_unavailable`.
8. Malformed BOMI moments responses (extra internal fields/unsafe QR): BFF 502 `moments_invalid_response`; event page never renders the malformed content.
9. Empty events state, unavailable/not-public event 404 and closed upload 409.
10. Responsive Playwright mobile/tablet/desktop: no horizontal overflow on list/detail, gallery images load, upload QR button renders QR and links to BOMI `/moments/upload/<token>` URL, no page errors.
11. Signature audit confirms deployment and upload-link signed requests and no browser credential exposure.

## 6. End-to-end journey verification mapping

| Journey step | Verification evidence |
|---|---|
| 1. Business creates Moments event in BOMI | WP03 disposable tests + WP04 seed/event fixtures (BOMI event lifecycle already accepted) |
| 2. Business publishes placement through App Hub | WP02 placement publication gating + WP04 placement publish/suspend/unpublish checks |
| 3. D Sams retrieves authenticated deployment | WP04 BOMI signed deployment + D Sams `verify-moments-bff-integration` signature/deployment checks (real BOMI disposable deployment endpoint tested in WP02 WP04 regression; D Sams mock checks exact HMAC) |
| 4. Event appears in published D Sams location | D Sams full deployment home `/events` checks; section-only/no-placement/malformed gates |
| 5. Visitor opens event page | D Sams `/events/alpha-gala` Playwright checks across 3 viewports, approved media only |
| 6. Guest scans QR -> correct upload page | D Sams BFF upload-link POST -> BOMI guest URL `.../moments/upload/<token>` + QR SVG; BOMI WP04 context accepts same token; WP03 public upload page built |
| 7. Guest uploads photograph through BOMI | WP04 BOMI journey test creates session, writes private local object, completes with checksum/verification; WP03 WP04 public flow |
| 8. BOMI validates/stores privately | WP04 `sharp` validation + private bucket marker + tenant-scoped key + thumbnail derivative + checksum + audit; WP03 presigned/size/type/limit tests |
| 9. After moderation approval photo visible in authorised gallery | WP04 pending hidden; DB moderation approval -> storefront detail/media shows approved photo; storefront original/thumbnail fetch |
| 10. D Sams displays approved gallery | D Sams BFF/detail/Playwright renders approved media through same-origin proxy and rejects/unrenders unapproved refs |

**Verification boundary:** The BOMI contract was exercised against real disposable PostgreSQL and NestJS HTTP; the D Sams production server was exercised against a strict local signed mock BOMI endpoint because no hosted BOMI deployment is authorised. No combined live hosted BOMI ↔ D Sams deployment or R2 round-trip was performed; this remains a deployment-readiness gate.

## 7. Security and data-isolation evidence

- **BOMI data exposure:** storefront functions return only safe event/media/upload fields; internal tenant/business/installation/event IDs, bucket names, object keys, original filenames, internal placement config and private paths are absent (verified in WP04 suite JSON assertions and D Sams strict extra-key rejection).
- **BOMI authentication:** signed storefront requests require existing HMAC headers and storefront session context; missing/bad signature, bad timestamp and unregistered/no-channel storefront fail closed; A1/A2/B1 channel/business/tenant isolation verified.
- **BOMI state gates:** placement must be published/visible and app/installation/version active; event must be active with published public gallery; media must be approved and processing-ready. Suspended, archived, private, restricted, unpublished, pending, rejected, hidden or removed content never appears.
- **Guest credentials:** website-entry via signed storefront is scoped to one event/public slug, 2-hour expiry, SHA-256 hash only at rest, null actor audit with source marker, BOMI rate-limited; plaintext token only returned to the D Sams BFF to build the guest QR/URL. BOMI public logging redacts tokens/session IDs (WP03). Guest upload remains token-scoped and account-free.
- **D Sams BFF:** credentials are server-only; browser talks only to same-origin D Sams routes; strict validation; fail-closed auth/timeout/network/5xx/malformed handling; no-store on all Moments JSON, upload-link and media responses; strict media MIME allowlist, size cap, `nosniff`, inline disposition; QR SVG checked for inert SVG only and rendered as data URI image, never injected as HTML; CSP unchanged and allows only self/data images/scripts.
- **No remote code/HTML:** registry maps finite approved apps/types to local React components; placement publicConfig strings are trimmed/bounded; URLs are validated same-site; no dangerouslySetInnerHTML or remote script execution.
- **Commerce isolation:** WP04 does not alter existing commerce APIs, catalogue/cart/checkout logic or storefront credential handling; D Sams existing tests/checkout validation and build pass; existing WP01/WP02/WP03/storefront regressions pass.

## 8. Known limitations and unresolved defects

- Hosted migrations `0099`, `0100`, `0101`, `0102`, functions `010`–`013` and policies `040`–`042` remain **unapplied**; no push, merge, deploy, channel registration, public page/event publication, live customer uploads, production credential/R2 CORS change or paid provider was performed.
- Hosted R2 presigned PUT round-trip and CORS for browser uploads remain outstanding deployment-readiness work; local verification uses BOMI's disposable private-storage simulation (`local-disposable://` URLs and `BOMI_MOMENTS_LOCAL_OBJECT_DIR`).
- Full two-process live browser journey across hosted-equivalent BOMI API + BOMI web + D Sams was not run; evidence is split between real BOMI disposable NestJS/PostgreSQL contract tests and D Sams production server against a strict signed mock BOMI fixture.
- WP05 remains outstanding: restricted sharing links, bulk/individual authorised downloads, formal consent/removal workflows, retention/deletion purge job, monitoring exporter integration, security review/runbooks and final programme verification.
- Manual moderation only; no paid content-safety provider.
- BOMI `0102` changes `moments_upload_grants.created_by` nullability; Prisma schema updated locally. No hosted schema change applied.
- D Sams whole-repo lint has **5 pre-existing errors and 2 warnings** unrelated to WP04: restricted `@/data/about-content` import in `src/app/about/page.tsx`; `<a>` link lint errors in `src/app/careers/page.tsx`; React purity `Date.now()` errors in `src/components/checkout/checkout-page.tsx`; unused warnings in `src/app/careers/[slug]/page.tsx` and `src/services/enquiries-client.ts`. WP04 files lint clean. These were not fixed to respect the boundary not to redesign unrelated D Sams pages.
- Optional channel suspend/retire operator UI remains the recorded WP02 lifecycle limitation.
- Existing platform residuals (R9, `authority_limits`, hosted worker/queue, monitoring exporter, R2 retention evidence) remain open/unclaimed.

## 9. Updated programme report, acceptance matrix and registers

- `BOMI-APP-HUB-PROGRAMME-IMPLEMENTATION-REPORT-001.md`: WP04 marked implemented locally awaiting owner acceptance; WP05 not started.
- `BOMI-APP-HUB-ACCEPTANCE-MATRIX-001.md`: WP04 rows updated with local PASS evidence and outstanding protected/deployment items; cross-programme scenarios updated.
- `docs/implementation/BOMI-MIGRATION-REGISTER-001.md`: `0102` and `013` recorded as **PREPARED — LOCAL ONLY / NOT HOSTED APPLIED**.
- `docs/implementation/implementation-register.md` and `docs/implementation/approval-register.md`: WP04 implementation, local commits and verification recorded; owner acceptance not presumed.

## 10. Recommendation

**Owner decision (2 January 2027): WP04 ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED.** Owner accepted commits `4267a91`, `08c3f01`, `c726521` and independent D Sams commit `a39b048`; all prior accepted commits preserved. **Explicit production release-verification requirement:** the absence of a combined hosted/live BOMI ↔ D Sams integration test (and hosted R2 round-trip/CORS) must be closed as a production release-verification gate before any production release; local split verification does not satisfy that gate. No hosted release, public publication, live upload or production-readiness claim is made.
