# BOMI Storefront Commerce — registered governance package

**Status:** SC-FND/SC-REG/SC-CAT/SC-DEL/SC-ORD/SC-INT-PRE-01 **OWNER-ACCEPTED — LOCAL IMPLEMENTATION**; owner-approved Nigerian geography imported to hosted staging; complete hosted public customer journey **not verified**; SC-INT-PRE-01 local acceptance recorded 15 December 2026 and migration 0035 applied/security-verified on hosted staging 15 December 2026 (application deployment and hosted staging integration fixes pending separate approval); infrastructure setup and user guides added 15 December 2026 (documentation only, infrastructure not configured by docs)
**Date:** 14 December 2026; SC-ORD acceptance, geography import and documentation guides recorded 15 December 2026
**Workstream:** G — Storefront Commerce  
**Phase 1:** Implemented and accepted locally; hosted staging deployment separately authorised 14 December 2026
**Implementation authority:** Local engineering granted 14 December 2026. Hosted staging deployment separately authorised after bounded acceptance review; production launch, payments, notifications and live customer commerce remain separately gated.

> **Implementation addendum (14 December 2026):** Phase 1 engineering was authorised on 14 December 2026 and completed locally with disposable verification. See `BOMI-STOREFRONT-COMMERCE-PHASE-1-IMPLEMENTATION-001.md`. Hosted migrations, deployment, live commerce, payments and D Sams changes were not performed.

## Purpose of this folder

This folder contains the registered definition of the reusable **Workstream G — Storefront Commerce** capability. Phase 1 was approved as design/contract only and then authorised for local implementation on 14 December 2026.

It does not change the permanent P00–P21 baseline, the STEP-01–16 roadmap, the A–F workstream scopes, accepted implementation packages, deferred-scope records or acceptance residuals. Workstream G is added as a separate track with no STEP number. Local migration/functions/policies `0030`/`004`/`027` were added and disposable-verified; no hosted migration was applied.

## Documents

| Document                                                     | Purpose                                                                                           |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `BOMI-STOREFRONT-COMMERCE-WORKSTREAM-CHARTER-001.md`         | Formal charter: purpose, outcomes, principles, ownership and relationship to BOMI                 |
| `BOMI-STOREFRONT-COMMERCE-SCOPE-AND-BOUNDARIES-001.md`       | What is in and out of scope; boundaries with Universal Core, F&B, D Sams and existing workstreams |
| `BOMI-STOREFRONT-COMMERCE-PACKAGE-BREAKDOWN-001.md`          | Registered package structure (SC-*), dependencies, sequencing and parallelisation                 |
| `BOMI-STOREFRONT-COMMERCE-PHASE-1-SCOPE-001.md`              | Detailed Phase 1 foundation package; implemented locally, hosted not applied                      |
| `BOMI-STOREFRONT-COMMERCE-ACCEPTANCE-MATRIX-001.md`          | Acceptance criteria, evidence levels and release gates                                            |
| `BOMI-STOREFRONT-COMMERCE-GOVERNANCE-AND-DECISIONS-001.md`   | Applied governance register entries and owner-decision register                                   |
| `BOMI-STOREFRONT-COMMERCE-RISKS-CONFLICTS-GAPS-001.md`       | Risks, architectural conflicts and gaps discovered in the repository                              |
| `BOMI-STOREFRONT-COMMERCE-OWNER-SUMMARY-001.md`              | One-page owner decision summary                                                                   |
| `BOMI-STOREFRONT-COMMERCE-GOVERNANCE-PACKAGE-001.md`         | Consolidated governance package entry point                                                       |
| `BOMI-WORKSTREAM-G-REGISTRATION-AND-PHASE-1-APPROVAL-001.md` | Authoritative registration and Phase 1 approval record                                            |
| `BOMI-STOREFRONT-COMMERCE-PHASE-1-IMPLEMENTATION-001.md`     | Phase 1 local implementation, schema, API, security and verification evidence                     |
| `BOMI-STOREFRONT-COMMERCE-ACCEPTANCE-REPORT-001.md`          | Bounded acceptance review evidence, owner acceptance status and remaining limitations              |
| `BOMI-STOREFRONT-COMMERCE-STAGING-DEPLOYMENT-REPORT-001.md`  | Hosted staging migration/deploy status, live checks, blocked owner env action and SC-ORD readiness |
| `BOMI-STOREFRONT-COMMERCE-SC-ORD-IMPLEMENTATION-001.md`       | SC-ORD operator order workspace, lifecycle, concurrency, tracking security and verification        |
| `BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-SOURCE-ASSESSMENT-001.md` | Nigerian geography source/licence assessment and owner recommendation (approved 15 December 2026)     |
| `BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-IMPORT-001.md`            | Approved geography import evidence, provenance, coverage, exceptions and verification                 |
| `geography/BOMI-STOREFRONT-COMMERCE-GEOGRAPHY-IMPORT-001.json`| Machine-readable import report including withheld duplicate-name groups                              |
| `BOMI-STOREFRONT-COMMERCE-STAGING-INFRASTRUCTURE-SETUP-001.md`| Owner-facing Render/R2/Vercel setup runbook, verification commands and ordered owner checklist       |
| `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-OWNER-ACCEPTANCE-001.md` | Owner local-acceptance record for SC-INT-PRE-01 (local scope only; hosted verification separate) |
| `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-FINAL-SECURITY-REVIEW-001.md` | Migration 0035 security design, ACL reconciliation, maintenance-role verification and residual risks |
| `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-HOSTED-STAGING-VERIFICATION-001.md` | Hosted staging migration/verification evidence (created after separately authorised execution) |
| `BOMI-STOREFRONT-ADMIN-OPERATIONS-GUIDE-001.md`               | Administrator guide: permissions, storefront setup, catalogue, delivery, policies, orders, credentials |
| `BOMI-BUSINESS-STOREFRONT-USER-GUIDE-001.md`                   | Plain-English business owner/representative workflow with actual application screenshots             |

## D Sams application boundary

`DSams Oven & Table/` is an independent frontend application inside the BOMI repository root for workspace convenience only. It is not a BOMI module, not part of `apps/web`, not an operator PWA component and not an implementation of Storefront Commerce. It integrates through the Storefront Commerce API using a server-side BFF and narrowly scoped storefront credentials; no operator token, service-role key, database credential or storefront secret reaches browser code.

## Existing authoritative records preserved

- `docs/implementation/phase-register.md` — P00–P21; P22 must not be created.
- `docs/architecture/BOMI-COMPLETION-ROADMAP-001.md` — STEP-01–16.
- `docs/architecture/BOMI-CONSOLIDATED-EXECUTION-PLAN-001.md` — Workstreams A–G (G registered separately).
- `docs/implementation/implementation-register.md` — accepted implementation packages and execution pointer.
- `docs/implementation/approval-register.md` — owner approvals.
- `docs/implementation/deferred-scope-register.md` — deferred capabilities, residuals, owner gates and deployment gates.
- `docs/implementation/BOMI-MIGRATION-REGISTER-001.md` — applied/prepared migrations.

## Registration status

- **Workstream G — Storefront Commerce** is registered.
- **SC-FND Phase 1** is owner-accepted as a local foundation; **SC-REG**, **SC-CAT**, **SC-DEL**, **SC-ORD** and **SC-INT-PRE-01** are **OWNER-ACCEPTED — LOCAL IMPLEMENTATION**. Hosted staging deployment was separately authorised on 14 December 2026; migration 0035/staging verification separately authorised on 15 December 2026.
- Phase 1 and the accepted storefront packages were implemented and verified locally; hosted staging migrations, operator API writes, SC-ORD operator endpoints and web sample/not-configured surfaces were verified in the deployment report. Owner-approved geography was imported to staging (`0034`/`030`; 37 states, 774 LGAs, 7,449 Ebonyi communities). Live signed public storefront verification remains blocked on unavailable owner Render/Vercel/R2 configuration; neither staging deployment nor local acceptance implies production launch or live commerce.
- No `BOMI-IMPL-*` or STEP number is assigned. Local migration files 0030/004/027, 0031/005/028, 0032/029, 0033 and 0034/030 are accepted/applied as recorded in `BOMI-MIGRATION-REGISTER-001.md`.
- No P22 is created.
- No existing package, milestone, acceptance or residual is reclassified.
- D Sams remains a separate demonstration frontend; Milestone 6 and Workstream F are unchanged.
