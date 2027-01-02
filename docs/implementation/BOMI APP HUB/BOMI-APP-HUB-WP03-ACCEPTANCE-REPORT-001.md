# BOMI App Hub — WP03 BOMI Moments — Implementation and Acceptance Report 001

**Date:** 2 January 2027
**Work package:** WP03 — BOMI Moments application
**Status:** ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED (owner decision, 2 January 2027)
**Authorization:** Owner WP03 implementation authorization following WP02 acceptance, 2 January 2027
**Scope boundary:** Local implementation, additive migrations, disposable verification and local UI/build checks only. No hosted migration, deployment, D Sams change/push/deploy, public event publication, live customer uploads, production credential or paid provider change was performed.

---

## 1. Exact local commits

- `c4fa503` — `feat(moments): WP03 events, guest uploads, private R2 media, moderation and galleries` (database, server, validation/contracts, tests, scripts, dependencies)
- `7a983a7` — `feat(moments): WP03 operator workspace, guest upload experience and public gallery` (BOMI web UI, public pages/proxies)
- `d621cbb` — `fix(moments): redact guest upload tokens and session ids from HTTP logs`
- D Sams repository was not changed in WP03; previous local commit `2c59397` remains unpushed/unmerged.
- WP01/WP02 accepted commits preserved: `e861754`, `7132fed`, `9cdc6f4`, `49cb438`, `5f0106b`, `5a18dfc`.

## 2. What was implemented

### A. Event management
- Additive `moments_event_categories`, `moments_events`, `moments_permission_grants` tables with composite tenant/business/installation FKs.
- Per-installation configurable event categories: defaults seeded lazily (birthday, wedding, anniversary, corporate event, graduation, celebration, other); authorised creation, relabel, reorder and archival; immutable codes; no hardcoded-only event types.
- Events linked to a specific BOMI Moments installation/business: name, celebrant/organiser, category, date, optional start/end time, description, unique public slug, event status (`active`/`suspended`/`archived`), upload status (`open`/`closed`), gallery status (`draft`/`published`/`unpublished`/`suspended`), gallery visibility (`private`/`restricted`/`public`).
- Event create/edit/suspend/reactivate/archive, upload access toggle and gallery settings APIs with permission separation and audit. Archived events are terminal; install/config/gallery defaults read from the installation configuration (`guestUploadsEnabledByDefault`, `defaultGalleryVisibility`, `retentionDays`, upload limits/types).
- Business-facing Moments workspace `/moments` and event workspace `/moments/[id]`: event list/stats, category manager, create/edit forms, lifecycle/upload controls, QR/upload-grant panel, gallery controls and moderation queue.

### B. Guest access and QR
- `moments_upload_grants`: dedicated random 32-byte base64url event-scoped upload credentials, only SHA-256 hashes stored, purpose `upload`, expiry (1–720 hours, default 72) and revocation; token plaintext returned once at issuance.
- QR generation via `qrcode` producing SVG server-side; upload URL is an env-configurable stable token-addressed route `/moments/upload/<token>` (default `MOMENTS_PUBLIC_BASE_URL`), independent of event name/slug/id.
- QR route stability and slug rename verified; revoked/expired/closed/suspended/archived event access denied server-side.
- Guests need no BOMI account. Public context response omits tenant/business/installation/grant identifiers, secrets and storage paths.

### C. Guest photography and uploads
- Standalone mobile-first guest upload page `/moments/upload/[token]`: clear **Capture a Moment** action (`capture="environment"` file capture after user gesture, with copy that camera permission follows the user tap and is not automatic), alternative existing-photo picker, preview/confirm/cancel, upload progress, success, clear error and retry states.
- Public upload API:
  - `GET /api/v1/moments/public/upload/:token` safe context;
  - `POST .../sessions` creates a short-lived (15 min) narrowly scoped upload session via `SECURITY DEFINER` function;
  - `POST .../sessions/:sessionId/complete` verifies and finalises media.
- Server-side limits: configurable allowed image types (jpeg/png/webp), max bytes from installation config capped at 25 MB, 3 pending sessions per grant, 500 media per event, rate limits for context/intents/completions per token and client key.
- Idempotency key deduplication: repeated intents return the same session/completed result; repeated completion returns duplicate result without creating extra media; interrupted uploads can retry after the object arrives; verification failures mark the session failed.
- Direct-to-private-R2 presigned upload intent implemented using server-side S3 presign (`content-type` only header, no storage credentials to browser); local disposable verification simulates the private object store via `BOMI_MOMENTS_LOCAL_OBJECT_DIR` (never in production).

### D. Media storage and gallery
- `moments_upload_sessions`, `moments_media`, `moments_media_derivatives`, `moments_rate_limit_counters` with FORCE RLS and strict private key naming `${tenantId}/moments/${installationId}/${eventId}/${sessionId}.ext`.
- Private bucket selection: `MOMENTS_R2_BUCKET` or existing private `R2_BUCKET`; rejects `public`/commerce public bucket; no public ACLs or public buckets.
- Verification on completion: HEAD/metadata size + content type check, byte download, SHA-256 checksum check (when supplied), decode/validate with `sharp` (magic-byte-backed format match, dimensions, single-frame restriction), thumbnail derivative generated (max 480px JPEG) and stored privately; original/derivative metadata recorded only after verification.
- Media metadata includes public reference `MOM-XXXXXXXXXX`, event/installation/grant association, filename, MIME, size, checksum, dimensions, moderation/processing status, retention_until from installation `retentionDays`.
- Authorised delivery: authenticated operator media proxy/API stream (thumbnail/original, `private, no-store`, nosniff); public gallery API/media stream only for events with `gallery_status=published` and `gallery_visibility=public`, and only media with `moderation_status=approved` and `processing_status=ready`.
- Public BOMI-hosted gallery `/moments/gallery/[slug]` renders approved photos through same-origin proxy URLs using public references only (no internal UUIDs, bucket or object keys).
- Manual moderation states: `pending`, `approved`, `rejected`, `hidden`, `removed` (removed terminal); DB trigger enforces transitions; only approved media appears publicly. No paid content-safety provider integrated.

### E. Business administration and security
- Permissions seeded: `moments.events.manage`, `moments.media.moderate`, `moments.gallery.manage`, `moments.media.download` with exact-node `moments_permission_grants` table, grant-administration trigger, effective-permission union, operating-business discovery integration and `business_moments_admin` role template.
- `moments_*` RLS policies require active membership, selected tenant, exact business permission; public guest access only through token/slug `SECURITY DEFINER` functions; no direct guest table grants; no DELETE grants on event/media tables; upload sessions/media/derivatives are definer-written only.
- `bomi.record_moments_audit` records category/event/grant/media/gallery actions; guest upload finalisation writes append-only audit event with null actor; HTTP log redaction strips guest upload tokens and session IDs.
- UI displays public media references and event names/status/counts rather than raw internal IDs; mutation controls shown only for authorised permissions; server enforcement remains authoritative.

## 3. Files and migrations changed

### Database
- Added `database/migrations/0101_moments.sql` (4 permissions, app version required permissions update, 8 tables, integrity/moderation/session/grant/category triggers).
- Added `database/functions/012_moments.sql` (`record_moments_audit`, `current_actor_holds_moments_permission`, `moments_rate_limit_hit`, public upload context/session/finalize/fail functions, public gallery/media/object functions, app-aware operating-context functions including moments grants).
- Added `database/policies/042_moments_rls.sql` (FORCE RLS on 8 tables, operator policies, additive installation/config read policies).
- Updated `database/prisma/schema.prisma` with 8 matching models.
- Updated `.env.example` with optional `MOMENTS_R2_BUCKET`, `MOMENTS_PUBLIC_BASE_URL` and local-disposable-only `BOMI_MOMENTS_LOCAL_OBJECT_DIR`.

### Server / packages / tests
- Added `packages/validation/src/moments.ts` (+ `moments.spec.ts`) and `packages/contracts/src/moments.ts`; exported from indexes.
- Added `apps/server/src/modules/moments/application/{moments.ts,moments-storage.ts,moments-image.ts,moments-qr.ts}`.
- Added `apps/server/src/api/moments.controller.ts` and `moments-public.controller.ts`; registered in `app.module.ts`.
- Updated permission plumbing (`require-permission.ts`, `permission-grant-table.ts`, `list-effective-permission-grants.ts`, `operating-hierarchy-list-filter.ts`, `role-templates.ts`, `access-admin.server.ts`) and HTTP log redaction (`http-logging.interceptor.ts`).
- Added `apps/server/test/app-hub-wp03-http-database.spec.ts`, `http-logging.interceptor.spec.ts`, WP03 disposable schema/runner and `pnpm test:app-hub-wp03`.
- Added runtime dependencies `sharp@^0.35.6`, `qrcode@^1.5.4`, dev `@types/qrcode@^1.5.6` (OSS, no paid service).

### Web
- Added operator pages `apps/web/src/app/(app)/moments/page.tsx` and `[id]/page.tsx`.
- Added public pages `apps/web/src/app/moments/upload/[token]/page.tsx`, `apps/web/src/app/moments/gallery/[slug]/page.tsx` and public/operator API proxy routes.
- Added components: `GuestUploadExperience`, `EventCreateForm`, `EventEditForm`, `EventLifecycleActions`, `EventCategoriesManager`, `GalleryControls`, `UploadGrantsPanel`, `ModerationQueue`.
- Updated nav config/access, API proxy root/PATCH support, middleware public prefixes, access-admin grant audit types.

## 4. Test commands and actual results

| Check | Command | Result |
|---|---|---|
| WP03 disposable PostgreSQL 16 + real NestJS HTTP + local private storage simulation + direct RLS | `node scripts/database/run-app-hub-wp03-http.mjs` (same as `pnpm test:app-hub-wp03`) | **PASS — 5/5 tests** |
| WP01 disposable regression | `node scripts/database/run-app-hub-wp01-http.mjs` | PASS — 5/5 |
| WP02 disposable regression | `node scripts/database/run-app-hub-wp02-http.mjs` | PASS — 6/6 |
| Existing storefront commerce disposable regression | `node scripts/database/storefront-commerce-disposable-test.mjs` | PASS — 149/149 |
| Full BOMI Jest suite | `npx jest --runInBand` | PASS — 149 suites passed (37 DB-gated skipped), 689 tests passed (237 skipped); later added log-redaction spec PASS 1/1 |
| BOMI workspace typecheck + Prisma validate | `pnpm typecheck` | PASS — all 9 workspace projects |
| BOMI web production build | `pnpm --filter @bomi/web build` | PASS |
| BOMI lint | `pnpm lint` | PASS — 0 errors; 1 pre-existing unrelated warning (`StorefrontImage.tsx`) |
| Validation/static tests | `npx jest packages/validation/src/moments.spec.ts tests/app-hub.spec.ts --runInBand` | PASS — 7 tests |
| D Sams regression | `npm test`, `npm run typecheck` in `DSams Oven & Table` | PASS — 90/90 tests, typecheck clean; no D Sams files changed in WP03 |

### WP03 disposable evidence coverage (requirements 1–15)
1. Event creation/editing/archive, lifecycle transitions, business/installation ownership and cross-business denial; categories defaults/creation/update/archival and installation-scoped validation.
2. Config-driven event defaults verified (A1 restricted/open vs A2 public/closed).
3. Installation-to-event association and cross-installation category rejection.
4. Guest credential generation, SHA-256 hash-only storage (plaintext not in DB/audit), expiry rejection, revocation rejection, closure/suspension gating.
5. QR URL token-addressed route survives event rename/slug change; safe public context response has no internal IDs.
6. Camera and existing-photo paths (JPEG capture path and PNG existing-photo path) tested through upload API/verification; mobile UI implemented and built.
7. File type/size/pending-session limits, invalid input rejection, rate-limit helper verified (2 allowed then denied).
8. Upload authorization, private bucket marker, tenant-key prefix, server-side metadata/size/type/checksum/`sharp` verification, thumbnail derivative file existence.
9. Media metadata/event/installation/grant/session association, retention date, public reference, checksum, dimensions, moderation/processing status.
10. Gallery visibility/moderation enforcement: pending/rejected/hidden/removed media never public; approved-only public gallery; private/restricted/unpublished/suspended gallery denial; upload closure does not remove published gallery.
11. Approve/reject/hide/remove API and audit records verified with actor/business/event/status payloads.
12. Cross-event token/session isolation, cross-business/tenant event and media isolation, direct RLS visibility per business/tenant/no-tenant.
13. FORCE RLS on 8 tables; no DELETE grants; definer-only upload session/media/derivative writes; operator media update requires `moments.media.moderate`; non-moments grant insertion rejected 23514.
14. Failure handling, interrupted upload retry, duplicate intent/completion idempotency, invalid image rejection/failed session, checksum mismatch rejection, pending-session limit.
15. WP01 (5/5), WP02 (6/6), storefront (149/149) and full BOMI Jest regression pass.

## 5. Security and isolation evidence

- Strict tenant/business/installation/event scope at composite FKs, API checks and RLS; no broad service-role bypass or weakened existing policies.
- Public endpoints only execute token/slug-scoped `SECURITY DEFINER` functions returning safe fields and stream private bytes after visibility checks; guests have no direct table privileges.
- Upload credentials hashed at rest, expiring/revocable, purpose-scoped; token and session IDs redacted from HTTP logs.
- Private originals/derivatives only; no public bucket, permanent public URL or storage key/bucket exposure in public gallery/operator list responses.
- Manual moderation gate precedes all public gallery visibility; removed media terminal; audit append-only for administrative and guest upload actions.
- Existing platform residuals (R9, `authority_limits`, hosted worker/queue, monitoring exporter, R2 retention/restore evidence) remain unchanged/open.

## 6. Known limitations and unresolved defects

- Hosted migrations `0099`, `0100` and `0101` are **not applied**; no hosted deployment or live uploads.
- R2 presigned direct upload and private R2 derivative storage are implemented and typechecked but verified locally only through the disposable private-storage simulation; hosted R2 CORS/origin configuration is required before browser direct uploads in production and remains a separate approval/deployment gate.
- Retention/deletion execution job, sharing/restricted-access links, bulk downloads, formal versioned consent/removal-request workflow, and monitoring exporter integration are WP05 scope; `retention_until` metadata is stored now.
- Manual moderation only; no paid external content-safety provider (separate approval required).
- Public gallery supports public visibility only in WP03; restricted/private sharing links are WP05.
- Optional channel suspend/retire operator UI remains a recorded WP02 lifecycle limitation.
- D Sams consumption of Moments events/upload/gallery is WP04; D Sams repository unchanged in WP03.

## 7. Updated programme report and acceptance matrix

- `BOMI-APP-HUB-PROGRAMME-IMPLEMENTATION-REPORT-001.md` updated: WP02 accepted; WP03 implemented locally awaiting acceptance.
- `BOMI-APP-HUB-ACCEPTANCE-MATRIX-001.md` updated with WP03 local PASS rows and WP04/WP05 pending.
- `BOMI-APP-HUB-MOMENTS-OPERATIONAL-NOTES-001.md` records environment/operations notes.

## 8. Recommendation

**Owner decision (2 January 2027): WP03 ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED.** Owner accepted commits `c4fa503`, `7a983a7`, `d621cbb`, `b154c2d`; existing WP01/WP02 commits preserved. Hosted R2 round-trip/CORS, retention purge, restricted sharing, bulk downloads and formal consent/removal workflows remain recorded as outstanding WP05 or deployment-readiness work. Hosted migrations remain unapplied; no hosted release or production-readiness claim is made.
