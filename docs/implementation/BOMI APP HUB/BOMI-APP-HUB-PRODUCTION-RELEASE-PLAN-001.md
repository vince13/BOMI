# BOMI App Hub & BOMI Moments — Production Release, Migration and Rollback Plan 001

**Date:** 2 January 2027
**Scope:** WP01–WP05, migrations `0099`–`0103`, functions `010`–`014`, policies `040`–`043`, BOMI web, BOMI server/worker and D Sams integration.
**Status (updated 2 January 2027):** Owner full production deployment mandate executed: BOMI API/web and D Sams deployed (`cee515d`/`88d1530`, D Sams `bbf8481`), hosted migrations `0099`–`0103` preserved and corrective `0104` applied/verified, R2 hosted app uploads/retention scheduler/holds/failure-retry, combined hosted acceptance, cleanup and restore rehearsal completed. **Production classification remains NOT PRODUCTION READY — NO-GO** pending owner/legal privacy review and owner-selected OTEL/APM monitoring destination/dashboards/R2 recovery decision and explicit production GO. See `BOMI-APP-HUB-HOSTED-DEPLOYMENT-AND-ACCEPTANCE-001.md`.

## 0. Hosted verification operation register (separate authorisation required)

Each hosted operation below is a distinct controlled release-verification activity. Exact target, prerequisites, expected change, verification evidence and recovery approach must be confirmed in the separate owner authorisation record before execution:

| Hosted operation | Exact target | Prerequisites | Expected change | Verification evidence | Recovery approach |
|---|---|---|---|---|---|
| Apply migrations `0099`–`0103`, functions `010`–`014`, policies `040`–`043` | **COMPLETED — hosted Supabase `wadhuazwjgyvdcfceunu` (2 Jan 2027)** | Verified backup/snapshot; staging DB role/catalog captured; migration credential with owner/role-transfer rights; no conflicting feature exposure | Additive schema/functions/policies/roles/grants only; applied in one committed transaction after fixing migration defects in `4666f24` | Successful apply log; catalog checks PASS: 24 tables, 24 FORCE RLS, 55 policies, 52 non-maintenance + 7 maintenance-owned functions, 11 permissions (107→118), role/ACL/ownership and baseline counts verified; see `BOMI-APP-HUB-WP05-HOSTED-MIGRATION-APPLY-001.md` | Stop on failure; forward-fix additive migration or coordinated backup restore; never drop accepted audit tables; preserve R9/TEMP boundaries |
| DB ownership, privileges, RLS and post-migration verification | Same authorised staging database with real `bomi_app`/`bomi_login`/maintenance login | Migrations applied; maintenance login provisioned by DB owner and granted `bomi_media_maintenance` (NOINHERIT, requires `SET LOCAL ROLE`) | No additional schema change expected beyond 0103 grants/owners | Effective privilege probes; FORCE RLS catalog assertions; direct DML denial; cross-tenant HTTP/RLS tests; function owner checks; R9/TEMP status record | Revoke unexpected grants/memberships; rerun ACL reconciliation migration; forward-fix ownership via owner role; rollback only via coordinated recovery |
| Hosted R2 upload, CORS, read, download and deletion verification | Named private staging bucket and approved BOMI web origin; dedicated/private bucket env | Private bucket (not public/commerce-public); scoped R2 credentials; approved BOMI web origin; CORS plan approved | Bucket CORS configuration and test objects under `tenant/moments/...`; no permanent public access | Presigned PUT succeeds from approved origin only; server HEAD/size/type/checksum/sharp verification; thumbnail write/private read; share/public download bytes match; delete removes original/thumbnail and endpoints 404; logs contain no tokens/paths | Remove test objects; restore prior CORS if change fails; rotate credential only through approved secret workflow; do not switch to public bucket |
| Retention worker provisioning and scheduler verification | Staging worker host/scheduler + `DATABASE_URL_MAINTENANCE` login | Migrations/roles applied; private storage configured; scheduler execution approved; test expired/removed/hold fixtures created | Provisioned scheduled `moments:retention --once` (or daemon) with documented env defaults | `moments.retention_run_complete` summary; purge audits; objects/rows deleted locally equivalent on staging; held rows retained; partial failure retry; operations summary counts | Disable scheduler; fix permissions/config; rerun `--once`; holds protect records; restore deleted staging objects from approved backup if needed |
| Production environment and secret checklist verification | Staging/production config inventory (values not exposed) | Owner-approved secret sources; server-only env documentation; credential key version confirmed | Configuration/secret placeholders verified present; no secret values logged or committed | Checklist sign-off: DB URLs, R2 private bucket/credentials, MOMENTS_PUBLIC_BASE_URL, auth keys, storefront encryption keys, D Sams storefront creds, worker env, OTEL endpoint; absence of local disposable var in production | Correct config via approved secret-management workflow; no secret in docs/git/logs; rollback config change if health/smoke fails |
| BOMI and D Sams deployment order | BOMI API/server → BOMI web → authorised channel/placement config → retention scheduler → D Sams build | Staging migrations/DB/R2 verified; signed storefront credential/channel ready; builds pass; deployment credentials authorised | Deploy accepted build artefacts; no D Sams code change required for WP05; channels/placements published only as approved | Health checks; signed deployment fetch; D Sams pages/BFF smoke; commerce regression; no-store/security headers; rollback to previous build if smoke fails | Roll back deployment to prior build; unpublish/suspend placements; keep additive DB intact; disable scheduler; do not publish public events/galleries during verification |
| Combined hosted integration and smoke-test plan | Staging BOMI API/web + staging D Sams + staging private bucket | All hosted verification prerequisites above pass | Execute §7 smoke journey end-to-end with test business/event; may create moderated test media/share/removal/purge fixtures | Recorded results: deployment gating, discovery/detail, QR/upload consent/camera-page route, private R2 upload, moderation visibility, share view/download/revoke, removal immediate exclusion, retention purge/holds, audit/logs, commerce | Remove/retain test fixtures per retention policy; revoke test links/credentials; unpublish test placement; restore config/previous deployment on failure |
| Rollback and forward-recovery rehearsal | Staging deployment/database/bucket | Verified backup/PITR; R2 object inventory/backup assumption documented; release checklist | Rehearse placement unpublish, scheduler stop, credential revoke and additive forward-fix/restore procedure | Documented rehearsal outcome and restoration time; evidence DB/R2 consistency after recovery | Use forward recovery first; coordinated DB+R2 restore only for disaster; preserve audit/consent/removal evidence |
| Monitoring and alerting dependency verification | Staging BOMI API/server log/metric pipeline and alert rules | `OTEL_EXPORTER_OTLP_ENDPOINT`/collector/datasource ownership; dashboards/alerts approved | Configure collector export/dashboard/alerts for Moments metrics/logs | Confirm safe events arrive, no token/session/object/contact leakage, alerts fire for upload/share/download/purge failures and backlog | Disable noisy/broken alerting; fix collector config; rely on structured logs + operations summary during outage; no production GO until verified |
| Owner/legal review of privacy/consent/retention/copy | Legal/owner review record separate from infrastructure | Published notice text/version `2027-01-02.v1`, removal workflow and retention defaults available | Owner/legal approval or required versioned wording changes via separately approved change | Signed review disposition; if wording changes, version bump + tests + documentation update before release | Do not launch public uploads/galleries without owner/legal approval; update notice version via approved change process |

## 1. Verified migration inventory and order

Migration register checked: current repository migration head is `0103_moments_governance.sql` (no later `01xx` migration present). Apply in this exact order per package, with each package's helper functions and RLS policy after its base migration:

| Sequence | File | Depends on | Purpose |
|---|---|---|---|
| 1 | `database/migrations/0099_app_hub_foundation.sql` | existing host DB through `0098` | App catalogue/version/install/config/lifecycle/permission tables and audit |
| 2 | `database/functions/010_app_hub.sql` | 0099 | App Hub helpers/audit |
| 3 | `database/policies/040_app_hub_rls.sql` | 0099/010 | App Hub FORCE RLS |
| 4 | `database/migrations/0100_app_placements.sql` | 0099 | Adapter seed, channels, capabilities, placements, placement versions/events/triggers |
| 5 | `database/functions/011_app_placements.sql` | 0100 | Placement compatibility/visibility/deployment helpers |
| 6 | `database/policies/041_app_placements_rls.sql` | 0100/011 | Placement FORCE RLS and additive storefront/read policies |
| 7 | `database/migrations/0101_moments.sql` | 0099/0100 | Moments permissions, categories/events/upload grants/sessions/media/derivatives/rate counters, triggers |
| 8 | `database/functions/012_moments.sql` | 0101 | Audit/rate limit/public guest upload/finalize/fail/public gallery/media/operating context |
| 9 | `database/policies/042_moments_rls.sql` | 0101/012 | Moments FORCE RLS and operator policies |
| 10 | `database/migrations/0102_moments_storefront_api.sql` | 0101 | Nullable website-entry `created_by` |
| 11 | `database/functions/013_moments_storefront.sql` | 0102 | Signed storefront public events/event/media/upload grant functions |
| 12 | `database/migrations/0103_moments_governance.sql` | 0101–0102 | Share/consent/removal/download tables, holds, maintenance roles, integrity triggers |
| 13 | `database/functions/014_moments_governance.sql` | 0103 | Consent/share/removal/download audit functions; maintenance-owned purge functions |
| 14 | `database/policies/043_moments_governance_rls.sql` | 0103/014 | New governance tables FORCE RLS and grants |

Notes:
- `0035_storefront_media_quarantine_cleanup.sql` introduced the maintenance roles; `0103` defensively creates/validates them if absent and never grants application roles membership.
- No hosted migration `0099`–`0103` or function/policy `010`–`014`/`040`–`043` has been applied by this programme. Existing hosted production records through `0098` remain untouched.
- Prisma schema (`database/prisma/schema.prisma`) is updated for WP01–WP05 models; Prisma is type/metadata only, SQL migrations are authoritative.

## 2. Pre-migration verification checklist (authorised staging first)

1. Take and record a verified backup/snapshot; record database version, role catalog, `bomi_media_maintenance*` roles, existing permissions/app catalogue/placements/Moments tables state.
2. Confirm migration head: `ls database/migrations | tail` shows `0103`; check no local untracked migrations; review `BOMI-MIGRATION-REGISTER-001.md`.
3. Confirm expected role properties:
   - `bomi_media_maintenance_owner`: NOLOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOINHERIT, BYPASSRLS.
   - `bomi_media_maintenance`: NOLOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOINHERIT, NOBYPASSRLS.
   - Application/login roles not members of maintenance roles.
4. Confirm existing RLS/FORCE RLS and prior migrations pass staging smoke; confirm database `TEMP`/R9 controls remain as previously accepted; do not regrant `TEMP`.
5. Confirm database `search_path`/function hygiene and that `bomi_app`/`bomi_login` are not table/function owners for new objects.
6. Verify controlled storefront credential, private bucket names and environment checklist (§5); do not use `public` or commerce public bucket.
7. Verify no conflicting feature flags/workers enabled before schema ready; stage BOMI API/web first without exposing Moments pages/channels.

## 3. Apply sequence and post-migration verification

1. Apply migrations/functions/policies in §1 in one controlled change window (or package-by-package in order). Use owner/migration credential that can create roles/functions and transfer ownership to `bomi_media_maintenance_owner` (`ALTER FUNCTION ... OWNER TO`). If migration role lacks role-ownership/superuser capability, stop and resolve with DB owner; do not bypass ownership transfer.
2. Post-apply catalog checks:
   - All `moments_*` tables exist with expected columns/constraints; FORCE RLS = true on all 8 WP03 + 4 WP05 tables.
   - No DELETE privileges for `bomi_app` on share/media/removal/download/consent tables; consent/download events append-only; removal request INSERT only definer.
   - New functions exist, `PUBLIC` execute revoked; purge functions owned by `bomi_media_maintenance_owner`, execute only for `bomi_media_maintenance`; maintenance group has no direct table privileges.
   - App catalogue has `bomi.moments` v1.0.0 published with required Moments permissions; default roles/templates as expected.
   - `bomi_media_maintenance` login provisioned separately by owner (NOLOGIN group + NOINHERIT login granted group; must `SET LOCAL ROLE` in worker) for `DATABASE_URL_MAINTENANCE`.
3. Functional smoke (staging): install Moments for a test business, configure, register channel/placement, publish placement, D Sams/API signed deployment fetch, create event, generate QR/upload link, open upload page, consent + upload to private bucket, verify thumbnail/checksum, moderate approve, public gallery, restricted share view/download/revoke, removal request + operator resolution, event/media retention hold + worker `--once` against test expired/removed object, verify object gone from R2 and endpoints 404, operations summary counts, HTTP logs contain no tokens/session/share paths.
4. Run combined hosted/live BOMI↔D Sams verification (a WP04 closure requirement): signed deployment, discovery/detail, approved-only media via BFF, upload-link/QR to BOMI guest route, consent/upload, moderation visibility, no internal credential/config leakage. Record evidence.
5. Run role/RLS isolation tests against staging DB with real `bomi_login`/maintenance login; verify R9/TEMP state as platform gate.
6. Confirm monitoring exporter receives structured logs/metrics in staging and alerts configured for critical events.

## 4. Rollback and forward-recovery strategy

- All WP01–WP05 migrations are **additive**; no destructive ALTER/DROP of existing accepted tables/functions. There is no automatic DOWN migration. Preferred rollback is **forward recovery**: fix/adjust with a new additive migration, or disable exposure safely:
  - Unpublish/suspend Moments placements and channels; stop serving Moments pages; do not delete data.
  - Disable/stop D Sams deployment/feature via placement unpublication; D Sams fails closed without published placements.
  - Disable retention worker scheduling if purge behavior is suspect; holds/expiry metadata remain intact.
  - Revoke compromised storefront/share/upload credentials (share/upload tokens individually; storefront credential via existing credential admin workflow) without deleting events/media.
- Database restore from pre-migration backup is a last-resort disaster-recovery action requiring coordinated R2 object consistency check; do not restore DB alone if new objects exist unless reconciling with bucket backups/orphan inventory.
- No rollback drops `audit_events`, consent, download or purge audit history. Application code rollback must remain compatible with additive schema (older WP03/WP04 code ignores new columns/tables; WP05 code requires 0103/014/043 so deploy order must match).
- If function ownership/ACL transfer partially applies, rerun owned migration/ACL reconciliation idempotently after verifying role attributes; do not leave purge functions owned by application/migration login.

## 5. Environment and secret checklist (server-only; never `NEXT_PUBLIC_`)

| Variable / config | Required | Notes |
|---|---|---|
| `DATABASE_URL_APP` / `DATABASE_URL` | BOMI API | `bomi_login` with bomi_app membership; no maintenance/DDL rights |
| `DATABASE_URL_MAINTENANCE` | Retention worker | Dedicated NOINHERIT login granted `bomi_media_maintenance`; no app fallback |
| `SUPABASE_JWT_SECRET`, `SUPABASE_JWT_ISSUER`, `SUPABASE_JWT_AUDIENCE` | BOMI API | Existing auth config |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Private storage | Scope to private bucket; no public keys to browser |
| `MOMENTS_R2_BUCKET` or `R2_BUCKET` | Private storage | Must not equal `public`/`COMMERCE_PUBLIC_MEDIA_BUCKET` |
| `MOMENTS_PUBLIC_BASE_URL` / `BOMI_WEB_PUBLIC_URL` | BOMI API | Public BOMI web origin for upload/share links/QR; no secret |
| `BOMI_MOMENTS_LOCAL_OBJECT_DIR` | Never production | Local disposable simulation only; ignored when `NODE_ENV=production` |
| `MOMENTS_RETENTION_PURGE_BATCH_SIZE` etc. | Optional worker | Defaults 50 / 24h / 24h / 30d / 900s; bounded validation |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Hosted monitoring config | Not configured by programme; required for collector export |
| `STOREFRONT_CREDENTIAL_KEY`, `STOREFRONT_CREDENTIAL_KEY_VERSION` | BOMI API | Existing encrypted storefront secret key; no rotation without approved workflow |
| D Sams `BOMI_API_URL`, `BOMI_STOREFRONT_KEY_PREFIX`, `BOMI_STOREFRONT_SIGNING_SECRET` | D Sams server only | Existing signed storefront credential; never browser-exposed |
| D Sams build/runtime env | D Sams | No new Moments-specific env required beyond BOMI storefront config |

R2 checklist:
- Confirm private bucket exists with no public access/ACL/public custom domain.
- CORS allows approved BOMI public web origin `PUT` (and required `HEAD`) with `content-type` for presigned direct guest uploads; no wildcard/credentialed CORS.
- Verify presigned PUT expiry (5 min), object key prefix `tenant/moments/...`, server HEAD/size/type/checksum/sharp verification, thumbnail write, private read/delete.
- Verify worker delete on original/thumbnail and cleanup on partial failure using staging objects; confirm bucket lifecycle does not prematurely delete held objects.
- Verify backups/versioning/restore expectations and document R2 object recovery limits.

## 6. Deployment order (separately authorised)

1. Database owner applies `0099`–`0103` + functions/policies in §1; provision `DATABASE_URL_MAINTENANCE` login; verify catalog/RLS/owners.
2. Deploy BOMI API/server (includes Moments storefront, governance, retention CLI; retention scheduler disabled initially); verify health/config.
3. Deploy BOMI web (operator Moments UI, guest upload, public/restricted share, removal page); verify build/runtime env.
4. Configure storefront credential (if not existing) and channel/placement via authorised admin workflow; publish placement only when smoke-ready.
5. Configure scheduling for `moments:retention --once` (or daemon) under owner/ops approval; run once in dry/low-risk staging check then enable; verify summary/audits.
6. Deploy D Sams with existing/updated build (no WP05 code change); confirm signed deployment and public Moments paths; verify commerce pages unaffected.
7. Run combined smoke tests and hosted R2/CORS/upload/moderation/share/download/removal/purge checks; record evidence and sign-off.
8. Only then consider production channel publication/public event/gallery publication/live guest uploads under separate owner GO.

## 7. Combined integration smoke-test plan (staging)

1. D Sams signed deployment returns only published placements; unpublished placement returns 404/no rendering.
2. Event discovery/detail shows approved media only; pending/hidden/rejected/removed absent; private/restricted absent from D Sams public contract.
3. Guest QR/upload link opens BOMI `/moments/upload/<token>`; consent notice shown and checked; upload succeeds through hosted R2 presigned PUT/CORS; object private; complete verifies and creates pending media/thumbnail.
4. Moderation approve makes media visible in BOMI public gallery and D Sams gallery; reject/hide/remove excludes it and blocks downloads.
5. Restricted share link: view-only cannot download; download grant downloads individual + bulk ZIP; revoke/expiry hides immediately; public/private visibility transitions enforced.
6. Privacy/removal: submit public request, operator resolves remove/hide and verify immediate exclusion from public/share/download + audit.
7. Retention: set hold -> worker skips; clear hold -> worker purges eligible expired/removed original+thumbnail from R2 and DB, endpoints 404, audit/log evidence; partial R2 failure retry.
8. Operations summary counts, safe logs redaction check, monitoring exporter reception check.
9. Commerce regression: D Sams catalogue/cart/checkout/delivery and BOMI storefront commerce disposable regression; existing tests.

## 8. Hosted infrastructure dependencies and residual gates (pre-deployment snapshot; superseded by §10)

- Hosted database migration/RLS/role verification: **COMPLETED AND PASSED** on `wadhuazwjgyvdcfceunu` (2 January 2027) — see `BOMI-APP-HUB-WP05-HOSTED-MIGRATION-APPLY-001.md`; backup provenance **VERIFIED FOR THIS TARGET** (OID fingerprint match, see `BOMI-APP-HUB-HOSTED-INFRASTRUCTURE-VERIFICATION-001.md` §2).
- Hosted R2: **object-level hosted verification PASS 11/11** (presigned PUT, actual Chrome PUT from approved BOMI web origin CORS, negative origin 403, server verification/checksum/thumbnail, private read, unauth denial, deletion/idempotent retry, cleanup 0) — see `BOMI-APP-HUB-HOSTED-INFRASTRUCTURE-VERIFICATION-001.md` §3. Full deployed end-to-end guest upload **BLOCKED** pending BOMI/D Sams deployment and `MOMENTS_PUBLIC_BASE_URL`/`BOMI_WEB_PUBLIC_URL`.
- Combined hosted/live BOMI↔D Sams integration not performed (explicit WP04 closure requirement); deployment readiness **BLOCKED** (BOMI local `8497dd8` / live `f1995e1`; D Sams local `a39b048` / live `8b2e573`).
- Hosted retention scheduler/worker: prerequisites + read-only checks PASS; **BLOCKED** — no maintenance login, `DATABASE_URL_MAINTENANCE`, cron/scheduler, or dry-run CLI flag; no purge executed.
- Hosted monitoring exporter/alerting: **BLOCKED/PARTIAL** — `/health` + `/health/ready` live; `otel_exporter=not_configured`; dependency probe not enabled; no alerts/dashboards; proposed metrics/thresholds/owners in infrastructure report §6.
- Environment/secrets: existing BOMI Render DB logins/storefront keys/R2 config valid; BOMI web/D Sams Vercel entries present and live healthy; missing Render `MOMENTS_PUBLIC_BASE_URL`/`BOMI_WEB_PUBLIC_URL`, `DATABASE_URL_MAINTENANCE`, `OTEL_EXPORTER_OTLP_ENDPOINT`; no secrets changed/exposed.
- Backup restore rehearsal, owner/legal review, production bucket/origin decision, and separate push/deploy/channel publication/live upload approvals remain open.
- Platform residuals: R9 bounded open (broader platform security gate; host TEMP/role verification required), `authority_limits` not enforced (deferred platform decision; Moments uses exact-node permission grants), hosted queue/worker verification and R2 retention evidence remain open. None is claimed resolved.

## 9. Release decision record

Local WP05 implementation and regression evidence are complete, and WP01–WP05 are formally accepted locally. **Overall local programme status: COMPLETE — LOCAL IMPLEMENTATION AND VERIFICATION PASSED.** Production release is **NOT PRODUCTION READY — NO-GO** until §0/§8 hosted gates are executed and pass under separately authorised hosted verification. Migration application, deployment, channel/credential changes, CORS changes, public publication and live uploads remain unauthorised.


## 10. Hosted production deployment outcome (2 January 2027)

- **Deployed:** BOMI API Render `dep-dcsd3lqfngtc73f6ild0` at `88d15307...`; BOMI web Vercel `dpl_56pfKhhhnAh3PTKng8uwBFQM4D2B` at `88d15307...`; D Sams Vercel `dpl_9nSpYujBRaie6VDEj6J281H6VWqT` at `bbf84818...`. CI green; D Sams commerce regression 94/94 + checkout 7/7 + connected BOMI verification passed; live health/status healthy.
- **Database:** migrations 0099–0103 not reapplied; migration 0104 `moments_consent_session_fk_fix.sql` applied after backup `ea35d802…4a7b9` to fix consent/session `ON DELETE SET NULL` composite FK; hosted finalize/session/media purge retry succeeded with audits and zero failed media/sessions.
- **Operational:** Render non-secret `MOMENTS_PUBLIC_BASE_URL`/`BOMI_WEB_PUBLIC_URL` + `BOMI_DEPENDENCY_PROBE=1`; least-privilege `bomi_moments_maint_login` + GitHub Actions retention schedule (15m, run `53284966000` PASS); GitHub Actions health monitor/issue alert (10m, run `53284969507` PASS; failure path issue #14 verified/closed); private R2 uploads/thumbnails/reads/downloads/removal/retention verified; restore rehearsal from post-acceptance backup `c26ca98d…4178f8` into disposable PG17 PASS with 0 errors and 0 row mismatches across 243 tables; DB/R2 clean consistency verified.
- **Acceptance suite:** 89 hosted checks passed after excluding historical defect observations superseded by 0104 fix/retest; all controlled test fixtures, permissions and R2 objects cleaned to baseline; D Sams fails closed to pre-placement baseline and commerce unchanged.
- **Remaining gates:** owner/legal privacy sign-off (`BOMI-APP-HUB-PRIVACY-CONSENT-REMOVAL-RETENTION-REVIEW-001.md`), owner-selected OTEL/APM monitoring destination/dashboards/credentials (`OTEL_EXPORTER_OTLP_ENDPOINT` absent; interim GitHub monitor only), R2 dedicated-bucket/versioning/recovery policy owner decision, explicit production release/launch GO. **Production classification: NOT PRODUCTION READY — NO-GO**.
