# BOMI App Hub & BOMI Moments — Hosted Infrastructure Verification Report 001

**Date:** 2 January 2027 (UTC)
**Authorization:** Owner decision: proceed with next controlled hosted infrastructure verification package (backup provenance, private R2, retention worker/scheduler, production environment/secrets checklist, monitoring/alerting, deployment/integration readiness preparation).
**Hosted target inspected:** Supabase project `wadhuazwjgyvdcfceunu` (PostgreSQL 17.12), Render service `BOMI` (`srv-dcbdslflk1mc73d6v2qg`, `https://bomi-gtxf.onrender.com`), Vercel project `bomi` (`prj_vY7OYe7TR4baZX0whnuU7ixlI7kI`, `https://bomi-murex.vercel.app`), Vercel project `d-sams-oven-and-table` (`prj_feqiRUluPa7UZXQsuUC9RF71Ihqs`, `https://dsamsovenandtable.com`), and the private R2 bucket configured on the Render BOMI service.
**Evidence cutoff:** 2027-01-02T09:07:23Z.
**Production classification:** Remains **NOT PRODUCTION READY — NO-GO**. Hosted migrations `0099`–`0103` remain passed and were **not** reapplied; all other hosted gates remain as recorded below.

---

## 1. Executive summary

| Workstream | Classification | Summary |
|---|---|---|
| Backup provenance discrepancy | **PASS — VERIFIED FOR THIS TARGET** | Backup source is the exact database to which `0099`–`0103` were applied (matching live schema/table OIDs, project identity, timestamp before apply, 219 pre-apply public tables, 0 App Hub tables, valid custom archive). The `bomi-staging` filename prefix is hardcoded by the backup script and is not evidence of another project. |
| A. Private R2 storage | **PASS (hosted object-level verification)** / **BLOCKED (live app end-to-end upload)** | Hosted bucket exists/private posture configured, presigned PUT generated, actual Chrome browser PUT from approved BOMI web origin succeeded with CORS, unauthorised origin rejected, server-side size/type/checksum/sharp verification, private thumbnail write/read, unauthenticated object read denied, deletion/idempotent retry and cleanup to 0 test objects all PASS. Full live guest upload through deployed BOMI API is blocked because the current live Render commit predates App Hub/Moments and Moments-specific Render env is missing. |
| B. Retention worker and scheduler | **PASS (implementation + hosted DB prerequisite verification)** / **BLOCKED (hosted execution/scheduling)** | Maintenance-owner functions/ACLs/roles verified on hosted DB; read-only candidate calls returned 0 candidates; worker CLI safely skipped with missing maintenance DB URL. No maintenance login, `DATABASE_URL_MAINTENANCE`, cron/scheduler, or hosted purge was created/executed. |
| C. Production environment and secrets | **PASS (existing BOMI/D Sams configuration validated read-only)** / **BLOCKED (Moments deployment configuration incomplete)** | Render DB logins all connect; R2 credentials valid/private; Supabase/storefront credential config valid; BOMI web and D Sams Vercel entries present and live health/storefront status healthy. Missing on Render before Moments deployment: `MOMENTS_PUBLIC_BASE_URL` / `BOMI_WEB_PUBLIC_URL`, `DATABASE_URL_MAINTENANCE`, `OTEL_EXPORTER_OTLP_ENDPOINT`; no secrets changed or exposed. |
| D. Monitoring and alerting | **BLOCKED / PARTIAL** | `/health` and `/health/ready` return 200; `otel_exporter=not_configured`; dependency probe not enabled; live API is old commit with no Moments metrics yet. Proposed metrics/alerts/destinations/ownership documented below. No external monitoring or notifications provisioned. |
| E. Deployment and integration readiness | **PREPARED — NOT EXECUTED / BLOCKED** | Accepted BOMI HEAD `8497dd8` and D Sams HEAD `a39b048` are not on remote/live deployments; current live Render/Vercel BOMI are `f1995e1`, D Sams `8b2e573`. Hosted DB is compatible/forward-additive; deployment/committed smoke plan requires separate owner authorization. |

---

## 2. Backup identity discrepancy resolution

### Question
Reported backup path was `/Users/newgen/.bomi-backups/bomi-staging-app-hub-wp01-wp05-pre-0099-20270102T083612Z.dump` while the target project is `wadhuazwjgyvdcfceunu`.

### Findings
1. **Capture record:** Backup was generated in this session by `BACKUP_LABEL="app-hub-wp01-wp05-pre-0099-$(date -u +%Y%m%dT%H%M%SZ)" BACKUP_DIR="/Users/newgen/.bomi-backups" node scripts/database/hosted-free-backup.mjs`. The script loads `.env.local` via `loadEnvLocal()` and uses `DATABASE_ADMIN_URL`; that URL's username prefix is `postgres.wadhuazwjgyvdcfceunu` and host is `aws-0-eu-west-1.pooler.supabase.com` (project identity verified before apply).
2. **Hardcoded filename prefix:** `scripts/database/hosted-free-backup.mjs` always names the output `bomi-staging-${label}.dump`. `bomi-staging` appears regardless of target database/project; it is not a target identity attribute. `BACKUP_LABEL` itself was `app-hub-wp01-wp05-pre-0099-20270102T083612Z`.
3. **Archive metadata:** `pg_restore --list` header reports archive created `2027-01-02 09:36:12 WAT` (08:36:12 UTC), `dbname: postgres`, dumped from PostgreSQL `17.12` (matches hosted target), format CUSTOM, 4,065 TOC entries; `4,074` list output lines; `219` `TABLE public` entries.
4. **Exact database object fingerprint match (conclusive):** Hosted live database OIDs match the backup TOC OIDs for the schema and pre-existing tables created before this emergency backup (OIDs survive in `pg_dump` TOC), proving the backup came from the exact hosted database to which migrations were applied:

| Object | Backup TOC OID | Live hosted DB OID | Match |
|---|---|---|---|
| schema `bomi` | 17760 | 17760 | YES |
| `public.tenants` | 17654 | 17654 | YES |
| `public.businesses` | 17787 | 17787 | YES |
| `public.user_accounts` | 17665 | 17665 | YES |
| `public.permissions` | 17906 | 17906 | YES |
| `public.audit_events` | 17714 | 17714 | YES |
| `public.commerce_storefronts` | 23215 | 23215 | YES |

5. **Pre-apply contents:** Backup contains zero App Hub/Moments tables (`app_catalogue`, `app_placements`, `moments_events`, `moments_media` TOC counts 0), 219 public tables, consistent with pre-apply hosted state (live post-apply public tables = 243 = 219 + 24 new tables). Backup timestamp precedes hosted apply commit timestamp `2027-01-02T08:46:21.776Z`.
6. **Integrity:** Size `5,737,843` bytes; SHA-256 `94250883cc589c53ae167bf547b36bc60a5ddc5652a17ba784a64c5a04b720df`; `pg_restore --list` succeeded.
7. Full restore into a disposable server was **not** repeated in this package; restore-list and OID/content verification are PASS, and prior BL-03 procedure demonstrated restorability of the same custom dump format. Restore rehearsal for the new post-0099 state remains a separate recovery gate.

### Conclusion
**Backup classification: VERIFIED FOR THIS TARGET** — exact source is hosted Supabase `wadhuazwjgyvdcfceunu` database `postgres` PG 17.12. No fresh backup is required for identity reasons. Backup was not restored over or used to modify the live database.

---

## 3. A. Private R2 storage verification

**Scope:** Read-only env/bucket inspection plus controlled synthetic test objects; **no bucket policy, CORS, lifecycle, credential or production-object changes**. Test objects used a synthetic random tenant/installation/event UUID prefix and were removed; remaining test objects = **0**.

**Evidence file:** `.local/app-hub-hosted-r2-verification-20270102T090310Z.json`. Timestamp `2027-01-02T09:03:12.471Z`.

### Target and configuration
- R2 credentials sourced in memory from Render service `srv-dcbdslflk1mc73d6v2qg` env vars; never printed. Account/bucket identity hashes: account `9d815b9b...`, bucket `0a5bfde9...`, combined `471e0f8e...`.
- Bucket configured on Render `R2_BUCKET` (21 chars; existing private evidence bucket; staging-labelled name; distinct from `COMMERCE_PUBLIC_MEDIA_BUCKET`, which is configured to a different public r2.dev bucket). `MOMENTS_R2_BUCKET` absent, so Moments falls back to private `R2_BUCKET` by design.
- `momentsBucketConfiguration()` returned configured=true, local=false, bucketPrivate=true (rejects `public` and commerce-public bucket). `BOMI_MOMENTS_LOCAL_OBJECT_DIR` absent on Render.
- S3 `HeadBucket` PASS (HTTP 200); bucket location `WEUR`; `GetBucketCors` and `GetBucketAcl` returned `AccessDenied` (Render-S3 credentials have object data access but not bucket-admin read permission); `GetBucketPolicyStatus` not implemented by R2. No bucket administration change attempted.

### Tests and results
| Test | Result | Evidence |
|---|---|---|
| Private bucket config / distinct from commerce public bucket | **PASS** | configured=true, local=false, bucketPrivate=true, distinct=true |
| Tenant/event object-key isolation | **PASS** | Synthetic key `tenant/moments/installation/event/file` accepted; cross-tenant key rejected by `assertMomentsObjectKey` |
| Presigned PUT generation via BOMI `createMomentsUploadIntent` | **PASS** | Method PUT, content-type header only, expiry 300s, R2 S3 endpoint host, private bucket |
| CORS preflight from approved origin `https://bomi-murex.vercel.app` | **PASS** | HTTP 204; `Access-Control-Allow-Origin: https://bomi-murex.vercel.app`; methods `PUT, GET, HEAD`; headers `content-type`; `Vary: Origin` |
| CORS preflight from unauthorised origin | **PASS** | HTTP 403; no ACAO header; not reflected |
| **Actual browser PUT** via Chrome/Playwright loaded on `https://bomi-murex.vercel.app/login` | **PASS** | Browser fetch PUT to presigned URL returned HTTP 200; no page errors |
| Server-side object metadata verification | **PASS** | content length matches 64×48 JPEG bytes; content-type `image/jpeg` |
| Authorised read + SHA-256 checksum | **PASS** | Downloaded bytes equal uploaded bytes; SHA-256 match |
| `sharp` decode + thumbnail derivation | **PASS** | content-type `image/jpeg`, 64×48 source, 286-byte JPEG thumbnail |
| Private thumbnail storage | **PASS** | Thumbnail stored to derived key; HEAD metadata and bytes match; content-type `image/jpeg` |
| Unauthenticated object read | **PASS** | Direct S3 object endpoint returned HTTP 400 (not 200) |
| Deletion + cleanup + idempotent retry | **PASS** | Original and thumbnail unreadable after delete; repeated delete passed; `ListObjectsV2` synthetic prefix returned 0 remaining objects |
| Cleanup evidence | **PASS** | Synthetic test objects removed; no DB/test events created (no production objects touched) |

### Failure/recovery evidence and limitations
- Local disposable suite already verifies partial deletion failure rollback + retry; hosted run verified repeated delete idempotency and post-delete unreadability.
- Unauthenticated bucket endpoint returned 4xx; CORS is origin-restricted; app never creates public/permanent object URLs. Direct bucket-admin public-access/ACL flag could not be read because the scoped Render R2 credential lacks bucket-admin `GetBucketCors`/`GetBucketAcl` permission; confirm public-access setting in Cloudflare dashboard under separate read-only operator access if required.
- Bucket is the existing shared private evidence bucket (not dedicated `MOMENTS_R2_BUCKET`); owner should confirm whether production Moments media must use a dedicated bucket before deployment (would require separate bucket/credential/config approval).
- **Live app end-to-end upload flow is BLOCKED pending BOMI deployment:** current live Render commit `f1995e1` predates App Hub/Moments routes, and Render lacks `MOMENTS_PUBLIC_BASE_URL`/`BOMI_WEB_PUBLIC_URL`. Hosted test therefore proves storage primitives/CORS/verification/cleanup against the real bucket using accepted BOMI storage/image modules, not a live guest upload through deployed HTTP endpoints. This distinction is explicit; do not treat it as full hosted app pass.

**R2 classification: PASS (hosted storage/object verification) / BLOCKED (deployed end-to-end app flow).**

---

## 4. B. Retention worker and scheduler verification

### Implementation verified (local accepted code)
- CLI: `apps/server/src/cli/moments-retention-cli.ts` (`node dist/cli/moments-retention-cli.js --once` or daemon; `pnpm --filter @bomi/server moments:retention`).
- Worker service: `apps/server/src/modules/moments/application/moments-retention.ts`; default env: batch 50, removed-media grace 24h, session grace 24h, credential retention 30d, interval 900s.
- Local verification already passed: WP05 disposable 5/5 (actual local object deletion of originals+thumbnails, derivative/media/session rows, expired/failed sessions, expired credentials/counters, hold skip, partial-failure rollback+retry, audit), retention config unit tests 2/2, full Jest previously 153 suites/696 tests.

### Hosted database read-only verification (2 Jan 2027 ~09:05 UTC)
- Roles present/attributes: `bomi_media_maintenance` NOLOGIN/NOBYPASSRLS/NOINHERIT; `bomi_media_maintenance_owner` NOLOGIN/BYPASSRLS/NOINHERIT; no application/login membership in either role. `postgres` (hosted admin) has membership for migration/owner administration.
- Maintenance functions all present (7), owned by `bomi_media_maintenance_owner`; `bomi_media_maintenance` has EXECUTE on all 7; `bomi_app` has no EXECUTE; PUBLIC closed.
- Owner ACLs: SELECT on `moments_events`/`audit_events`; SELECT/UPDATE/DELETE on `moments_media`, `moments_media_derivatives`, `moments_upload_sessions`, `moments_upload_grants`, `moments_share_grants`, `moments_rate_limit_counters`; INSERT on `audit_events`; caller group has no table privileges.
- Read-only candidate queries inside `BEGIN; SET LOCAL ROLE bomi_media_maintenance; ... ROLLBACK;` returned `0` media candidates and `0` session candidates; no Moments media/sessions/events exist yet. No destructive function was called.
- `node apps/server/dist/cli/moments-retention-cli.js --once` with `DATABASE_URL_MAINTENANCE` unset logged `worker.moments_retention_skipped` reason `maintenance_database_not_configured` and exited 0 (safe skip; no DB deletion).
- Render service inventory: only one service, `BOMI` type `web_service`; no cron job/worker service exists. Render env contains no `DATABASE_URL_MAINTENANCE`.

### Findings / required provisioning (requires separate approval)
1. A dedicated login (e.g. `bomi_moments_maint_login`) must be created by DB owner with LOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOINHERIT, NOBYPASSRLS and granted `bomi_media_maintenance`; no such login exists today.
2. Configure `DATABASE_URL_MAINTENANCE` only on the worker/scheduler service (never on the web API) using that login; do not reuse app/admin credentials.
3. Provision scheduler (Render Cron Job or approved external scheduler) executing `--once` on an agreed interval (suggest 15–60 min; default 900s daemon also supported). No scheduler is active.
4. Concurrency/safeguards: per-candidate `FOR UPDATE SKIP LOCKED` locking; per-candidate transaction; storage delete then DB finalize; rollback/retry on storage failure; holds skip; audit and structured logs; CLI non-zero exit on configured-run failure.
5. **Dry-run gap:** CLI has no `--dry-run` flag. Non-destructive verification today uses read-only candidate query; adding a dry-run mode is a code change requiring separate approval (not performed in this package).
6. Candidate volume is currently zero; first real purge requires controlled test event/media under separate approval.

**Retention classification: PASS (worker code + hosted prerequisites/read-only verification) / BLOCKED (hosted execution/scheduler).**

---

## 5. C. Production environment and secret checklist (redacted)

No secret value, token, private key, credential, or database URL is printed or committed. Validation was performed in memory via Render API read-only + direct read-only DB connections + Vercel API metadata/live health probes.

### BOMI API — Render service `BOMI` (`srv-dcbdslflk1mc73d6v2qg`)

| Variable | Consumer | Configured | Validation without value | Rotation/expiry / note |
|---|---|---|---|---|
| `DATABASE_URL_APP` | NestJS API pool | YES | Parsed pooler host/`bomi_login.wadhuazwjgyvdcfceunu`, DB `postgres`; read-only connect PASS as `bomi_login`; login is member of `bomi_app` | Rotate via owner DB credential process; no expiry observed |
| `SUPABASE_URL` | API auth/storage config | YES | Host `wadhuazwjgyvdcfceunu.supabase.co` matches target | Supabase managed |
| `SUPABASE_JWT_SECRET` | JWT verification | YES | Present (length 88), hmac secret | Rotate with auth config carefully |
| `SUPABASE_JWT_ISSUER` | JWT issuer validation | YES | Host/path `wadhuazwjgyvdcfceunu.supabase.co/auth/v1` matches | Must match D Sams/BOMI web auth |
| `SUPABASE_JWT_AUDIENCE` | JWT audience | YES | Present (length 13) | Coordinate with clients |
| `SUPABASE_SERVICE_ROLE_KEY` | Server admin operations | YES | Present (length 219); secret never logged | Supabase managed; high privilege |
| `STOREFRONT_CREDENTIAL_KEYS` | Storefront HMAC decryption | YES | JSON parses; version `1`; decoded key length 32 bytes | Version rollover supported; coordinate with key version |
| `STOREFRONT_CREDENTIAL_KEY_VERSION` | Storefront key selection | YES | `1`, matches key map | Change only with key roll workflow |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Private R2 storage | YES | Lengths/format plausible; HeadBucket 200; object upload/read/delete PASS | Rotate via scoped R2 credential process; no expiry observed |
| `R2_BUCKET` | Private moments/evidence storage | YES | Existing private evidence bucket; not `public`, distinct from commerce public bucket; HeadBucket PASS | Confirm dedicated production bucket decision (separate approval) |
| `COMMERCE_PUBLIC_MEDIA_BUCKET` / `COMMERCE_PUBLIC_MEDIA_BASE_URL` | Commerce public media | YES | Public r2.dev host; distinct from private `R2_BUCKET` | Separate commerce rotation; do not reuse for Moments |
| `MOMENTS_R2_BUCKET` | Optional dedicated private Moments bucket | NO | Absent; fallback to `R2_BUCKET` active | Optional; confirm production bucket plan |
| `MOMENTS_PUBLIC_BASE_URL` / `BOMI_WEB_PUBLIC_URL` | QR/share absolute URLs | **NO — MISSING** | Both absent; Moments code fallback would use `NEXT_PUBLIC_SITE_URL` (absent) or `http://localhost:3100` | **Required before Moments deployment**; set to approved BOMI web public origin; if not `bomi-murex.vercel.app`, CORS change approval needed |
| `BOMI_MOMENTS_LOCAL_OBJECT_DIR` | Local disposable simulation only | NO (correct) | Absent; never set production | Must remain absent |
| `DATABASE_URL_MAINTENANCE` | Retention worker only | **NO — MISSING** | Absent; worker skips; dedicated login not provisioned | Required only with separate retention scheduler approval |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Monitoring exporter hook | **NO — MISSING** | Absent; `/health/ready` reports `otel_exporter: not_configured` | Required with separate monitoring provisioning approval |
| `DATABASE_URL_NOTIFICATION_WORKER` | Notification worker | YES | Pooler `/postgres`, `bomi_notification_worker_login...`; read-only connect PASS | Existing platform worker; not Moments |
| `DATABASE_URL_PAYMENT_WEBHOOK` | Payment webhook | YES | Pooler `/postgres`, `bomi_payment_webhook_login...`; read-only connect PASS | Existing platform |
| `DATABASE_URL_AI_TASK_WORKER` | AI worker | YES | Pooler `/postgres`, `bomi_ai_task_worker_login...`; read-only connect PASS | Existing platform |
| `NODE_ENV` / `PORT` | Web service runtime | Platform-injected (not in env list) | Live `/health` and `/health/ready` 200; Render provides `PORT`/runtime | Standard Render behavior |
| `BOMI_NOTIFICATION_WORKER*`, AI vars, recruitment ingress vars | Other platform modules | Present | Not Moments-specific; existing config; recruitment test ingress currently enabled in staging env | Owner may review separately; untouched |

### BOMI web — Vercel project `bomi` (`prj_vY7OYe7TR4baZX0whnuU7ixlI7kI`)
- Vercel API lists sensitive/encrypted env entries: `BOMI_API_URL` (production sensitive + preview encrypted), `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `BOMI_CUSTOMER_AUTH_ENABLED`, `STOREFRONT_TEMPLATE_KEY_PREFIX`, `STOREFRONT_TEMPLATE_SIGNING_SECRET`, `STOREFRONT_TEMPLATE_SLUG`.
- Vercel API intentionally withholds sensitive values; presence in project config verified. Live `GET https://bomi-murex.vercel.app/api/health` = 200 `{status:"ok", service:"bomi-web"}`, `/login` = 200. No new Moments-specific env variable required in BOMI web (uses existing server `BOMI_API_URL` to new API endpoints).
- Live BOMI web production deployment commit is `f1995e1` (not accepted local HEAD `8497dd8`); new WP04/WP05 pages are not live yet. Deployment not authorized.

### D Sams — Vercel project `d-sams-oven-and-table` (`prj_feqiRUluPa7UZXQsuUC9RF71Ihqs`)

| Variable | Consumer | Configured | Validation without value | Rotation/note |
|---|---|---|---|---|
| `BOMI_API_URL` | D Sams server BFF/client | YES (production sensitive) | Live `GET /api/storefront/status` reports `configured:true, connected:true, catalogueHealth:"healthy", state:"connected"`; local `.env.local` points to `https://bomi-gtxf.onrender.com` | Coordinate with BOMI API origin; no new Moments env required |
| `BOMI_STOREFRONT_KEY_PREFIX` | Signed storefront HMAC | YES (production sensitive) | Present in Vercel metadata; local `.env.local` format prefix `sf_...`; live storefront status healthy | Credential rotation via BOMI storefront credential workflow |
| `BOMI_STOREFRONT_SIGNING_SECRET` | Signed storefront HMAC | YES (production sensitive) | Present; local configured non-placeholder; live storefront status healthy | Secret only server-side; rotate with credential workflow |
| `CAREERS_OWNER_TEST_KEY` | Careers owner test | YES (production sensitive) | Present; not Moments | Existing feature |
| `NEXT_PUBLIC_SITE_URL` | Canonical/OG metadata | Optional; default production domain used | Local `.env.local` set to `https://dsamsovenandtable.com`; live home 200 with site metadata | Optional preview override only |
| `BOMI_PUBLIC_MEDIA_BASE_URL` | Optional product media base | Not listed on Vercel (optional) | Current live commerce healthy using absolute media URLs | Optional; not required for Moments |

- D Sams live production deployment commit is `8b2e573`; accepted local WP04 commit `a39b048` is not deployed/pushed. WP04 features are not live yet; deployment not authorized.
- D Sams local `.env.local` contains configured BOMI storefront values and `VERCEL_OIDC_TOKEN`; no secret values were read into this report/committed. Local WP04 regression already passed with this config against mocked/local BOMI; no new env required.

**Environment/secrets classification: PASS (existing configuration validated) / BLOCKED (Moments deployment configuration incomplete; no secrets changed).**

---

## 6. D. Monitoring and alerting assessment

### Current observed state
- BOMI API live: `GET /health` 200 `{status:"ok"}`; `GET /health/ready` 200 configuration-only check: `database_url=ok`, `r2_credentials=ok`, `otel_exporter=not_configured`, recruitment ingress states present (`recruitment_test_ingress=enabled`); `GET /health/grant-routing` 200 buildCommit `f1995e1...` and old checks (live old commit); `GET /health/dependencies` 200 `not_probed` (`BOMI_DEPENDENCY_PROBE` not enabled). Health config endpoint explicitly does not prove DB/R2 reachability.
- BOMI web live: `GET /api/health` 200 `{status:"ok", service:"bomi-web"}`; `/login` 200.
- D Sams live: `/` 200; `/api/storefront/status` 200 connected/catalogue healthy.
- BOMI code emits structured JSON logs via `structuredLog`; Moments safe logger sanitizes sensitive keys and `http-logging.interceptor` redacts upload/share tokens/session IDs. No OTEL SDK/collector configured; `OTEL_EXPORTER_OTLP_ENDPOINT` absent. Moments operations summary API exists in accepted local code but not live because deployed API commit is old.
- Render/Vercel native logs exist but no Moments-specific alerts, dashboards, or notification routing were found/verified; no external notifications sent.

### Proposed monitoring/alerting requirements (requires separate owner approval to provision)
| Area | Proposed metric/event | Suggested alert threshold | Destination / ownership |
|---|---|---|---|
| API availability/health | `/health`, `/health/ready`, `/health/dependencies` (enable `BOMI_DEPENDENCY_PROBE=1` or equivalent live probe) | Non-200 for 2 consecutive 1-min checks; ready degraded; DB probe failed **P1** | Hosted uptime monitor/alert to platform on-call (BOMI platform owner) |
| DB connectivity/errors | server 5xx rate, DB pool connect errors, `health/dependencies` DB latency | 5xx > 2% over 5 min or DB connect failure **P1**; latency > 1s warning | Log/metrics platform + on-call |
| R2 upload/read/delete failures | `moments.upload_failed` (stage/reason), `moments.retention_purge_failed`, storage 5xx/`moments_storage_*` | Any upload verification failure spike > 10/5 min or storage errors > 1% **P2**; deletion failure > 0 **P1/P2** | BOMI platform on-call + Cloudflare R2 dashboard |
| Retention worker execution/failure | `moments.retention_run_complete`, `moments.retention_purge_failed`, CLI exit code | Missing scheduled run > 2× interval **P2**; `failedMedia/Sessions > 0` **P2**; credential purge failure **P3** | Scheduler job alert (Render/approved scheduler) + platform on-call |
| Guest upload errors / rate limiting | `moments.upload_failed` reasons, HTTP 429 counts on `/api/v1/moments/public/upload/*` and share/download paths | 429 rate > 5% of guest upload requests over 15 min **P3**; sudden invalid token/403 spike **P2** | Platform dashboards/security owner |
| BOMI↔D Sams integration failures | D Sams BFF 5xx/`moments_unavailable`/`moments_invalid_response`; signed storefront 401/429; deployment fetch failures | Any sustained integration 5xx > 2% over 5 min or 401 spike **P1/P2**; storefront signed auth failures **P1** | D Sams frontend owner + BOMI platform on-call |
| Security unusual access | `moments.share_access_denied`, `moments.download_denied`, rate limit spikes, invalid signature/missing auth, cross-tenant 403/404 spikes | > 20 denied events/min or repeated token guessing **P2** security alert; storefront auth denial spike **P1** | Security/platform owner (no guest PII/tokens in alert payloads) |
| Moderation/backlog/removal | `moments.operations/summary` counts: pending moderation, open removal requests, failed sessions, expired shards/grants | Pending moderation > threshold per business (e.g. 50) or open removal request older than SLA (e.g. 48h) **P3** operational | Business operations/administrator dashboard; platform escalation if sustained |
| Monitoring pipeline health | OTEL exporter reception/collector health; log ingestion gaps | No data from service > 5 min **P2** | Platform observability owner |

- Destinations: approved observability/APM collector + incident paging/on-call rotation + email/chat ops channel; ownership: BOMI platform engineer for API/DB/R2/worker, D Sams frontend engineer for BFF/website, business admin for moderation/removal backlog. No monitoring service or test notification was provisioned or sent.
- Thresholds are proposals for owner approval and tuning after baseline observation; no claim of configured alerting.

**Monitoring classification: BLOCKED / PARTIAL** — health endpoints live; exporter, dependency probes, live Moments metrics, dashboards and alert routing not configured/verified.

---

## 7. Deployment and integration readiness assessment (prepared, not executed)

### Repository status and required commits
| Repository | Local accepted HEAD | Remote `origin/main` | Hosted live deployment | Required action (not authorized) |
|---|---|---|---|---|
| BOMI | `8497dd8f0162d722a5ef8a5390122e3209265b03` | `5253d9e24c77d148b8f24e724811f40865d7056e` | Render API + Vercel BOMI web live `f1995e1f2f7e16136cca4345c11cc6c516e6db72` | Authorised push/merge and deploy of accepted WP01–WP05 head `8497dd8`; preserve history |
| D Sams (`DSams Oven & Table`) | `a39b04807933dd7593512f5e67b330e254e40b9c` | `8b2e5733f910cdeda73b2497cc3314233da980c1` | Vercel live `8b2e5733f910cdeda73b2497cc3314233da980c1` | Authorised push/merge and deploy of WP02/WP04 commits (`2c59397`, `a39b048`) |

- Live Render/Vercel BOMI deployments are older than App Hub/Moments; latest canceled deployments at `5253d9e` are visible in Render/Vercel metadata. D Sams live is `8b2e573`; local WP04 moments commit `a39b048` is unpushed.
- Hosted DB is already at migrations `0099`–`0103`; additive schema is forward-compatible with current old API (live `/health` 200, `/health/ready` 200, D Sams storefront status connected/healthy). Old code does not expose Moments/App Hub routes; new App Hub/Moments tables currently have 1 catalogue seed row, 1 version row, 2 adapters, and 0 installations/placements/channels/events/media. No migration reapply is required.
- Local compatibility/build evidence remains: BOMI accepted HEAD builds/typecheck/lint/Jest 153 suites/696 tests + WP01–WP05 disposable suites + web governance 3/3; D Sams `a39b048` 94/94 tests, checkout 7/7, typecheck/build, integration 11/11. These are local; not deployed.

### Deployment prerequisites / gates
1. Owner authorization for push/merge/deploy both repositories (not authorized).
2. Configure Render BOMI env before Moments use: `MOMENTS_PUBLIC_BASE_URL` (or `BOMI_WEB_PUBLIC_URL`) set to approved BOMI web public origin; confirm current `bomi-murex.vercel.app` vs production custom domain. If origin differs from current CORS-allowed `https://bomi-murex.vercel.app`, separate R2 CORS approval needed. Confirm `R2_BUCKET` vs dedicated `MOMENTS_R2_BUCKET` production decision.
3. Optionally configure retention scheduler separately (dedicated login + `DATABASE_URL_MAINTENANCE` + Cron service) and monitoring exporter (`OTEL_EXPORTER_OTLP_ENDPOINT`/collector).
4. Deploy BOMI API/server first with new code; verify `/health`, `/health/ready`, signed deployment endpoint and App Hub/Moments routes. Then deploy BOMI web; verify login/operator route and public upload/share/removal pages.
5. Publish approved channel/placement for test business/event under owner approval; do not publish public event/gallery or enable live guest uploads until separate approval.
6. Deploy D Sams `a39b048`; verify signed deployment fetch/BFF routes and existing commerce/storefront unchanged.
7. Run combined hosted smoke plan (below) and negative isolation tests; record evidence; obtain production GO separately.

### Combined hosted smoke-test plan (not executed)
1. Signed deployment `GET /api/v1/storefront/apps/deployments` returns approved published `bomi.moments` placement (dedicated/page_section/embedded/nav) only after authorised config; malformed/absent/unpublished placement fails closed/no D Sams rendering.
2. Event discovery/detail via D Sams BFF: approved-only media; pending/hidden/rejected/removed absent; private/restricted absent from public contract; signed HMAC/credential checks; API downtime/timeout handling fail closed.
3. Guest QR/upload link flow: BOMI operator creates event + QR/share link using deployed endpoints (`MOMENTS_PUBLIC_BASE_URL` set); mobile page loads; consent notice required; hosted R2 presigned PUT with approved origin CORS (already object-level tested, then retest through deployed HTTP); upload verification/thumbnail; BOMI stores private metadata.
4. Moderation approve makes approved photo visible to public gallery/storefront contract/D Sams; reject/hide/remove excludes and blocks downloads; removal request resolution immediate.
5. Restricted share link view/download/revoke/expiry with purpose separation; public/private/restricted visibility gating.
6. Retention worker separately: scheduled `--once` against controlled expired/removed held/non-held fixtures; verify R2 original/thumbnail delete, DB rows/audit, holds skipped, retry on failure, operations summary; cleanup fixtures.
7. Negative/security tests: unsigned/bad signature storefront requests 401; cross-business/tenant/event isolation 403/404/RLS; unauthenticated media/download 401/404; guessed slug/ID/token fails; no internal IDs/keys/tokens in logs/HTML/BFF; CORS unauthorised origin 403; no public R2 URLs.
8. Commerce regression: D Sams catalogue/cart/checkout/delivery/product pages and BOMI storefront commerce endpoints unchanged; existing automated suites rerun.
9. Rollback/forward recovery: unpublish placement/suspend channel hides Moments; disable scheduler; revoke share/upload credentials; additive DB remains; forward-fix or coordinated DB+R2 backup/restore if required. No rollback drops audit history.

---

## 8. Final conclusion and decision gate

### What genuinely passed
- Backup provenance: **VERIFIED FOR THIS TARGET** (same database, OID fingerprint match, timestamps, pre-apply schema state, archive integrity).
- Hosted migrations `0099`–`0103`/functions `010`–`014`/policies `040`–`043`: previously applied and verified; not reapplied.
- Private R2 storage object-level hosted verification: presigned PUT generation, real Chrome PUT with approved-origin CORS, unauthorised origin rejection, server-side verification/checksum/`sharp` thumbnail, private metadata/read, unauthorised read denial, deletion/idempotent retry, tenant key isolation, zero residual test objects (**11/11 checks PASS**).
- Hosted retention prerequisites read-only: roles/functions/ACL/ownership valid, 0 candidates, worker safe-skip; local worker/retention tests already PASS.
- Existing Render/Vercel configuration and live health: Render DB logins connect, storefront credential keys valid, BOMI API health/ready, BOMI web health/login, D Sams storefront connected/healthy.
- Deployment/integration readiness plan prepared with exact commits, prerequisites, negative tests, rollback.

### What remains blocked
- Live Moments deployment/end-to-end guest upload through hosted BOMI API: BOMI/D Sams accepted commits not pushed/deployed; live BOMI is old `f1995e1`; D Sams is old `8b2e573`.
- Hosted retention scheduler execution: no maintenance login/`DATABASE_URL_MAINTENANCE`/cron service; no dry-run CLI flag.
- Monitoring exporter/alerting: `OTEL_EXPORTER_OTLP_ENDPOINT` missing, dependency probe not enabled, no hosted alerts/dashboards.
- R2 bucket-admin public-access/CORS read: credentials lack `GetBucketCors`/`GetBucketAcl`; object-level CORS/private behavior passed, full bucket policy confirmation needs owner read-only Cloudflare access or config review.
- Backup restore rehearsal for new post-0099 state; legal review; combined hosted smoke; production bucket/origin decision.

### What requires configuration or implementation
- Render env additions before Moments deploy: `MOMENTS_PUBLIC_BASE_URL` or `BOMI_WEB_PUBLIC_URL`; optional `MOMENTS_R2_BUCKET` decision.
- Optional retention provisioning (dedicated login + secret + scheduler) and optional CLI dry-run enhancement (requires separate code change approval; not implemented here).
- Optional monitoring export/alert provisioning; enable `BOMI_DEPENDENCY_PROBE=1` or external probe if approved.
- No implementation changes were requested/needed from this package; accepted code remains frozen.

### What requires separate owner approval
- Repository push/merge for BOMI `8497dd8` and D Sams `a39b048`; deployment of either service.
- R2/CORS/bucket-policy/lifecycle changes (including CORS for any new origin or dedicated bucket allocation).
- Secret creation/rotation/replacement; maintenance DB login creation; `DATABASE_URL_MAINTENANCE` configuration; scheduler activation or destructive purge.
- Monitoring service/collector provisioning and real alert notifications.
- Channel/placement registration, public event/gallery publication, live guest uploads, real invitations.
- Backup restore rehearsal/any restore action; legal/privacy wording approval.

### Can the programme advance to deployment readiness?
**Not yet — deployment readiness is BLOCKED** pending the above deployment authorizations/config additions and combined hosted smoke verification. The hosted migration gate is passed and the private R2 object-level verification and backup provenance are passed, but production classification remains **`NOT PRODUCTION READY — NO-GO`** until all mandatory gates pass and the owner explicitly authorizes the production release. No protected operation beyond the authorised read-only inspection + controlled R2 test objects (cleaned) was performed in this package.
