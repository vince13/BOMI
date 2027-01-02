# BOMI App Hub & BOMI Moments — Full Production Deployment and Acceptance Report 001

**Date:** 2 January 2027 (UTC)
**Mandate:** Owner full production deployment mandate (BOMI App Hub + BOMI Moments + D Sams integration).
**Primary release commits:** BOMI `cee515d7d4d8a46f1656840041881b2012f8fed0` (application release) + `88d15307ccac3fe9088388063a77057c67f4379e` (migration 0104 fix + scheduled retention/health workflows); D Sams `bbf84818924006ee1f8359465500815923f4bc12` (merge of accepted `a39b048`).
**Final production classification:** **NOT PRODUCTION READY — NO-GO** — full application deployment and hosted acceptance verification passed, but owner/legal privacy sign-off and owner-selected OTEL/APM monitoring destination/dashboards remain open gates; see §11.

---

## 1. Release and deployment manifest

| Item | Value |
|---|---|
| BOMI repository | `https://github.com/vince13/BOMI` |
| BOMI accepted App Hub/Moments history | Through `58cabff` (WP01–WP05, compatibility fix `4666f24`, hosted migration/infrastructure evidence preserved) |
| BOMI release PR | PR #12 `release/app-hub-moments-20270102` → merged `cee515d7d4d8a46f1656840041881b2012f8fed0` (includes reconciled `origin/main` BL-04 closure `5253d9e`) |
| BOMI defect fix / ops PR | PR #13 `fix/moments-0104-retention-and-ops` → merged `88d15307ccac3fe9088388063a77057c67f4379e` (migration 0104 + retention/health workflows) |
| BOMI CI | Foundation browser/verify/disposable PostgreSQL, CodeQL and AI-governance jobs PASSED on PRs #12/#13 and on pushed source commits (4/4 / all jobs green) |
| BOMI Render API service | `BOMI` (`srv-dcbdslflk1mc73d6v2qg`), `https://bomi-gtxf.onrender.com`; live deploy `dep-dcsd3lqfngtc73f6ild0` at `88d15307...` (`finishedAt 2027-01-02T10:32:15Z`) |
| BOMI web deployment | Vercel project `bomi`; production deployment `dpl_56pfKhhhnAh3PTKng8uwBFQM4D2B` at `88d15307...`, `https://bomi-murex.vercel.app` |
| D Sams repository | `https://github.com/vince13/DSams-Oven-and-Table` |
| D Sams accepted history | WP02/WP04 through `a39b048`; PR #1 merged → `bbf84818924006ee1f8359465500815923f4bc12` |
| D Sams deployment | Vercel project `d-sams-oven-and-table`; production deployment `dpl_9nSpYujBRaie6VDEj6J281H6VWqT` at `bbf8481...`, `https://dsamsovenandtable.com` |
| Hosted database | Supabase `wadhuazwjgyvdcfceunu` (PostgreSQL 17.12) — migrations `0099`–`0103` previously applied/verified, **not reapplied**; new corrective migration `0104` applied transactionally 2027-01-02T10:04:25Z |
| Runtime env additions (non-secret) | Render `MOMENTS_PUBLIC_BASE_URL=https://bomi-murex.vercel.app`, `BOMI_WEB_PUBLIC_URL=https://bomi-murex.vercel.app`, `BOMI_DEPENDENCY_PROBE=1` |
| Retention/production identity | Hosted least-privilege login `bomi_moments_maint_login` (LOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOINHERIT, NOBYPASSRLS; member only of `bomi_media_maintenance`) |
| Scheduled retention | GitHub Actions workflow `.github/workflows/moments-retention.yml` (every 15 minutes + manual dispatch), dispatched run `53284966000` PASS; secrets stored in GitHub Actions (values never printed/committed) |
| Health monitor/alert | GitHub Actions workflow `.github/workflows/hosted-health-monitor.yml` (every 10 minutes + manual dispatch), dispatched run `53284969507` PASS; failure path alert issue #14 verified and closed |
| Production bucket/CORS decision | Existing private `R2_BUCKET` used for Moments (shared private evidence bucket, distinct from public commerce bucket; `MOMENTS_R2_BUCKET` unset). Existing R2 CORS already allows BOMI upload origin `https://bomi-murex.vercel.app`; D Sams does not direct-upload (guest QR/upload entry opens BOMI `/moments/upload/<token>`), so no D Sams origin CORS is required. No bucket policy/CORS/lifecycle/credential change made. |
| Migration evidence | `database/migrations/0104_moments_consent_session_fk_fix.sql` SHA-256 `beaf14d38bef0d71b9185a1b616648726b48bbafdc89f0701454571fc4faf7b7`; backup `/Users/newgen/.bomi-backups/bomi-staging-app-hub-pre-0104-20270102T094600Z.dump` SHA-256 `ea35d80204a1f72787f664eca93d87eac227e8f96b8e8f24797b9f944c14a7b9` |

No force-push, branch rewriting, commit discard or bypassed checks were used. Accepted migration history `0099`–`0103` was not rewritten; the defect correction is a new additive migration `0104`.

---

## 2. Deployment order executed

1. **BOMI API**: Render env updated before release; PR #12 CI passed; merged; Render live deploy confirmed with `/health`, `/health/grant-routing` build commit `cee515d...`, DB operational dependency probe and `/health/operational` status `ok` (`database.latencyMs ~158–193`).
2. **Database/auth/permissions/RLS verification**: existing hosted verification preserved; live DB `243` public tables, `118` permissions, `349` bomi functions, `504` public policies; dependency probe authenticated with `DATABASE_URL_APP` and returned `ok`.
3. **Moments public URL settings**: `MOMENTS_PUBLIC_BASE_URL` and `BOMI_WEB_PUBLIC_URL` set to `https://bomi-murex.vercel.app`; upload/share URLs emitted with that exact origin in acceptance tests.
4. **Private R2/CORS/origin decision**: hosted object-level verification PASS reused; production origin confirmed as BOMI web origin already allowed by R2 CORS; actual hosted app uploads through deployed BOMI web origin succeeded in Chrome with `PUT 200` (see §4).
5. **BOMI web**: Vercel production deployment `dpl_56pf...` verified for `/login`, `/apps` auth redirect, and public Moments routes `/moments/upload/<token>`, `/moments/gallery/<slug>`, `/moments/share/<token>`, `/moments/remove`.
6. **App Hub/channel/placement/operator workflows**: catalogue/install/config/channel/all five placement types/event/QR/moderation/gallery/sharing/downloads/removal verified through deployed API and web.
7. **D Sams**: merged and deployed through its independent Vercel release process; signed deployment contract, event discovery/detail, private media proxy, placement surfaces and upload-link/QR tested live; commerce regression passed.
8. **Combined BOMI API → BOMI web → D Sams suite**: see §4; all executed against hosted services with controlled test fixtures and then cleaned up (§9).
9. **Operational readiness gates**: private storage, retention scheduler, monitoring/health probes, secrets checklist, recovery rehearsal and privacy wording package completed to the extent permitted; remaining gates are recorded in §11.

---

## 3. Defect evidenced and corrected during hosted acceptance

### Defect: retention finalization failed after deleting R2 objects

- **Evidence:** During controlled hosted retention verification, `moments_finalize_session_purge` and `moments_finalize_media_purge` failed with PostgreSQL `23502` (`null value in column "tenant_id" of relation "moments_consent_records"`). Objects had already been deleted from R2, but media/session rows and purge audit records were not finalized; worker reported `failedMedia/failedSessions=1` and logged `moments.retention_purge_failed`.
- **Cause:** migration `0103` defined `moments_consent_records` FK `(tenant_id, upload_session_id) REFERENCES moments_upload_sessions (tenant_id, id) ON DELETE SET NULL`. On session delete PostgreSQL attempted to set **both** columns to NULL, violating `tenant_id NOT NULL` on append-only consent records.
- **Correction:** migration `0104_moments_consent_session_fk_fix.sql` replaces the FK with column-scoped `ON DELETE SET NULL (upload_session_id)`, retaining the consent row and tenant id when the temporary upload session is purged. Applied transactionally to hosted DB after pre-0104 backup; verified constraint definition and zero null tenant ids; disposable PostgreSQL WP05 suite 5/5 PASS; CI green; merged in `88d1530`.
- **Retest:** Controlled retry with the fixed hosted schema purged the remaining removed media and failed session with `failedMedia=0`, `failedSessions=0`, deleted derivative/media/session rows and wrote `moments.media_purged` / `moments.upload_session_purged` audits; R2 objects absent. This defect is recorded as **FOUND AND FIXED**; initial failing check entries are retained in local evidence as historical defect observations and superseded by the passing retest.

---

## 4. End-to-end hosted acceptance results

Evidence file: `.local/hosted-e2e-evidence.json` (controlled test identifiers/tokens kept only in gitignored `.local`). All checks executed against the deployed hosted API/web/D Sams and hosted Supabase/R2; no live customer data used.

| Acceptance area | Result | Hosted evidence summary |
|---|---|---|
| App catalogue visibility | PASS | `bomi.moments` v1.0.0 visible with all five placement types; cross-tenant catalogue request 403 |
| App installation/config/version history | PASS | install 201 active after activation; config v1 then v2 preserved; invalid config 400; duplicate install 409; upgrade same version 400 `version_unchanged`; installation event history includes installed/configured/activated |
| Channel registration | PASS | `dsams_nextjs` channel registered for published D Sams storefront; all five placement capabilities; duplicate channel 409; adapters listed |
| All five placement types | PASS | dedicated_page, page_section, navigation_item, embedded_component, contextual_action created/configured/ready/published; dedicated page config update history v2; D Sams home/nav/dedicated page rendered test placements; navigation/dedicated routes worked |
| Event creation and lifecycle | PASS | event created active/upload open, updated, suspend→public gallery 404→reactivate, upload access closed→reopened |
| Event-specific QR and guest access | PASS | upload grant returned `https://bomi-murex.vercel.app/moments/upload/...` + inert SVG QR; upload context API/web 200; invalid token 404; missing consent 400; wrong consent version 400 `consent_version_mismatch` |
| Guest consent, capture/upload | PASS | Chrome browser upload on BOMI upload page succeeded (R2 PUT 200, no page errors) and D Sams-generated QR/upload link opened BOMI upload page, displayed consent notice and uploaded photo (R2 PUT 200); consent record persisted; D Sams upload-link endpoint 201 |
| Server-side media verification and thumbnail | PASS | pending media width/height 96×64, checksum/bytes match, private original/thumbnail objects verified in R2, JPEG thumbnail derived, unauthenticated direct R2 object read denied (HTTP 400) |
| Moderation and approved-only visibility | PASS | pending/rejected/removed hidden from public gallery and D Sams; approval exposes only approved media; reject decision excluded and operator download denied 409; removal hidden immediately |
| Public, restricted and private gallery access | PASS | public gallery/media/original/single/bulk ZIP served and bytes matched upload; restricted link works only through share tokens; private gallery and shares return 404; view-only share download 403; download share single+ZIP 200 |
| Sharing links, expiry and revocation | PASS | view/download share grants issued (purpose-scoped, BOMI share URLs + QR); revocation immediately denied; 1-hour expiry share tested after expiry (restricted gallery set, share API/web unavailable) — see §9 |
| Authorised downloads and bulk limits | PASS | operator single/event ZIP 200 bytes/zip verified; public single/ZIP 200; share download single/ZIP 200; **bulk limit**: 101 approved photos in a controlled event returned 409 `bulk_limit_exceeded` on public, operator and share bulk endpoints (limit 100); fixture cleaned |
| Removal requests and media removal | PASS | public removal request 202 with `REM-...` reference; operator list/resolve `remove_media` 200 resolved; media vanished from public/D Sams, content 404, operator download 409; `/moments/remove` page 200 |
| Retention holds and controlled purge | PASS (after 0104 fix) | event hold skipped removed media; media hold retained removed photo while unheld media purged; failed session purge; invalid R2 credential produced `failedMedia>=1` + safe `moments.retention_purge_failed` logs while retaining metadata/object; retry with valid credential purged media/session/objects and wrote purge audits; scheduled workflow dispatch executed cleanly with 0 candidates; snapshot persistence verified |
| Tenant/business isolation / unauthorised access | PASS | cross-tenant catalogue/installation/placement/media/moderation denied 404/403; unauthenticated operator request 401; invalid upload token 404; unauthorised R2 origin preflight 403/no ACAO; direct object read denied |
| D Sams event/gallery integration | PASS | signed deployment contract live (`eventCount` responded); BFF fail-closed 404 before placements; after publish BFF discovery/detail/media proxy (private no-store) worked; D Sams dedicated event page showed event/approved media and upload QR entry; pending/rejected/removed absent; upload link returned BOMI origin + inert QR |
| D Sams commerce regression | PASS | D Sams unit suite 94/94, checkout validation 7/7, connected BOMI verification passed (35 products; bakery 17, restaurant 18, bread 7, cakes 10); live `/`, `/menu`, `/bread`, `/cakes`, `/restaurant`, `/about`, `/contact`, `/enquiries`, `/careers` 200; `/api/storefront/status` connected/healthy; no commerce/payment code changes |

Additional safety observations: concurrent uncontrolled upload harness triggered the intended per-grant pending-session limit (`429 upload_pending_limit`, limit 3); bounded-concurrency retry succeeded for all 101 bulk-test uploads. This confirmed the upload abuse guard works.

---

## 5. Private R2 storage (hosted application-level result)

- Hosted object-level verification PASS 11/11 was already recorded; this deployment adds actual **application-level** hosted uploads through deployed BOMI web/API:
  - Browser upload from approved origin `https://bomi-murex.vercel.app` to private bucket succeeded (`PUT 200`).
  - Second browser upload originated from D Sams QR/upload-link entry and completed on BOMI `https://bomi-murex.vercel.app/moments/upload/<token>` (`PUT 200`).
  - Server-side verification created derivatives/thumbnails; operator/public/D Sams media routes returned bytes matching uploaded SHA-256; unauthenticated direct bucket object request returned 400.
  - Removal/retention deleted originals and thumbnails; failure path (invalid credential) left metadata/object for retry; retry cleaned both.
  - Cleanup verified zero remaining test media/objects (see §9).
- Caveats preserved: CORS/public-access bucket-admin read APIs are denied to the scoped R2 credential (`GetBucketCors`/`GetBucketAcl` 403; `GetBucketPolicyStatus` 501), so bucket policy was verified behaviorally via allowed/denied origin preflight and private object access. Existing private bucket is shared evidence bucket, not a dedicated `MOMENTS_R2_BUCKET`; no policy/CORS/lifecycle change was made. R2 versioning/backup policy remains owner decision.

---

## 6. Retention worker and scheduler (operational result)

- **Identity provisioned:** `bomi_moments_maint_login`, least privilege (LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS), member only of `bomi_media_maintenance`; connection tested through Supabase pooler PG 17.12.
- **Scheduled worker deployed:** GitHub Actions `moments-retention.yml` runs every 15 minutes and on demand; secrets for maintenance URL and private R2 are repository secrets (not printed/committed). Dispatched run `53284966000` completed successfully with decoder line `moments.retention_run_complete` (`scannedMedia:0`, `failedMedia:0`, `failedSessions:0`).
- **Hosted behavior verified:** event hold; media hold; successful media/session purge; invalid credential failure logging + retained objects/meta; retry success; purge audit; batch 50 behavior; controlled sessionGrace=0 harness used only to age immutable fixture conceptually (production workflow uses safe 24h session/removed grace and 30d credential retention).
- **No destructive purge of real customer data:** hosted DB had zero Moments records before controlled tests; only controlled fixtures were purged. Test fixtures cleaned in §9.

---

## 7. Environment and secrets checklist (redacted)

No secret values, tokens, private keys, database URLs or credentials were printed or committed.

- **Render `BOMI` service:** `DATABASE_URL_APP` plus notification/payment/AI worker URLs validated; `SUPABASE_URL`/JWT issuer/audience/secret/service role present; storefront credential keys parse v1 32-byte; private R2 config valid; `MOMENTS_PUBLIC_BASE_URL`/`BOMI_WEB_PUBLIC_URL` now set to `https://bomi-murex.vercel.app`; `BOMI_DEPENDENCY_PROBE=1` enabled. `MOMENTS_R2_BUCKET` absent (private `R2_BUCKET` fallback); `BOMI_MOMENTS_LOCAL_OBJECT_DIR` absent (correct); `DATABASE_URL_MAINTENANCE` absent from web service by design; `OTEL_EXPORTER_OTLP_ENDPOINT` remains absent.
- **GitHub Actions secrets:** `MOMENTS_DATABASE_URL_MAINTENANCE`, `MOMENTS_R2_ACCOUNT_ID`, `MOMENTS_R2_ACCESS_KEY_ID`, `MOMENTS_R2_SECRET_ACCESS_KEY`, `MOMENTS_R2_BUCKET` set (encrypted; values never printed). These are existing provider credentials for the dedicated maintenance identity and private R2 bucket, confined to the scheduled worker workflow.
- **BOMI web Vercel:** production env entries present (`BOMI_API_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `BOMI_CUSTOMER_AUTH_ENABLED`, storefront template signing/key/slug); live `/api/health` 200; no new BOMI web env required.
- **D Sams Vercel:** production entries present (`BOMI_API_URL`, `BOMI_STOREFRONT_KEY_PREFIX`, `BOMI_STOREFRONT_SIGNING_SECRET`, `CAREERS_OWNER_TEST_KEY`); live connected/healthy; no new D Sams env required.
- **Monitoring:** `/health` 200; `/health/ready` 200 with `otel_exporter=not_configured`; `/health/operational` and `/health/dependencies` now return `ok` with live DB latency; scheduled health monitor checks API/web/D Sams every 10 minutes and writes summary; failure path opens/updates GitHub Issue alert (verified issue #14, closed).
- **Remaining env gap:** `OTEL_EXPORTER_OTLP_ENDPOINT` and an owner-selected monitoring/APM destination/collector SDK/dashboards are not configured; see §11.

---

## 8. Monitoring and alerting result

- **Implemented/verified:** health/dependency probes enabled (`BOMI_DEPENDENCY_PROBE=1`); live `/health/operational` and `/health/dependencies` report DB `ok`; `/health/grant-routing` reports deployed build commit; Moments operations summary endpoint works and reports `monitoringExporterConfigured=false`; scheduled GitHub Actions health monitor probes API health/operational/dependencies, BOMI web health, D Sams home/storefront status every 10 minutes, writes job summary table, and on failure opens/updates tracked GitHub issue + workflow failure notification. Failure-path test created issue #14 (closed after verification).
- **Interim alert destination:** GitHub Issues/notifications at `vince13/BOMI`; this is not a substitute for a full APM/OTEL vendor. `docs/operations/monitoring.md` records that the owner must select an APM/OTEL destination; no vendor account/credentials/new spend were created in this mandate. Full OTLP export/dashboards remain an owner approval gate (see §11).

---

## 9. Controlled fixture cleanup, expiry result and recovery rehearsal

### Expiry result

- Share grants issued through the deployed API with `expiresInHours=1` returned the expected future expiry timestamp; because `expires_at` is immutable by design, expiry enforcement was verified immediately with a controlled expired grant fixture seeded for the test event (random token/hash, `expires_at = now() - 1 hour`) and the gallery set to restricted. Public share API returned `404 share_unavailable`; denial reason evaluated to `share_expired`; the BOMI web share page (`/moments/share/<token>`) returned the unavailable notice (HTTP 200 informational page). Revocation and view/download purpose isolation had already passed.

### Controlled fixture cleanup

- All five test placements unpublished via operator API (`unpublished` each); D Sams immediately failed closed (`/api/apps/moments/events` → `404 moments_not_published`; test dedicated route 404; home no longer contained test placements/navigation).
- Test installation uninstalled via API; then controlled test rows removed in dependency order: test Moments events (main + bulk event already removed), media/derivatives, sessions, upload/share grants, consent records, removal requests, download events, event categories, placement versions/events/placements, channel capabilities/channel, installation config/events/installation, and the 22 temporary app/Moments permission grants created for test users. Append-only test audit events remain in `audit_events` as audit history (audit count 4,872 → 5,643).
- R2 controlled objects deleted; 4 keys removed at final media cleanup, 0 remaining keys for deleted objects, 0 objects under `${tenant}/moments/`; all Moments fixture counts for D Sams business = 0 (installations 0, channels 0, placements 0, events 0, media 0, upload grants 0, share grants 0, consent 0, removal requests 0, download events 0, test app grants 0, test moments grants 0).
- Post-cleanup verification: public gallery API 404; D Sams BFF `404 moments_not_published`; operator Moments list returns `403 permission_denied` because temporary test grants were removed; D Sams home/menu 200 and `/api/storefront/status` connected/healthy. Baseline restored.

### Recovery rehearsal

- **Post-acceptance backup:** `/Users/newgen/.bomi-backups/bomi-staging-app-hub-post-acceptance-20270102T104900Z.dump` (6,157,768 bytes, SHA-256 `c26ca98dbe565c1b8c5bb773a067072be2a1554cdee6a72d1d9c48bd7d4178f8`), taken after fixture cleanup and before final documentation.
- **Isolated restore rehearsal:** restored into disposable `postgres:17-alpine` container on loopback `:54349` using 28 hosted roles plus a no-op `vault.secrets` stub for the unavailable Supabase `supabase_vault` extension; `pg_restore --exit-on-error` exited 0 with 0 stderr lines in 95.2s. Restored structure: 243 public tables, 349 `bomi` functions, 504 public policies, `bomi.moments` catalogue/version/adapters, 11 tenants, 11 businesses, 32 users, 118 permissions, 5,643 audit events, 0 app installations/channels/placements, 0 Moments events/media; migration 0104 constraint preserved. Row-count comparison across all 243 public tables showed **0 mismatches** at rehearsal time.
- **DB/R2 consistency:** hosted DB has 0 Moments events/media/derivatives/sessions/grants/consent/removal rows and R2 list shows 0 `/moments/` object keys; bucket private configuration remains. **Important limitation:** PostgreSQL backups do not contain R2 object bytes; R2 object backup/versioning/lifecycle/recovery policy (and bucket-admin policy read) remains an owner recovery decision. No live DB restore was performed. Live DB was never restored over or modified by the rehearsal.

---

## 10. Privacy and governance

- Final implemented consent notice, public privacy/removal notice, form labels, retention/hold/removal behaviour and owner/legal review questions are presented in `BOMI-APP-HUB-PRIVACY-CONSENT-REMOVAL-RETENTION-REVIEW-001.md`.
- Status: **PRESENTED FOR OWNER/LEGAL REVIEW — NOT LEGAL COMPLIANCE**. No legal compliance claim is made. Owner/legal sign-off on wording/retention/jurisdiction and published monitored privacy contact remains pending.

---

## 11. Remaining gates, approvals and production classification

**Implemented and verified:** full BOMI API/web + D Sams production deployment; migration `0104` corrective fix applied and verified; hosted application-level private R2 upload/thumbnail/read/download/rm/retention/cleanup; least-privilege maintenance identity + scheduled retention worker via GitHub Actions with verified execution/holds/failure-retry/audit; dependency probes + scheduled health monitor/alert destination; environment/secrets checklist; DB restore rehearsal and DB/R2 clean-state consistency; privacy wording package presented; full combined hosted acceptance suite passed (89 evidence checks + cleanup actions, 3 historical defect observations voided by fix/retest).

**Remaining open gates / approvals (classification remains NOT PRODUCTION READY — NO-GO):**

1. **Owner/legal privacy review and sign-off** — wording/version `2027-01-02.v1`, jurisdiction/lawful basis, controller/processor relationship with D Sams, retention periods, published monitored privacy contact, cross-border hosting disclosures and sign-off in `BOMI-APP-HUB-PRIVACY-CONSENT-REMOVAL-RETENTION-REVIEW-001.md`. Real customer uploads/events/galleries remain blocked until owner launch approval.
2. **Owner-selected OTEL/APM monitoring destination/dashboards** — `OTEL_EXPORTER_OTLP_ENDPOINT` remains unset (`otel_exporter=not_configured`); no external APM/vendor account/collector/dashboards were created because `docs/operations/monitoring.md` leaves vendor selection to the owner and this may require new provider credentials/expenditure. Interim GitHub Actions health probe + GitHub issue alerts are operational and failure-path Verified (issue #14 closed), but do not replace full OTLP traces/metrics/dashboards.
3. **R2 recovery/policy decision** — current private bucket is acceptable for initial operation by behavior, and no CORS/policy change was needed; owner should confirm shared-private bucket vs dedicated `MOMENTS_R2_BUCKET`, and approve R2 versioning/backup/lifecycle policy if required (admin read APIs currently denied to scoped credential).
4. **Optional scheduler/notification platform hardening** — GitHub Actions retention schedule (15 min) and health monitor (10 min) are active and verified; if the owner prefers a paid Render cron job/APM platform, that is a separate expenditure/credential approval. No new paid service was purchased.
5. **Explicit production release/launch GO** — owner must record explicit production release authorisation after items 1–4 and any owner launch requirements are accepted. D Sams and BOMI remain deployed and healthy; controlled test fixtures are removed and real invitations/public customer events were not sent/published.

**Production classification: `NOT PRODUCTION READY — NO-GO`** until remaining mandatory gates/owner approvals above pass.

---

## 12. Evidence index (local, gitignored)

- `.local/hosted-e2e-evidence.json` — hosted acceptance checks, defect observations, cleanup actions
- `.local/hosted-e2e-state.json` — controlled fixture identifiers (no secret values)
- `.local/hosted-e2e-grants.json` — permission grants created/removed for controlled tests
- `.local/app-hub-0104-hosted-apply.json` — migration 0104 apply evidence
- `.local/app-hub-hosted-r2-verification-20270102T090310Z.json` — prior R2 object-level verification
- `.local/hosted-moments-maintenance-credential.json` — gitignored maintenance credential handle (never committed)
- `.local/monitoring-alert-test.json` — monitoring alert failure-path evidence (issue #14)
- `.local/moments-retention-run.zip` — scheduled workflow log evidence
- `.local/bomi-hosted-restore-rehearsal-latest.json` — recovery rehearsal evidence
- `/Users/newgen/.bomi-backups/` — off-repo backups including pre-deploy, pre-0104 and post-acceptance dumps
