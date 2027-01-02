# BOMI App Hub & BOMI Moments — Acceptance Matrix 001

**Date:** 2 January 2027
**Legend:** `PASS (local)` = implemented and verified locally/disposable; `PENDING` = not implemented/verified; owner acceptance decision is separate from technical verification.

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
| — | Hosted migration/deployment | PENDING (protected gate) | Not authorised/performed |

## WP02 — Deployment and placement framework

**WP02 owner decision (2 January 2027): ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED.** Known limitation recorded: no dedicated channel suspend/retire operator interface (lifecycle follow-up; does not block acceptance).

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
| — | Hosted migration/deployment | PENDING (protected gate) | Not authorised/performed |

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
| — | Hosted migration/deployment/R2 CORS/live uploads | PENDING (protected gate) | Not authorised/performed |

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
| — | Hosted migration/deployment/R2 CORS/live uploads/public publication | PENDING (protected gate) | Not authorised/performed |

## WP05 — Sharing, governance and production readiness

| # | Requirement | Status |
|---|---|---|
| 1 | Celebrant/organizer sharing and revocable restricted links | PENDING |
| 2 | Individual/authorized gallery downloads | PENDING |
| 3 | Consent/privacy notices and removal-request handling | PENDING |
| 4 | Retention/deletion including R2 originals and derivatives | PENDING |
| 5 | Monitoring, audit, failure handling | PENDING |
| 6 | Security review, runbooks, deployment/rollback docs | PENDING |
| 7 | Consolidated programme verification and GO/NO-GO report | PENDING |

## Cross-programme acceptance scenarios

| Scenario | Status |
|---|---|
| 1 — Independent business installation (isolation) | WP01 local evidence covers foundation; full programme scenario PENDING |
| 2 — Independent website placement | WP02 local evidence PASS; full programme scenario PENDING |
| 3 — Guest event upload | WP03 standalone guest upload local evidence PASS; WP04 BOMI signed storefront upload-link/QR + full guest API journey PASS and D Sams QR/upload-link UI PASS (split local verification; hosted/live PENDING) |
| 4 — Moderation and gallery publication | WP03 local evidence PASS; WP04 approved-only storefront contract + D Sams gallery presentation PASS (split local verification; public hosted publication PENDING) |
| 5 — Celebrant sharing | PENDING |
| 6 — Cross-business security | WP01/WP02/WP03 local isolation PASS; WP04 BOMI channel/business/tenant isolation + D Sams fail-closed signed BFF evidence PASS; full programme verification PENDING (WP05) |
| 7 — Independent frontend reuse | PENDING |
