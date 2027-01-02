# BOMI App Hub & BOMI Moments — Operational Runbook 001

**Date:** 2 January 2027
**Audience:** Business administrators (BOMI operators) and platform engineers.
**Scope:** Local/prepared operations for WP01–WP05. Hosted activation steps require separate owner approval; commands below are prepared and must be executed only in the authorised environment.

## 1. Business administrator runbook

### 1.1 App Hub registration and installation
1. Sign in to BOMI with a user holding `apps.catalogue.read` / `apps.install` / `apps.configure` at the business (or tenant administrator grants).
2. Open **App Hub** → confirm **BOMI Moments** (`bomi.moments`, v1.0.0) is available and published in the catalogue.
3. Install for the intended business; configure `bomi.moments.config.v1` explicitly:
   - `guestUploadsEnabledByDefault` (controls upload access on new events)
   - `defaultGalleryVisibility` (`private`, `restricted`, `public`)
   - `uploadMaxBytes` (bounded by server max 25 MB)
   - `allowedImageTypes` (`image/jpeg`, `image/png`, `image/webp`)
   - `retentionDays` (default 90, range 1–3650)
   - optional display fields
4. Configuration versions and lifecycle events are retained; no secrets belong in app configuration.
5. Uninstalling retains historical data; retention/deletion remains a separate authorised process.

### 1.2 Website channel and placement publication
1. Register the website channel against the business storefront with adapter `dsams_nextjs` and capabilities (`dedicated_page`, `navigation_item`, etc. as supported).
2. Create placements, configure public config, move configured → ready for publication → published. Publishing requires `apps.publish`.
3. For D Sams Moments:
   - `dedicated_page` public config uses `path` (e.g. `/events`) and optional `title`/`description`.
   - `page_section` / `embedded_component` use `heading`/`description` (optional `limit` 1–12).
   - `navigation_item` uses `label`, `href` (same-site path), optional `position`.
4. Unpublishing/suspending a placement hides it from the deployment API without uninstalling; D Sams returns 404/does not render Moments.
5. D Sams retrieves placements via signed `GET /api/v1/storefront/apps/deployments`; deployment responses are cached no-store and never include internal config.

### 1.3 Event creation and publication
1. Open **Moments**; select business/installation. Categories seed lazily (birthday, wedding, anniversary, corporate-event, graduation, celebration, other); relabel/reorder/archive as needed.
2. Create event with name, celebrant/organiser, date, optional times, description, slug. Edit details until archived; archive is terminal.
3. Lifecycle controls: suspend/reactivate/archive; upload open/closed toggle; gallery draft/published/unpublished/suspended; visibility private/restricted/public.
4. Public galleries require event `active` + gallery `published` + visibility `public`; restricted share links require `restricted`; `private` is never exposed publicly.

### 1.4 Guest QR and uploads
1. On event page **Guest uploads & QR**, generate a link (label, 1–720 h expiry). Save the QR/link immediately; plaintext token is shown once and only its SHA-256 hash is stored.
2. Guests scan QR → mobile page `/moments/upload/<token>`; capture a photo or choose existing photo; review versioned consent notice and explicitly tick consent; confirm upload. No account needed.
3. Closing event uploads, suspending/archiving event, revoking link or expiring link blocks new uploads; existing published gallery is unaffected by closing uploads.
4. Revoked/expired tokens cannot resume; ask guest to obtain a new QR. Interrupted uploads can retry completion; duplicate idempotency keys do not create duplicate media.

### 1.5 Moderation
1. Event page **Moderation queue** shows pending/approved/rejected/hidden/removed counts and thumbnails.
2. Approve, reject, hide or remove (remove is terminal). Every decision is audited with actor/business/event/status/reason.
3. Only approved + processing-ready media appear in public/restricted galleries and are downloadable. Pending/rejected/hidden/removed media never appear publicly.
4. Manual moderation only; no external content-safety provider. Do not approve without review.

### 1.6 Restricted sharing and downloads
1. Set gallery **Published** + **Restricted**. Under **Restricted sharing**, generate a link:
   - `View only` (`gallery_view`) — view approved photos only; download endpoints return 403.
   - `View & download` (`gallery_download`) — view approved photos, download individual originals and bulk ZIP (max 100 photos / 100 MB).
2. Share URL `/moments/share/<token>` is private, noindex, no-store; plaintext shown once. Save/print QR/URL immediately.
3. Revoke to stop access immediately; underlying event/media remain. Changing visibility to public/private also disables share links (public serves public route; private serves nothing).
4. Operator downloads: event page **Download approved gallery (ZIP)** or moderation queue **Download** require `moments.media.download`; only approved/ready media download. Previewing originals inline remains available for authorised moderation views.

### 1.7 Consent, privacy and removal requests
1. Guests see notice `2027-01-02.v1` and must tick consent before confirm; consent records/audits retained.
2. Public page `/moments/remove` accepts event slug + optional `MOM-XXXXXXXXXX` reference, reason, details, optional contact. Requester receives `REM-XXXXXXXXXX`.
3. Event page **Removal requests** lists requests. Resolve as:
   - Remove photo (terminal; immediate removal from all galleries/downloads)
   - Hide / Reject (immediate exclusion; reversible by moderation)
   - Resolve without photo action (e.g. event-level concern)
   - Decline request
4. Resolution requires `moments.media.moderate`; decisions/audit include request reference and media change. Do not promise automatic deletion; operator must process and record decision.
5. Owner/legal review of notice/retention wording is required before live operation.

### 1.8 Retention, holds and deletion
1. Each installation sets `retentionDays` (default 90); media `retentionUntil` is recorded at upload. Removed media is eligible after the configured removed grace window (default 24 h).
2. To retain media/event beyond normal retention (legal/operational hold):
   - Event hold: event page **Retention holds**, requires `moments.events.manage` + reason. Blocks purge for all event media, including removed ones.
   - Media hold: moderation queue **Hold** (or API), requires `moments.media.moderate` + reason.
   - Clearing hold makes eligible media purge on next authorised retention run. Holds do not change visibility/downloads.
3. Authorised retention worker deletes private originals, thumbnails, expired/failed temporary upload objects, related derivative/session/media rows and old credentials; audit records purge actions. Do not manually delete objects without using the worker/process.

## 2. Platform engineer / technical runbook

### 2.1 Migrations and deployment order
Use `BOMI-APP-HUB-PRODUCTION-RELEASE-PLAN-001.md`. Summary:
- `0099` → functions `010` → policy `040`
- `0100` → `011` → `041`
- `0101` → `012` → `042`
- `0102` → `013`
- `0103` → `014` → `043`
- Prisma models are metadata/type sync only; SQL migrations are authoritative.
- Never run hosted migrations outside separately authorised release change.

### 2.2 R2/private storage configuration
Server-only environment:
- Existing private bucket: `R2_BUCKET` (must not be `public` or `COMMERCE_PUBLIC_MEDIA_BUCKET`), or dedicated `MOMENTS_R2_BUCKET`. Precedence: dedicated then `R2_BUCKET`.
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`.
- `MOMENTS_PUBLIC_BASE_URL` (or `BOMI_WEB_PUBLIC_URL`) for QR/share URLs.
- `BOMI_MOMENTS_LOCAL_OBJECT_DIR` only for local disposable tests; ignored when `NODE_ENV=production`.
- R2 CORS: allow approved BOMI web origin `PUT` to bucket with `content-type` header (and any required `HEAD`), no wildcard origins/credentials. Media reads/deletes are server-side; browser never reaches R2 directly.
- Worker process requires `DATABASE_URL_MAINTENANCE` login granted `bomi_media_maintenance` (NOLOGIN group, NOINHERIT; login must `SET LOCAL ROLE` via worker) and same R2 env or local disposable dir in tests.
- Do not rely on bucket lifecycle for legal holds; worker enforces holds in DB.

### 2.3 Retention worker operation
- Command: `pnpm --filter @bomi/server moments:retention -- --once` (or built `node dist/cli/moments-retention-cli.js --once`); continuous mode: `pnpm --filter @bomi/server moments:retention` (interval `MOMENTS_RETENTION_INTERVAL_SECONDS`, default 900, min 30).
- Env defaults: `MOMENTS_RETENTION_PURGE_BATCH_SIZE=50` (1–500), `MOMENTS_REMOVED_MEDIA_GRACE_HOURS=24` (0–720), `MOMENTS_SESSION_PURGE_GRACE_HOURS=24` (1–720), `MOMENTS_EXPIRED_CREDENTIAL_RETENTION_DAYS=30` (1–3650).
- Missing `DATABASE_URL_MAINTENANCE`: skips with safe log; missing/unsafe storage configuration: run fails safely without DB deletion. Hosted scheduler is **not assumed**; configure and verify it before production.
- Logs: `moments.retention_run_complete` summary and `moments.retention_purge_failed` (scope/reason only; no paths/tokens). Retry failed candidates on next run; inspect summary/ops endpoint.
- Concurrency: row locks (`FOR UPDATE SKIP LOCKED`) prevent double processing; each candidate transaction deletes storage objects then finalises DB; rollback preserves row on storage error.

### 2.4 Monitoring and operational diagnostics
- Structured JSON logs are emitted through existing logger; do not log tokens, sessions, share URLs, object keys, secrets or requester contact. HTTP path redaction handles upload/share/session tokens.
- `GET /api/v1/moments/operations/summary?businessId=` (authorised Moments operator) returns aggregate moderation/credential/session/share/removal/retention/download counts, storage config status and OTEL exporter flag.
- Monitor: `moments.upload_failed` reasons, `moments.download_denied`, `moments.share_access_denied`, `moments.retention_purge_failed`, `moments.retention_run_complete`, HTTP 429/5xx rates, moderation backlog, open removal requests, failed sessions, expired shares/grants.
- Existing OTEL hook requires `OTEL_EXPORTER_OTLP_ENDPOINT` and hosted collector configuration; it is not configured by this programme. Local monitoring is structured logs + DB summary only.

### 2.5 Incident / failure response
| Symptom | Likely cause | Action |
|---|---|---|
| Guest upload link 404 | expired/revoked link, uploads closed, event suspended/archived/not active | Check event/upload grant status; issue new link after review |
| `upload_not_received` | browser PUT did not reach private bucket (R2/CORS/network) | Check R2 CORS/credentials and browser network; retry upload; session expires and is purged |
| `upload_verification_failed` / checksum/invalid image | corrupt/wrong bytes or mismatched declared type | Ask guest to retake/select photo; inspect safe logs; failed session cleaned after grace |
| `upload_storage_not_configured` 503 | missing/unsafe R2 config or local-disposable env mis-set | Fix server env/bucket privacy; never point to public bucket |
| Share link 404 | revoked/expired, gallery not restricted/published, event inactive, installation inactive | Check grant/event/gallery/installation state; create new restricted grant if intended |
| Download 403/409 | view-only share, missing `moments.media.download`, media not approved/ready, bulk limits | Adjust link purpose/permission/moderation; split bulk over 100 items/100 MB |
| Retention worker failure | missing maintenance DB/storage, R2 permissions, DB error | Check worker log reason; fix config/permissions; rerun `--once`; held rows skipped |
| D Sams Moments unavailable | signed deployment not published/no placement, BOMI auth/timeout, malformed contract | Check channel/placement publication, BOMI health/storefront credential, D Sams logs; BFF fails closed |

### 2.6 Backup, recovery and limitations
- Back up PostgreSQL metadata/audit/consent/removal/retention-hold rows with normal BOMI backups/PITR. **Private R2 objects are not captured by PostgreSQL backups**; R2 bucket versioning/lifecycle/backup policy is separate hosted configuration and has not been verified.
- Restoring DB without matching R2 objects can leave metadata pointing to missing bytes (content endpoints 404; purge treats missing delete as idempotent). Coordinate DB dump/PITR and R2 backup policy; test restore in staging before production.
- Legal/operational holds protect metadata/media from purge only while present in DB; document hold register/export before disaster recovery.
- Local disposable verification does not prove hosted backup/PITR or R2 restore.

### 2.7 D Sams integration/troubleshooting
- D Sams BFF uses existing signed storefront credentials server-side (`BOMI_API_URL`, key prefix/signing secret); never expose to browser.
- Publisher/deployment: D Sams renders Moments only when signed deployment contains published `bomi.moments` placement of approved type/contract v1. Re-publish/suspend placement without uninstalling to hide pages.
- D Sams BFF routes: `/api/apps/moments/events`, `/events/:slug`, `/events/:slug/media/:reference`, `/events/:slug/upload-link`; all no-store, fail-closed, strict contract validation. Guest QR opens BOMI `/moments/upload/<token>`; D Sams does not upload.
- Restricted shares/downloads are BOMI-hosted (`/moments/share/<token>`) and are not exposed through D Sams public storefront contract; only public visibility goes to D Sams.
- Run `node scripts/verify-moments-bff-integration.mjs` in D Sams for local mock BOMI regression; `node scripts/verify-moments-web-governance.mjs` in BOMI for local share/consent/removal page checks.
- Combined hosted/live BOMI↔D Sams smoke test remains mandatory before production release.

### 2.8 Permissions summary
- App Hub: `apps.catalogue.read`, `apps.install`, `apps.manage`, `apps.configure`, `apps.placements.manage`, `apps.publish`, `apps.uninstall`.
- Moments: `moments.events.manage` (events/categories/upload links/event holds), `moments.media.moderate` (moderation, removal resolution, media holds), `moments.gallery.manage` (gallery publication/visibility, share links), `moments.media.download` (operator downloads).
- Role template `business_moments_admin` grants the four Moments permissions at one business. Exact-node grants only; sharing/downloads never grant event admin or upload access.

---

## Hosted deployment operational addendum (2 January 2027)

- Hosted public web origin: `https://bomi-murex.vercel.app` (`MOMENTS_PUBLIC_BASE_URL` and `BOMI_WEB_PUBLIC_URL` configured on Render BOMI service). Guest QR/upload/share links are generated with this origin.
- Private storage: existing private `R2_BUCKET` used for Moments (`MOMENTS_R2_BUCKET` unset); existing R2 CORS allows the BOMI web upload origin. D Sams does not direct-upload; its upload QR entry redirects to BOMI `/moments/upload/<token>`.
- Scheduled retention: `.github/workflows/moments-retention.yml` runs `node apps/server/dist/cli/moments-retention-cli.js --once` every 15 minutes (and manual dispatch) using GitHub Actions secrets for the dedicated least-privilege `bomi_moments_maint_login` connection and private R2 bucket. Defaults remain 24h removed/session grace, 30-day credential retention, batch 50. Dispatched run `53284966000` succeeded.
- Health monitoring: `.github/workflows/hosted-health-monitor.yml` runs every 10 minutes; dependency probes are enabled on BOMI API. Failure alerts create/update a GitHub issue (verified issue #14 closed). OTEL/APM vendor export and dashboards remain pending owner selection/credentials; `otel_exporter` stays `not_configured` until a real destination is wired.
- Migration `0104_moments_consent_session_fk_fix.sql` corrects the consent/session foreign key so session purge clears only `upload_session_id` and retains the append-only consent row; hosted verify/retry succeeded. Do not reapply migrations `0099`–`0104`.
- Hosted acceptance used controlled test records only and cleaned them back to baseline; real customer uploads/events still require launch approval and owner/legal privacy sign-off (`BOMI-APP-HUB-PRIVACY-CONSENT-REMOVAL-RETENTION-REVIEW-001.md`).
