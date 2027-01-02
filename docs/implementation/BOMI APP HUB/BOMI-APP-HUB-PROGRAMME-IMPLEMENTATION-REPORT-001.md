# BOMI App Hub & BOMI Moments — Consolidated Programme Implementation Report 001

**Date:** 2 January 2027
**Authority:** Owner GO decision and controlled execution instruction (`docs/implementation/BOMI APP HUB/` authorization input, 2 January 2027)
**Programme:** BOMI App Hub and BOMI Moments (WP01–WP05)
**Current status:** WP01, WP02, WP03, WP04 and WP05 **ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED** (2 January 2027). **Overall local programme status: COMPLETE — LOCAL IMPLEMENTATION AND VERIFICATION PASSED.** **Final production classification: NOT PRODUCTION READY — NO-GO** pending mandatory hosted verification gates (see WP05 report §12 / production release plan §8). Local implementation scope is frozen; no further implementation work package is authorised.

## Work-package status

| WP | Scope | Status | Evidence |
|---|---|---|---|
| WP01 | Application catalogue, versions, business installations, typed/versioned configuration, lifecycle, permissions, audit, App Hub management UI | **ACCEPTED — LOCAL FOUNDATION ACCEPTANCE (2 January 2027)** | `BOMI-APP-HUB-WP01-ACCEPTANCE-REPORT-001.md`; migration `0099`, functions `010`, policy `040`; disposable suite 5/5; full Jest 683 passed |
| WP02 | Storefront-backed channels, channel capabilities, placements, publication lifecycle, deployment API, D Sams adapter contract | **ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED (2 January 2027)** | `BOMI-APP-HUB-WP02-ACCEPTANCE-REPORT-001.md`; migration `0100`, functions `011`, policy `041`; disposable suite 6/6; storefront regression 149/149; D Sams adapter local commit `2c59397` |
| WP03 | BOMI Moments events, guest upload authorization, QR, guest upload experience, private R2 media, processing, moderation, galleries | **ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED (2 January 2027)** | `BOMI-APP-HUB-WP03-ACCEPTANCE-REPORT-001.md`; migration `0101`, functions `012`, policy `042`; disposable suite 5/5; full Jest 689+ passed; storefront 149/149; D Sams regression 90/90 |
| WP04 | D Sams events/event/upload/gallery pages, BFF, placement-controlled navigation/rendering | **ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED (2 January 2027)** | `BOMI-APP-HUB-WP04-ACCEPTANCE-REPORT-001.md`; migration `0102`, functions `013` (local only); BOMI disposable suite 5/5, WP03/WP02/WP01 regressions pass, storefront 149/149, full Jest 150 suites/690 tests; D Sams local commit `a39b048`; D Sams tests 94/94, checkout 7/7, typecheck/build pass, integration script 11/11 |
| WP05 | Sharing, downloads, consent/privacy, removal requests, retention/deletion, monitoring, security review, runbooks, final verification | **ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED (2 January 2027)** | `BOMI-APP-HUB-WP05-ACCEPTANCE-REPORT-001.md`, `BOMI-APP-HUB-SECURITY-PRIVACY-REVIEW-001.md`, `BOMI-APP-HUB-OPERATIONAL-RUNBOOK-001.md`, `BOMI-APP-HUB-PRODUCTION-RELEASE-PLAN-001.md`; migration `0103`, functions `014`, policy `043` (local only); WP05 disposable 5/5; full Jest 153 suites/696 tests; storefront 149/149; D Sams regression 94/94 + integration 11/11 + checkout 7/7; BOMI web governance browser 3/3; final production classification NO-GO pending hosted verification gates |

## Protected operations

Not performed: hosted migrations, production data modification, production credentials/secrets, new paid services, live external providers, production deployment, D Sams repository push/merge/deploy, public website publication, enabling live customer uploads, hosted R2/CORS changes, hosted retention scheduler activation, source-code push/merge, or real guest/celebrant invitations. These remain subject to separate explicit owner authorisation for the hosted verification/release exercise.

## Platform residuals

R9 (bounded open platform residual), `authority_limits` non-enforcement, hosted worker/queue verification, monitoring exporter, hosted R2 upload/CORS/deletion evidence and combined hosted/live BOMI↔D Sams verification remain open or outstanding. WP05 implemented the Moments retention worker/CLI, safe structured observability and operational summary locally; none of the hosted residuals is closed or claimed resolved.

## Next step

Local implementation programme closed. Await separate explicit owner authorisation for controlled hosted verification per `BOMI-APP-HUB-PRODUCTION-RELEASE-PLAN-001.md`; hosted release-verification gates (WP05 report §12 / production release plan §8) required before any production GO.

**Test-stability observation:** one WP02 disposable audit-ordering assertion failed once due to same-timestamp audit row ordering and passed 6/6 on immediate rerun. Recorded without reopening WP02; no code or test change was made.
