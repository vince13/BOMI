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

| # | Requirement | Status |
|---|---|---|
| 1 | Channel registration backed by existing storefront identity/auth | PENDING |
| 2 | App-channel compatibility and capabilities | PENDING |
| 3 | Placement records and capability validation | PENDING |
| 4 | Publication lifecycle independent of installation | PENDING |
| 5 | Versioned deployment API returning approved public config only | PENDING |
| 6 | D Sams adapter contract and local adapter implementation | PENDING |
| 7 | Business/channel isolation tests | PENDING |

## WP03 — BOMI Moments application

| # | Requirement | Status |
|---|---|---|
| 1 | Event administration and configurable categories | PENDING |
| 2 | Event-specific guest upload authorization (hashing, expiry, revocation, rate limit) | PENDING |
| 3 | Stable QR generation | PENDING |
| 4 | Mobile-first standalone guest upload experience | PENDING |
| 5 | Private R2 storage, presigned upload flow, server verification | PENDING |
| 6 | Image validation/processing and thumbnails | PENDING |
| 7 | Moderation, gallery management, publication | PENDING |
| 8 | Application permissions, audit, cross-business/event isolation tests | PENDING |

## WP04 — D Sams integration

| # | Requirement | Status |
|---|---|---|
| 1 | Events page, event pages, QR upload routes, gallery | PENDING |
| 2 | Secure BFF client/routes; no privileged browser credentials | PENDING |
| 3 | Placement-controlled navigation and rendering | PENDING |
| 4 | Upload/gallery error handling and responsive mobile UX | PENDING |
| 5 | E2E and existing D Sams regression tests | PENDING |
| 6 | D Sams release/commit handover for separate owner authorisation | PENDING |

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
| 2 — Independent website placement | PENDING |
| 3 — Guest event upload | PENDING |
| 4 — Moderation and gallery publication | PENDING |
| 5 — Celebrant sharing | PENDING |
| 6 — Cross-business security | WP01 local foundation PASS; full Moments scope PENDING |
| 7 — Independent frontend reuse | PENDING |
