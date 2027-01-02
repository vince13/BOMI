# BOMI App Hub & BOMI Moments — Acceptance Matrix 001

**Date:** 2 January 2027
**Legend:** `PASS (local)` = implemented and verified locally/disposable; `PENDING` = not implemented/verified; owner acceptance decision is separate from technical verification. **Note:** WP01–WP05 rows retain the local-acceptance snapshot; hosted deployment/acceptance outcome is recorded in the hosted deployment row at the end of WP05 and in `BOMI-APP-HUB-HOSTED-DEPLOYMENT-AND-ACCEPTANCE-001.md`.
**Overall status updated (2 January 2027): WP01–WP05 local programme COMPLETE — LOCAL IMPLEMENTATION AND VERIFICATION PASSED. Full production deployment and hosted end-to-end acceptance PASSED (BOMI `cee515d`/`88d1530`, D Sams `bbf8481`; hosted migrations 0099–0103 + corrective 0104; scheduled retention/monitor; restore rehearsal; controlled fixtures cleaned). Final production classification: NOT PRODUCTION READY — NO-GO pending owner/legal privacy sign-off, owner-selected OTEL/APM monitoring destination/dashboards, R2 recovery/versioning decision and explicit release GO.**

## WP01 — Integration ecosystem foundation

**WP01 owner decision (2 January 2027): ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED.**

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | Application catalogue displays registered BOMI Moments | PASS (local) | Disposable HTTP test; seeded `app_catalogue`/`app_versions` in `0099` |
| 2 | Authorized business can install an application | PASS (local) | Disposable HTTP test (`apps.install`) |
| 3 | Unauthorized actor cannot install | PASS (local) | Disposable HTTP test (403 viewer/no-permission; initial config requires configure) |
| 4 | Two businesses install the same application independently | PASS (local) | Same-tenant businesses A1/A2 and second-tenant B1 verified |
| 5 | Configuration remains business-scoped | PASS (local) | Cross-business API reads/writes return 404; different configs verified |
| 6 | Invalid configuration is rejected | PASS (local) | Unknown keys and oversized limit rejected 400; no row/status change |
| 7 | Lifecycle changes are recorded | PASS (local) | Append-only events + audit actions verified; DB transition trigger |
| 8 | Uninstallation does not silently erase retained data | PASS (local) | No DELETE grants; config versions/events retained; reinstall creates new record |
| 9 | Permission enforcement works through existing BOMI authorization | PASS (local) | Exact-node `apps_permission_grants`, mapping, RLS, effective permission union, operating-context discovery, role template |
| 10 | Cross-business access attempts are denied | PASS (local) | HTTP 403/404 and direct RLS session checks |
| 11 | Typed versioned configuration and lifecycle history | PASS (local) | Zod v1 schema, config version rows, event history, upgrade and audit |
| — | Hosted migration/deployment | **Hosted migration `0099`/functions `010`/policy `040` APPLIED — HOSTED VERIFICATION PASS (2 Jan 2027)**; deployment PENDING | `BOMI-APP-HUB-WP05-HOSTED-MIGRATION-APPLY-001.md`; hosted postflight 24 tables/59 functions/55 policies PASS |

## WP02 — Deployment and placement framework

**WP02 owner decision (2 January 2027): ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED.** Known limitation recorded: no dedicated channel suspend/retire operator interface (lifecycle follow-up; does not block acceptance).

**Test-stability observation (WP05 regression, 2 January 2027):** one nondeterministic same-timestamp audit-ordering assertion failed once; immediate rerun passed 6/6. Recorded only; WP02 not reopened and no implementation/test change made.

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | Channel registration and business association | PASS (local) | WP02 disposable HTTP test; storefront-backed `app_channels`; adapter seed |
| 2 | Channel capability validation | PASS (local) | Capability API + adapter trigger validation; disabling capability hides placement |
| 3 | Application placement compatibility | PASS (local) | `app_placement_compatible` API/database trigger; incompatible placement rejected |
| 4 | Installation independent of publication | PASS (local) | Activation produces no deployment placements until explicit publication |
| 5 | Draft placements not appearing publicly | PASS (local) | Draft/configured/ready absent from deployment; signed RLS visibility check |
| 6 | Authorized publication | PASS (local) | `apps.publish` required; placement appears with app/version/contract |
| 7 | Unpublication without uninstalling | PASS (local) | Unpublish hides placement; installation remains active; history retained |
| 8 | Suspension behaviour | PASS (local) | Placement suspend/resume and installation suspend/reactivate hide/restore |
| 9 | Deployment API authentication | PASS (local) | Signed storefront HMAC required; bad/unknown/missing 401; unregistered channel 404 |
| 10 | Safe public configuration projection | PASS (local) | Structural public/internal separation; internal config absent from response |
| 11 | Cross-business and cross-channel isolation | PASS (local) | Channel, placement, deployment and RLS isolation tests |
| 12 | D Sams adapter integration | PASS (local, unpushed) | Strict normalizer, approved-only nav/component registry; D Sams tests 90/90, build/typecheck; local commit `2c59397` |
| 13 | Existing storefront regression tests | PASS (local) | Storefront commerce disposable 149/149; full Jest 686 passed |
| — | Hosted migration/deployment | **Hosted migration `0100`/functions `011`/policy `041` APPLIED — HOSTED VERIFICATION PASS (2 Jan 2027)**; deployment/R2 CORS PENDING | same hosted apply report; hosted postflight PASS |

## WP03 — BOMI Moments application

**WP03 owner decision (2 January 2027): ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED.** Outstanding hosted R2/CORS, retention purge, restricted sharing, bulk downloads and formal consent/removal workflows remain WP05/deployment-readiness items.

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | Event creation, editing, archiving and business ownership | PASS (local) | Disposable HTTP suite event/category/lifecycle tests; UI `/moments`/`[id]` |
| 2 | Event category configuration and validation | PASS (local) | Defaults seeded lazily; create/update/archive API+UI; scoped validation |
| 3 | Installation-to-event association | PASS (local) | Composite FKs + API installation resolution + cross-installation rejection |
| 4 | Guest credential generation, hashing, expiry and revocation | PASS (local) | Random token, SHA-256 only stored, expiry/revocation tests, audit |
| 5 | QR route stability and guest access restrictions | PASS (local) | Token-addressed URL survives event rename/slug change; closure/suspension/expiry denial |
| 6 | Camera and existing-photo upload flows | PASS (local) | Mobile guest UI capture/file inputs; JPEG and PNG upload API verification evidence |
| 7 | File validation, limits and rate limiting | PASS (local) | Type/size/pending/media caps; rate-limit helper tested; invalid image/checksum rejected |
| 8 | Upload authorization and private R2 object verification | PASS (local simulation) | Private bucket config, key-prefix guard, HEAD/size/type/checksum/sharp verification; local disposable storage simulation |
| 9 | Media metadata and event association | PASS (local) | Media rows linked to event/installation/grant/session with retention/dimensions/checksum |
| 10 | Gallery visibility and moderation enforcement | PASS (local) | Approved-only public gallery; pending/rejected/hidden/removed hidden; visibility/status gating |
| 11 | Approval, rejection and removal audit records | PASS (local) | Audit actions and payloads verified; guest upload audit with null actor |
| 12 | Cross-event, cross-business and cross-tenant isolation | PASS (local) | Token/session isolation; event/media RLS visibility tests |
| 13 | RLS and direct database privilege enforcement | PASS (local) | FORCE RLS on 8 tables; no delete grants; definer-only writes; grant trigger rejection |
| 14 | Failure handling, retry and duplicate-upload scenarios | PASS (local) | Interrupted upload retry, idempotent intent/completion, failed-session terminal, checksum mismatch |
| 15 | Regression against WP01 and WP02 | PASS (local) | WP01 5/5, WP02 6/6, storefront 149/149, full Jest 149 suites/689 tests |
| — | Hosted migration/deployment/R2 CORS/live uploads | **Hosted migration `0101`/functions `012`/policy `042` APPLIED (full sequence 0099–0103/010–014/040–043) — HOSTED VERIFICATION PASS (2 Jan 2027)**; deployment/R2 CORS/live uploads PENDING | `BOMI-APP-HUB-WP05-HOSTED-MIGRATION-APPLY-001.md`; host postflight 24 tables/59 functions/55 policies/11 permissions PASS |

## WP04 — D Sams integration

**WP04 owner decision (2 January 2027): ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED.** Commits BOMI `4267a91`, `08c3f01`, `c726521`; D Sams `a39b048`. Explicit production release-verification requirement recorded: combined hosted/live BOMI ↔ D Sams integration and hosted R2 round-trip/CORS must be verified before production release. No push, merge, deploy, hosted migration, public publication or live upload performed.

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | Events page, event pages, QR upload routes, gallery | PASS (local) | D Sams catch-all dedicated route from placement `publicConfig.path`; event cards/detail/approved-only gallery; BFF upload-link + inert QR SVG to BOMI `/moments/upload/:token`; Playwright 3 viewports |
| 2 | Secure BFF client/routes; no privileged browser credentials | PASS (local) | Existing signed client reused + signed binary fetch; four same-origin BFF routes; strict exact-key validation; auth/timeout/network/5xx/malformed fail closed; no-store; media allowlist/nosniff; mock signature audit |
| 3 | Placement-controlled navigation and rendering | PASS (local) | Finite approved registry; dedicated/page_section/embedded_component/navigation_item/contextual_action support; absent/suspended/unpublished/malformed deployment fails closed; section-only hides dedicated page/nav |
| 4 | Upload/gallery error handling and responsive mobile UX | PASS (local) | Empty events/gallery, loading skeleton, unavailable/error boundaries, closed upload, upload spinner/error/retry; mobile/tablet/desktop Playwright no overflow and QR interaction |
| 5 | E2E and existing D Sams regression tests | PASS (local, split verification) | BOMI WP04 disposable journey 5/5 (real Nest/Postgres/private simulation); D Sams production integration 11/11 against strict signed mock BOMI; D Sams 94/94 + checkout 7/7; BOMI WP01/2/3/storefront/Jest regressions; no combined live hosted run |
| 6 | D Sams release/commit handover for separate owner authorisation | PASS (local, unpushed) | D Sams local commit `a39b048`; BOMI `4267a91`, `08c3f01`; no push/merge/deploy |
| — | Hosted migration/deployment/R2 CORS/live uploads/public publication | **Hosted migration `0102`/functions `013` APPLIED — HOSTED VERIFICATION PASS (2 Jan 2027)**; deployment/R2 CORS/combined live smoke/public publication PENDING | same hosted apply report; hosted postflight PASS |

## WP05 — Sharing, governance and production readiness

**WP05 owner decision (2 January 2027): ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED.** Code commits BOMI `14b9071`, `c0a484b`, `5e72496`, closure `4fd38b0` (plus documentary acceptance closure); D Sams unchanged (`a39b048`). **Overall local programme status: COMPLETE — LOCAL IMPLEMENTATION AND VERIFICATION PASSED. Final production classification: NOT PRODUCTION READY — NO-GO** pending mandatory hosted verification gates and separate explicit owner authorisation.

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | Celebrant/organiser sharing with revoked/expired restricted credentials | PASS (local) | WP05 disposable 5/5: token hash-only, purpose-scoped, restricted visibility only, expiry/revocation/visibility/suspension/archive gates; public/share UI + browser check |
| 2 | Individual authorised downloads | PASS (local) | Operator permission + approved/ready gate; public and share download endpoints; denied/allowed download activity rows persist after transaction fix; browser individual download actions |
| 3 | Gallery download functionality | PASS (local, bounded) | Synchronous stored ZIP up to 100 photos / 100 MB for public/share/operator; limits documented; browser ZIP action; larger async batching not implemented |
| 4 | Consent and privacy notices | PASS (local, legal review required) | Versioned notice `2027-01-02.v1`, required explicit consent, append-only consent rows/audit, upload page checkbox gating, privacy/removal page; owner/legal review required |
| 5 | Privacy/removal request handling | PASS (local) | Public REM submission rate-limited, operator review/resolve with immediate remove/hide/reject effect, terminal closure, audit + removal tests |
| 6 | Retention/deletion including R2 objects and derivatives | PASS (local simulation), hosted PENDING | Real local private-object original/thumbnail deletion, derivative/media/session rows, expired/failed sessions, expired credentials/counters, holds skip, partial failure rollback+retry, audit; hosted R2/worker still pending |
| 7 | Monitoring and audit coverage | PASS (local implementation), hosted exporter PENDING | Safe structured log sanitizer + share-token redaction, operations summary endpoint, append-only audit/download events; `OTEL_EXPORTER_OTLP_ENDPOINT` not configured hosted |
| 8 | Failure handling and security isolation | PASS (local) | Upload/verification failures, share/download denial, missing/malformed deployment, RLS/privilege/FORCE RLS tests, direct DML denial, contract/browser checks |
| 9 | Critical/high defect remediation | PASS (local) | Denied download audit rollback fixed with outcome union; share-token log redaction; sanitizer narrowed; ambiguous SQL fixed; no known local critical/high defects |
| 10 | D Sams integration regression | PASS (local split) | D Sams tests 94/94, checkout 7/7, typecheck; integration script 11/11 mobile/tablet/desktop; no D Sams code change needed; combined hosted/live still PENDING |
| 11 | Existing BOMI/D Sams regression | PASS (local) except noted flake | WP01 5/5, WP03 5/5, WP04 5/5, WP02 6/6 rerun (one pre-existing audit-order flake), storefront 149/149, full Jest 153 suites/696 tests; D Sams as above |
| 12 | Technical/business documentation | PASS (local) | WP05 report, security/privacy review, operational runbook (business + technical), production release plan; programme report and registers updated |
| 13 | Deployment/rollback/recovery documented and verified to extent possible | PASS (local) | Production release plan §1–§9; actual migration head `0103`; local build/typecheck/regression; hosted migration/rollback not executed (protected) |
| 14 | Production configuration requirements identified (no secrets exposed) | PASS (local) | Env/secret checklist + R2/CORS checklist in release plan/runbook; hosted config not applied |
| 15 | Final production-readiness assessment | **NOT PRODUCTION READY — NO-GO** | Hosted migrations/DB/RLS + corrective 0104, hosted R2 app-level uploads/deletion, retention scheduler/holds/retry, combined hosted BOMI↔D Sams acceptance, backup/restore rehearsal and controlled cleanup PASSED; still outstanding: owner/legal privacy sign-off, owner-selected OTEL/APM monitoring destination/dashboards, R2 recovery/versioning decision and explicit release GO |
| — | Hosted infrastructure verification package 001 (R2/retention/env/monitoring/backup/deploy readiness) | **PARTIAL — see report** | Backup VERIFIED FOR TARGET; R2 object-level PASS 11/11; retention prerequisites PASS / scheduler BLOCKED; existing env PASS / Moments env gaps; monitoring BLOCKED; deployment readiness BLOCKED; `BOMI-APP-HUB-HOSTED-INFRASTRUCTURE-VERIFICATION-001.md` |
| — | Hosted production deployment and hosted end-to-end acceptance (2 Jan 2027) | **PASS for deployed application scope; production classification NO-GO pending owner/legal + OTEL/APM destination** | BOMI `cee515d`/`88d1530`, D Sams `bbf8481`; migration `0104` applied/verified; R2 browser uploads/private paths/retention/holds/failure-retry, all five placements, event/QR/consent, moderation, public/restricted/private/share expiry/revocation, downloads/bulk limit 101→409, removal, isolation, D Sams signed integration/commerce regression and cleanup PASS; restore rehearsal 0 mismatches; 89 hosted checks; `BOMI-APP-HUB-HOSTED-DEPLOYMENT-AND-ACCEPTANCE-001.md` |

## Cross-programme acceptance scenarios

| Scenario | Status |
|---|---|
| 1 — Independent business installation (isolation) | WP01 local evidence covers foundation; full programme scenario PENDING |
| 2 — Independent website placement | WP02 local evidence PASS; full programme scenario PENDING |
| 3 — Guest event upload | WP03/WP04 local evidence PASS; WP05 versioned consent requirement + mobile upload page consent gating PASS (local); hosted/live and real camera/browser-to-R2 upload PENDING |
| 4 — Moderation and gallery publication | WP03/WP04 local evidence PASS; WP05 removal/hide/reject immediate exclusion PASS; public hosted publication PENDING |
| 5 — Celebrant sharing | WP05 restricted share view/download/revoke/expiry/download-purpose/audit local PASS; browser share page mobile+desktop PASS; hosted/live PENDING |
| 6 — Cross-business security | WP01/WP02/WP03/WP04/WP05 local HTTP/RLS/privilege isolation PASS; hosted Supabase role/pooler verification PENDING |
| 7 — Independent frontend reuse | WP04 signed storefront contract + placement registry + D Sams adapter bounded/local PASS; another frontend not implemented; hosted/live smoke PENDING |

**Hosted deployment update (2 January 2027):** Cross-programme scenarios 1–7 verified against deployed BOMI API/web + D Sams with controlled data (scenarios 3–6 previously pending hosted/live are now hosted PASS; scenario 7 remains bounded to D Sams frontend evidence; additional frontend not built). See `BOMI-APP-HUB-HOSTED-DEPLOYMENT-AND-ACCEPTANCE-001.md`.
