# BOMI App Hub & BOMI Moments — Consolidated Programme Implementation Report 001

**Date:** 2 January 2027
**Authority:** Owner GO decision and controlled execution instruction (`docs/implementation/BOMI APP HUB/` authorization input, 2 January 2027)
**Programme:** BOMI App Hub and BOMI Moments (WP01–WP05)
**Current status:** WP01, WP02 and WP03 **ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED** (2 January 2027). WP04 implemented locally — awaiting owner acceptance. WP05 not started.

## Work-package status

| WP | Scope | Status | Evidence |
|---|---|---|---|
| WP01 | Application catalogue, versions, business installations, typed/versioned configuration, lifecycle, permissions, audit, App Hub management UI | **ACCEPTED — LOCAL FOUNDATION ACCEPTANCE (2 January 2027)** | `BOMI-APP-HUB-WP01-ACCEPTANCE-REPORT-001.md`; migration `0099`, functions `010`, policy `040`; disposable suite 5/5; full Jest 683 passed |
| WP02 | Storefront-backed channels, channel capabilities, placements, publication lifecycle, deployment API, D Sams adapter contract | **ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED (2 January 2027)** | `BOMI-APP-HUB-WP02-ACCEPTANCE-REPORT-001.md`; migration `0100`, functions `011`, policy `041`; disposable suite 6/6; storefront regression 149/149; D Sams adapter local commit `2c59397` |
| WP03 | BOMI Moments events, guest upload authorization, QR, guest upload experience, private R2 media, processing, moderation, galleries | **ACCEPTED — LOCAL IMPLEMENTATION AND VERIFICATION PASSED (2 January 2027)** | `BOMI-APP-HUB-WP03-ACCEPTANCE-REPORT-001.md`; migration `0101`, functions `012`, policy `042`; disposable suite 5/5; full Jest 689+ passed; storefront 149/149; D Sams regression 90/90 |
| WP04 | D Sams events/event/upload/gallery pages, BFF, placement-controlled navigation/rendering | **Implemented locally — awaiting owner acceptance** | `BOMI-APP-HUB-WP04-ACCEPTANCE-REPORT-001.md`; migration `0102`, functions `013` (local only); BOMI disposable suite 5/5, WP03/WP02/WP01 regressions pass, storefront 149/149, full Jest 150 suites/690 tests; D Sams local commit `a39b048`; D Sams tests 94/94, checkout 7/7, typecheck/build pass, integration script 11/11 |
| WP05 | Sharing, downloads, consent/privacy, removal requests, retention/deletion, monitoring, security review, runbooks, final verification | Not started | — |

## Protected operations

Not performed: hosted migrations, production data modification, production credentials/secrets, new paid services, live external providers, production deployment, D Sams repository push/merge/deploy, public website publication, enabling live customer uploads.

## Platform residuals

R9, `authority_limits` non-enforcement, hosted worker/queue verification, monitoring exporter, R2 retention evidence and other previously recorded residuals remain unchanged and open. They are not closed by this programme.

## Next step

Owner review and acceptance decision for WP04. WP05 starts only after the WP04 acceptance gate is passed.
