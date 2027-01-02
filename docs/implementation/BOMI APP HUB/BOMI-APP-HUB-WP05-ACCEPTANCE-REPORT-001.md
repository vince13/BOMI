# BOMI App Hub — WP05 Sharing, Governance and Operational Readiness — Final Acceptance Report 001

**Date:** 2 January 2027
**Work package:** WP05 — Sharing, governance and operational readiness (final implementation work package)
**Local status:** ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED (owner decision, 2 January 2027)
**Final production classification:** **NOT PRODUCTION READY — NO-GO for a production release at this time**, pending the mandatory hosted verification gates listed in §12. The local App Hub/Moments programme WP01–WP05 is **COMPLETE — LOCAL IMPLEMENTATION AND VERIFICATION PASSED**; hosted verification remains a distinct, separately authorised release exercise.
**Authorization:** Owner WP05 GO, 2 January 2027, with protected-operation boundaries unchanged.

---

## 1. Exact local commits

### BOMI repository

- `14b9071` — `feat(moments): WP05 governance schema, sharing, consent, downloads and retention functions`
- `c0a484b` — `feat(moments): WP05 sharing, downloads, consent/removal, retention worker and operations APIs`
- `5e72496` — `feat(moments): WP05 operator sharing/removal/retention UI and public share/privacy pages`
- WP05 documentation closure commit follows this code commit (reported at handover).

### D Sams repository (`DSams Oven & Table`)

- No D Sams code change was required for WP05. Accepted commit `a39b048` remains HEAD locally and unpushed. WP04 integration regression was rerun and passed.

### Preserved accepted commits

- WP01 `e861754`, `7132fed`, `9cdc6f4`
- WP02 `49cb438`, `5f0106b`, `5a18dfc`; D Sams adapter `2c59397`
- WP03 `c4fa503`, `7a983a7`, `d621cbb`, `b154c2d`; closure `51abf8f`
- WP04 `4267a91`, `08c3f01`, `c726521`; D Sams `a39b048`; closure `4f2d873`
- No accepted commit was rewritten, squashed or discarded. No repository was pushed, merged, deployed or publicly published.

## 2. Implementation summary

### A. Restricted gallery sharing
- Additive `moments_share_grants` table with random 32-byte base64url credentials, SHA-256 hash-only storage, purpose (`gallery_view` or `gallery_download`), expiry (1–720 hours), revocation, business/event/installation scope and immutable identity rules.
- Creating a share link requires `moments.gallery.manage`, an active event, and a **published restricted** gallery. Public and private visibility remain distinct and server-enforced:
  - `public` → public gallery/storefront routes only; share-token routes fail.
  - `restricted` → public/storefront routes fail; share-token routes require an active, unexpired grant.
  - `private` → neither public nor share-token routes expose the gallery.
- Share metadata, thumbnails, originals, individual downloads and bulk ZIP downloads all require the active token wrapping and event/gallery/installation/moderation checks. Suspended, archived, unpublished or out-of-window events fail closed. Revoking a share link stops access immediately without deleting the event or media.
- Share links cannot administer events or upload photos. Public share URLs are token-addressed `/moments/share/<token>`, not slug-addressed.
- Operator and public share UI/API added: list/create/revoke; QR and share URL returned once; public share page renders approved media only with purpose-aware download controls.

### B. Authorised downloads
- `moments_download_events` append-only activity table records context (`operator`, `public_gallery`, `share`), kind (`individual`, `bulk`), outcome (`allowed`, `denied`), share grant, actor (operator only; null for guest/share), event, media reference/count and byte size.
- Operator individual media download (`GET /api/v1/moments/media/:id/download`) and event approved-gallery ZIP (`GET /api/v1/moments/events/:id/download`) require `moments.media.download` at the business. Only approved, processing-ready media are downloadable; pending/rejected/hidden/removed media return `409 media_not_downloadable` and are audited as denied.
- Public gallery individual/bulk downloads require active public visibility, active event and approved/ready media. Restricted share downloads require an active `gallery_download` purpose grant; view-only links receive `403 download_not_allowed`.
- Controlled server delivery only; no permanent public object URL. Responses are `private, no-store`, `nosniff`, attachment disposition. Bulk ZIP is generated server-side in stored ZIP format with first-release limits of **100 photos / 100 MB**; over-limit requests fail closed and are audited. No background bulk job is required for these limits.
- Browser proxies added for operator and public/share/gallery downloads with allowlisted content types and no-store headers.

### C. Consent, privacy and removal requests
- Versioned guest consent notice `2027-01-02.v1` returned with the public upload context (title, text, retention days, removal link, event slug). Guest upload intent now requires `consentAccepted: true` and the current `consentNoticeVersion`; missing/false consent is rejected by validation and stale versions return `400 consent_version_mismatch`.
- Append-only `moments_consent_records` table stores tenant/business/installation/event/grant/session, notice version, consent state, timestamp and later media link (linked by a definer trigger on media finalisation). `moments.consent_recorded` audit event is written once per session; retries are idempotent and do not duplicate consent. Consent records are readable to authorised moments operators and blocked from application UPDATE/DELETE.
- Public privacy/removal page `/moments/remove` explains upload purpose, organiser control, public/restricted/private sharing, downloads, retention, and that submitting a request does not automatically delete media; it includes the explicit note that the notice is not a substitute for legal advice or jurisdiction-specific compliance review.
- `moments_removal_requests` table with public `REM-XXXXXXXXXX` reference, event/media reference, reason, details, optional requester name/contact, status and auditable resolution. Public submission is rate-limited and audited without storing contact details in the audit payload.
- Operator resolution (`moments.media.moderate`) supports remove/hide/reject photo, resolve without photo action, or decline. Removal/hide/reject changes media moderation immediately so media disappears from public gallery, restricted share, and download routes. Removed media is terminal; requests are terminal once resolved/declined. Audit records `moments.removal_requested`, `moments.removal_request_resolved` and media moderation action with request reference.
- Operator event page adds share links, retention holds, removal requests and consent visibility; guests see the consent notice before confirming upload.

### D. Retention and deletion
- Additive retention hold fields on `moments_events` and `moments_media`; API/UI endpoints to set/clear holds with required reason, permission separation (`moments.events.manage` for event holds, `moments.media.moderate` for media holds), and audit events.
- Dedicated maintenance worker (`apps/server/src/cli/moments-retention-cli.ts`, `pnpm moments:retention`, source `moments-retention.ts`) using `DATABASE_URL_MAINTENANCE` and `SET LOCAL ROLE bomi_media_maintenance` (NOINHERIT group role with execute-only access; no direct table privileges). Purge functions are owned by `bomi_media_maintenance_owner` (BYPASSRLS, NOLOGIN), PUBLIC/app execute revoked.
- Actual deletion flow:
  1. Expired media (`retention_until <= now()`) and removed media past the removed grace window: locks row, rechecks event/media holds, deletes original + thumbnail/derivatives from private storage (local disposable object dir or R2), then deletes derivative rows, media row and completed upload session, and writes `moments.media_purged` audit.
  2. Expired/failed upload sessions past grace: locks row, deletes temporary private object, deletes session row and writes `moments.upload_session_purged` audit.
  3. Expired/revoked upload and share credentials past retention and without dependent records, plus old rate-limit counters: deletes and audits `moments.upload_grant_purged` / `moments.share_grant_purged`.
- Partial failure safety: each candidate operates in its own transaction with row lock; storage deletion failure rolls back DB changes, leaves the record eligible for retry and logs safe failure metrics. Deleted media/derivatives cannot be retrieved through public/share/operator content or download endpoints.
- Verification actual deletion: disposable HTTP/DB test confirms original and thumbnail files are physically absent (`existsSync = false`), rows/derivatives/sessions removed, held and active media files retained, partial failure retains row/file and retry succeeds, and audit rows exist for purge actions.
- Configurable worker defaults (documented, env-overridable with bounded validation): batch 50, removed-media grace 24 h, session purge grace 24 h, expired credential retention 30 days, worker interval 900 s. Per-installation upload retention `retentionDays` default 90 days, configurable 1–3650 via validated installation config.

### E. Monitoring, audit and operational controls
- `moments-observability.ts` writes safe structured JSON events through existing `structuredLog`; sanitizer drops keys matching token/session id/object/bucket/secret/authorization/password/url/path/email/contact/credential and bounds values.
- Safe events cover upload validation/verification failures, upload completion, moderation decisions, gallery changes, upload/share grant issue/revoke, share creation/access denials, download denials, removal request lifecycle, consent version failures, retention hold changes, purge failures and purge run summaries.
- `GET /api/v1/moments/operations/summary?businessId=...` returns aggregate moderation backlog, active/expired credentials, pending/failed sessions, active/expired shares, open removal requests, retention due/held counts, 24 h download outcomes, storage configuration flags and monitoring exporter configuration flag. No tokens, paths or contact data are returned.
- HTTP access logging now redacts guest upload tokens, upload session IDs and share tokens (`/api/v1/moments/public/shares/:token`). Existing append-only `audit_events` plus `moments_download_events` preserve sensitive action history.
- Existing OTEL exporter hook is reported as unconfigured when `OTEL_EXPORTER_OTLP_ENDPOINT` is absent; hosted collector/alerting configuration is a separate infrastructure dependency.

## 3. Database changes, permissions and RLS

- `database/migrations/0103_moments_governance.sql` (additive; local only):
  - Retention hold columns on `moments_events` and `moments_media`.
  - New tables `moments_share_grants`, `moments_consent_records`, `moments_removal_requests`, `moments_download_events`.
  - Share/removal integrity triggers and consent-to-media definer linking trigger.
  - Reuses/creates `bomi_media_maintenance_owner` and `bomi_media_maintenance` roles with attribute validation and membership revocation for application roles.
- `database/functions/014_moments_governance.sql`:
  - Consent recording, share denial reason/share gallery/media/object functions, public removal request creation, share/public/operator download recording functions.
  - Maintenance functions for media/session candidate IDs, row locking, finalisation, expired credential/counter purge; owned by `bomi_media_maintenance_owner`, execute only to `bomi_media_maintenance`.
- `database/policies/043_moments_governance_rls.sql`:
  - FORCE RLS and tenant/permission policies for 4 new tables. No DELETE grants. `moments_consent_records` and `moments_download_events` are append-only to the application; removal requests have no INSERT grant (definer-only public creation) and UPDATE only for `moments.media.moderate`.
- `database/prisma/schema.prisma` updated with retention fields and 4 matching models; Prisma validate passes.
- No new Moments permission codes were introduced: sharing uses `moments.gallery.manage`, moderation/removal resolution and media holds use `moments.media.moderate`, event holds and event administration use `moments.events.manage`, downloads use `moments.media.download`.

## 4. Restricted-sharing and download verification (WP05 disposable suite)

1. **Share lifecycle:** permission denial for events-only user; public/private visibility create denial (`409 gallery_not_restricted`); restricted create/list/revoke for view-only and download purposes; token hash-only storage and plaintext absence from DB/audit; QR/share URL correct; expired share fails; revoked share fails while event/media remain; public gallery route hidden while restricted; visibility public/private/suspended transitions fail closed.
2. **Share access control:** share gallery contains approved media only; pending/hidden/removed/cross-event media excluded; no tenant/business/event UUIDs, bucket/object keys or filenames leaked; media content token-scoped; view-only share cannot download individual or bulk; download share returns original bytes and valid ZIP containing approved media only; denied and allowed download events persisted with share grant/context/media reference/count/bytes.
3. **Downloads:** public individual and bulk ZIP with pending media denied; operator individual/bulk require `moments.media.download`; pending media returns 409 and audited denial; cross-business media download returns 404; operator download audit and download events include actor/context/scope/outcome.
4. **Direct privileges/RLS:** all 4 new tables have FORCE RLS; application role has no DELETE on share grants/removal requests/download events/consent; no UPDATE on consent/download events; no INSERT on removal requests; application and login cannot execute purge functions; maintenance group has execute only and no table privileges; all 7 maintenance functions owned by `bomi_media_maintenance_owner`; direct `bomi_app` DELETE/UPDATE attempts denied; tenant-scoped share visibility verified.
5. **Download audit transaction fix:** during verification, denied download audit rows were found to be rolled back when the public/authenticated request runner rolled back on thrown exceptions. Fixed by returning explicit download outcome unions and throwing only after the runner commits, so denied activity is preserved without changing HTTP status semantics.

## 5. Consent and removal verification

- Public upload context returns notice version/title/text/retention/removal link/event slug.
- Upload intent without consent returns 400; stale version returns `400 consent_version_mismatch`; valid consent creates one append-only record with event/grant/session, notice version, granted state and timestamp; replay remains idempotent; audit written once; finalisation links media via trigger; operator consent list returns version/state/date/media reference.
- Public removal request returns `REM-...`; invalid event 404; invalid details 400; contact/name stored on request but not in audit payload; operator list shows request; events-only user cannot resolve (403); moderator resolves remove -> media `removed` immediately, public gallery list/content and share content/download stop exposing it, audit records media removal and request resolution; second resolution 409; hide decision immediately hides another approved photo from share; event-level request cannot use photo decision without a media link (400) and resolves without action; request is closed terminally.

## 6. Retention/deletion verification (including actual private-object deletion)

- Event/media retention hold API authentication, reason requirement, set/clear and audit verified; media hold permission separation verified.
- Disposable worker run over real disposable PostgreSQL + local private object directory with maintenance login verified:
  - Purged 2 eligible media rows (removed older than grace and retention-expired): originals and `.thumb.jpg` files physically deleted, derivative rows and media rows removed, completed sessions removed.
  - Purged 2 expired/failed sessions: temporary object files deleted, rows removed.
  - Deleted expired upload grant, expired share grant and old rate-limit counter; audit rows `moments.media_purged`, `moments.upload_session_purged`, `moments.upload_grant_purged`, `moments.share_grant_purged` created.
  - Retained held event media, media-level held media, active non-expired media, recent removed media (within grace), active session and recent rate-limit counter; files still present.
  - Deleted/expired media inaccessible through public gallery/share/operator content; metadata absent from public gallery.
  - Partial storage failure: injected failure for one candidate resulted in `failedMedia=1`, row/file intact and no premature deletion; subsequent retry purged it and removed file.
  - Operations summary reflects held counts, download counts, storage flags and monitoring flag without leaking tokens/object keys/contact data.

## 7. Monitoring and audit evidence

- Structured Log sanitizer tests verify tokens, session IDs, object paths, secrets, URLs and contact fields are removed; safe result/reason/count/boolean fields remain.
- HTTP log redaction test covers share token path; existing upload token/session redaction remains.
- Audit actions verified in disposable tests include `moments.share_grant_issued`, `moments.share_grant_revoked`, `moments.consent_recorded`, `moments.removal_requested`, `moments.removal_request_resolved`, `moments.media_removed`, `moments.media_downloaded`, `moments.media_purged`, `moments.upload_session_purged`, `moments.upload_grant_purged`, `moments.share_grant_purged`, `moments.event_retention_hold_set/cleared`, `moments.media_retention_hold_set/cleared`.
- `moments_download_events` records allowed/denied download activity for share/public/operator contexts; tests confirm rows persist on denied requests.
- Operational summary endpoint verified permission-scoped and aggregate-only; `monitoringExporterConfigured=false` locally because no `OTEL_EXPORTER_OTLP_ENDPOINT` is configured. Hosted exporter/alerting configuration remains infrastructure work.

## 8. Security and privacy review findings and defect disposition

Full review record: `BOMI-APP-HUB-SECURITY-PRIVACY-REVIEW-001.md`.
- Found and fixed: denied download audit rows rolled back on failure (outcome-union fix); share token exposure in HTTP logs (redaction added); initial log sanitizer over-broadly would have dropped aggregate session counts (narrowed to ID/token patterns while retaining safe counts); consent/removal public proxy CSRF/same-origin markers implemented; public removal submission cannot update media directly; operator download tightened to approved/ready + explicit download permission; app role cannot modify/download audit tables; maintenance role is execute-only definer pattern.
- No critical or high-severity defects introduced by the programme remain open in local implementation.
- Residual risks/owner decisions: privacy/consent/removal copy requires owner/legal review for jurisdictions and retention terms; no paid content-safety provider; share tokens in browser history/referrer are inherent to URL-based sharing (noindex, private notice, revocation, no-store APIs mitigate); hosted R2/CORS and combined live integration verification remain outstanding.

## 9. Regression and verification results

| Check | Command | Result |
|---|---|---|
| WP05 disposable PostgreSQL 16 + NestJS HTTP + local private storage + RLS | `node scripts/database/run-app-hub-wp05-http.mjs` / `pnpm test:app-hub-wp05` | **PASS — 5/5 tests** |
| WP03 regression (current schema incl. WP05 additive migrations) | `node scripts/database/run-app-hub-wp03-http.mjs` | PASS — 5/5 |
| WP04 regression (current schema) | `node scripts/database/run-app-hub-wp04-http.mjs` | PASS — 5/5 |
| WP02 regression | `node scripts/database/run-app-hub-wp02-http.mjs` | PASS — 6/6 on rerun; one pre-existing nondeterministic audit-ordering assertion failed once (documented separately, not introduced by WP05) |
| WP01 regression | `node scripts/database/run-app-hub-wp01-http.mjs` | PASS — 5/5 |
| Storefront commerce regression | `node scripts/database/storefront-commerce-disposable-test.mjs` | PASS — 149/149 |
| Full BOMI Jest | `npx jest --runInBand` | PASS — 153 suites passed (39 DB-gated skipped), 696 tests passed (247 skipped) |
| BOMI workspace typecheck + Prisma validate | `pnpm typecheck` | PASS — all 9 workspace projects |
| BOMI server build / CLI compile | `pnpm --filter @bomi/server build` | PASS |
| BOMI web production build | `pnpm --filter @bomi/web build` | PASS |
| BOMI lint | `pnpm lint` | PASS — 0 errors; 1 pre-existing warning (`StorefrontImage.tsx`) |
| BOMI web governance browser verification (Chrome/Playwright; mobile 390px + desktop 1440px; upload 390px; removal 820px) | `node scripts/verify-moments-web-governance.mjs` | **PASS — 3/3 checks** (share page/media/download actions, consent notice + checkbox gating, removal notice/form submit) |
| D Sams unit/integration tests | `npm test` in `DSams Oven & Table` | PASS — 94/94 |
| D Sams checkout regression | `npm run test:checkout` | PASS — 7/7 |
| D Sams typecheck | `npm run typecheck` | PASS |
| D Sams production integration script | `node scripts/verify-moments-bff-integration.mjs` | PASS — 11/11 incl. mobile/tablet/desktop |
| D Sams lint | `npm run lint` | WP04/WP05 unchanged files; existing whole-repo 5 errors / 2 warnings in unrelated files remain; WP04 files were clean and no D Sams files changed in WP05 |

### Integrated programme scenarios
1. Independent business installation/configuration/lifecycle: WP01 5/5 + WP03/WP05 isolation tests.
2. Independent website placement/publication/unpublication: WP02 6/6 + WP04 5/5 + WP05 placement/visibility checks.
3. Guest QR and upload: WP03 5/5 + WP04 upload-link/QR + WP05 consent-gated upload context/session/finalisation.
4. Moderation/public gallery: WP03/WP04/WP05 approved-only and removal/hidden enforcement.
5. Celebrant sharing/downloads/revocation: WP05 share suite individual/bulk/download-purpose/revocation/expiry.
6. Cross-business/cross-tenant security: WP01/02/03/04/05 RLS, HTTP and direct privilege tests.
7. Independent frontend reuse: signed storefront contract and D Sams BFF/model integration verified; another frontend would reuse `/api/v1/storefront/moments/*` contract and placement registry.

## 10. Migration and release preparation

See `BOMI-APP-HUB-PRODUCTION-RELEASE-PLAN-001.md` for: verified migration order (actual head `0103`), dependency/compatibility checks, pre/post migration verification, rollback/forward-recovery, hosted R2/CORS checklist, environment/secret checklist, BOMI→D Sams deployment order, combined smoke test, and backup/recovery assumptions. All migrations/functions/policies from WP01–WP05 are **prepared local only; not hosted applied**.

## 11. Existing platform residuals assessment

| Residual | Status | Assessment |
|---|---|---|
| R9 (temporary-trigger / inherited trigger-depth helper exposure) | Bounded open platform residual; not resolved by WP05 | **Broader platform dependency.** Moments functions pin `search_path=pg_catalog`, revoke PUBLIC, and use exact owner/execute boundaries; `0103` does not weaken R9 controls. Hosted Supabase/`TEMP`/effective-privilege verification remains required before claiming full platform closure; not a Moments-specific functional blocker but a platform cloud-security gate. |
| `authority_limits` enforcement | `not_enforced`; unchanged | **Can be deferred without compromising Moments intended operation.** Moments uses exact-node permission grants (`moments_permission_grants`) and explicit server/RLS checks; no monetary/approval authority limit applies to sharing/downloads. Existing platform decision remains; do not describe limits as enforced. |
| Hosted worker/queue verification | Local retention service/CLI tested; hosted scheduler/worker not configured or verified | **Blocks production release verification** for automatic retention/deletion. Code is testable and consistent with maintenance-role/CLI patterns; production release must schedule `moments:retention --once` (or daemon) and verify against hosted DB/storage. |
| Monitoring exporter | Structured logs and operational summary implemented; `OTEL_EXPORTER_OTLP_ENDPOINT` not configured | **Broader platform dependency / release operational gate.** Safe logs/metrics are emitted; hosted collector/alerting and dashboard verification are required before live operation; not a local code blocker. |
| R2 retention/deletion evidence | Local disposable object deletion + partial-failure retry verified; hosted R2 delete/upload/CORS round-trip not verified | **Blocks production release verification.** Must verify hosted private R2 presigned PUT, CORS, server-side verification, thumbnail write/delete, and purge deletion; bucket lifecycle alone is not relied on. |

## 12. Explicit hosted infrastructure dependencies and blockers (NO-GO basis)

1. Hosted migrations `0099`–`0103`, functions `010`–`014`, policies `040`–`043` not applied; hosted migration/RLS/post-migration verification must run under separate authorisation.
2. Hosted private R2 bucket/CORS/presigned PUT verification, object read/write/delete round-trip, and retention purge evidence on R2 not run; local disposable storage simulation is not proof of hosted R2 behaviour.
3. Required combined hosted/live BOMI ↔ D Sams integration smoke test (deployment, signed storefront, event discovery/detail/gallery, guest upload route/QR, moderation→gallery) not run; explicitly recorded as a production release-verification requirement on WP04 closure.
4. Hosted retention scheduler/worker provisioning and verification not run.
5. Hosted monitoring exporter/alerting configuration and verification not run.
6. Owner/legal review of privacy notice version `2027-01-02.v1`, consent wording, retention defaults and removal-request handling for target jurisdictions not completed; no legal compliance is claimed.
7. Hosted production credentials, channels, backup/PITR restoration rehearsal and production configuration checklist sign-off remain separate owner-authorised work.

**Final classification:** For the local programme, all WP05 scope is implemented and locally verified with no known critical/high code defects. For a production release, the classification is **NOT PRODUCTION READY — NO-GO** until the hosted verification gates above are executed and pass under separate owner authorisation. This classification does not authorise or deny local WP05 acceptance; acceptance of the local implementation is the owner's decision.

## 13. Remaining risks, limitations and owner decisions required

- Local WP05 acceptance decision has been recorded (2 January 2027); next owner decision is separate authorisation for controlled hosted verification and the production release gate sequence (not performed here).
- Decide whether first-release bulk download limit (100 photos/100 MB, synchronous ZIP) is acceptable.
- Approve legal/privacy wording and retention defaults per jurisdiction; decide if external content-safety provider is wanted later (not approved).
- Confirm production R2 bucket/CORS/lifecycle and monitoring/alerting ownership.
- Confirm whether manual retention purge operation is acceptable as temporary fallback if scheduled worker is not yet provisioned (not recommended for production).
- Keep D Sams commit `a39b048` local until separately authorised release; rerun combined hosted/live smoke test then.
- Recorded pre-existing D Sams unrelated lint defects and the single nondeterministic WP02 audit-ordering test observation remain unrelated to WP05 implementation.

## 14. Documentation updated

- `BOMI-APP-HUB-SECURITY-PRIVACY-REVIEW-001.md`
- `BOMI-APP-HUB-OPERATIONAL-RUNBOOK-001.md`
- `BOMI-APP-HUB-PRODUCTION-RELEASE-PLAN-001.md`
- `BOMI-APP-HUB-MOMENTS-OPERATIONAL-NOTES-001.md`
- `BOMI-APP-HUB-PROGRAMME-IMPLEMENTATION-REPORT-001.md`
- `BOMI-APP-HUB-ACCEPTANCE-MATRIX-001.md`
- `docs/implementation/BOMI-MIGRATION-REGISTER-001.md`
- `docs/implementation/implementation-register.md`
- `docs/implementation/approval-register.md`

## 15. Owner acceptance and local programme closure

**Owner decision (2 January 2027): WP05 ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED.** The BOMI App Hub and BOMI Moments local implementation programme WP01–WP05 is **COMPLETE — LOCAL IMPLEMENTATION AND VERIFICATION PASSED**. Accepted commits are preserved: BOMI `14b9071`, `c0a484b`, `5e72496`, `4fd38b0` (plus final documentary closure commit); D Sams `a39b048` unchanged and preserved; all prior accepted commits preserved. No accepted implementation history was rewritten, squashed or discarded.

The final production classification remains **NOT PRODUCTION READY — NO-GO**. No production release, hosted verification execution, migration application, deployment, publication or live upload is authorised by this acceptance. The next phase is controlled hosted verification under separate explicit owner authorisation per `BOMI-APP-HUB-PRODUCTION-RELEASE-PLAN-001.md`.

**Test-stability observation (recorded without reopening WP02):** during WP05 integrated regression, the WP02 disposable suite produced one single nondeterministic failure in the audit-ordering assertion (multiple same-timestamp placement published audit rows; `.find` selected the navigation-item row instead of the dedicated-page row). Immediate rerun passed 6/6. No WP02 implementation or accepted commit was reopened or modified; this is recorded as a test-stability observation only.


## 16. Hosted verification addendum — migrations 0099–0103 applied and verified (2 January 2027)

Following the owner's explicit authorisation ("I authorise hosted verification including application of migrations 0099–0103 and their associated functions and policies"), the App Hub/Moments database migration sequence was applied and verified on hosted Supabase `wadhuazwjgyvdcfceunu` (PostgreSQL 17.12):

- Backup before apply: `/Users/newgen/.bomi-backups/bomi-staging-app-hub-wp01-wp05-pre-0099-20270102T083612Z.dump` (5,737,843 bytes, SHA-256 `94250883cc589c53ae167bf547b36bc60a5ddc5652a17ba784a64c5a04b720df`, 4,074 TOC lines, 219 public tables).
- Two migration defects were identified during pre-apply/verification rehearsal and fixed before commit (`4666f24`): hosted non-superuser ownership transfer required temporary schema CREATE for `bomi_media_maintenance_owner` in `014`; `0100` now seeds all five placement types on the `bomi.moments` v1.0.0 app version so `page_section`/`embedded_component` are compatible.
- All 14 files applied in one committed transaction; 24/24 tables, 52 expected non-maintenance functions + 7 maintenance-owned purge functions, 11 permissions (total 107→118), `bomi.moments` published v1.0.0 with all five placement types and four Moments required permissions, FORCE RLS on 24 tables, 55 policies, no `bomi_app` DELETE grants, correct role memberships/ACL/ownership, and unchanged baseline business/user/storefront/audit counts (except expected permissions +11 and app seed rows) verified in-transaction and by independent read-only rerun.
- Evidence: `BOMI-APP-HUB-WP05-HOSTED-MIGRATION-APPLY-001.md`; `.local/app-hub-wp05-hosted-apply-2027-01-02T08-46-21-776Z.json`; `.local/app-hub-wp05-hosted-verify-2027-01-02.json`.
- Local regression after fixes: WP02 6/6, WP04 5/5, WP05 5/5 PASS.

**Hosted migration application / database verification gate is now PASSED.** Production classification remains **NOT PRODUCTION READY — NO-GO** because R2 upload/CORS/read/delete round-trip, retention scheduler provisioning, combined hosted/live BOMI↔D Sams smoke, hosted monitoring exporter/alerting, backup restore rehearsal and owner/legal review remain outstanding. No other protected operation (deployment, R2/CORS/secret change, scheduler activation, push/merge, public publication, live uploads) was performed.
