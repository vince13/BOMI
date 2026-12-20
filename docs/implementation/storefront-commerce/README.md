# BOMI Storefront Commerce — registered governance package

**Status:** SC-FND/SC-REG/SC-CAT/SC-DEL/SC-ORD **OWNER-ACCEPTED — LOCAL IMPLEMENTATION**; SC-INT-PRE-01 **OWNER-ACCEPTED — IMPLEMENTED AND VERIFIED STAGING SCOPE (FINAL DEPLOYED COMMIT `5fee48c24429a33deccfd25f586da6aba70c3b06`)**; **SC-NOT OWNER-ACCEPTED — H1–H4 LOCAL + H5b HOSTED STAGING (MOCK-ONLY)** — `BOMI-STOREFRONT-COMMERCE-SC-NOT-OWNER-ACCEPTANCE-001.md`, `BOMI-STOREFRONT-COMMERCE-SC-NOT-H5B-FINAL-ACCEPTANCE-001.md`; migrations `0036`/`006`/`031` on staging; **H6 / real providers / external messages / production / payment notifications not authorised**; owner-approved Nigerian geography on hosted staging; migration 0035 verified 15 December 2026 (do not reapply); **`SC-DEF-001` CLOSED** (local + hosted Vercel verified); complete hosted public order/payment customer journey **not verified**
**Date:** 14 December 2026; SC-ORD acceptance, geography import, documentation guides and SC-INT-PRE-01 local acceptance recorded 15 December 2026; SC-INT-PRE-01 staging acceptance reconciliation, defect tracking and SC-NOT proposal recorded 16 December 2026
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
| `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-OWNER-ACCEPTANCE-001.md` | Owner acceptance record for SC-INT-PRE-01, reconciled to implemented and verified staging scope at final commit `5fee48c` (retained limitations and defect boundary explicit) |
| `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-FINAL-SECURITY-REVIEW-001.md` | Migration 0035 security design, ACL reconciliation, maintenance-role verification and residual risks |
| `BOMI-STOREFRONT-COMMERCE-SC-INT-PRE-01-HOSTED-STAGING-VERIFICATION-001.md` | Hosted staging migration 0035/security evidence and final deployed verification at `5fee48c` (historical pre-deployment stage preserved) |
| `BOMI-EXISTING-WEBSITE-CONNECTION-GUIDE-001.md` | Reusable existing-website connection guide; D Sams is the first pilot |
| `BOMI-DSAMS-TRANSITION-AND-IMAGE-HANDLING-001.md` | D Sams URL, cart, image and connected-mode transition behaviour |
| `BOMI-STOREFRONT-COMMERCE-SC-INT-EXISTING-WEBSITE-IMPLEMENTATION-001.md` | Local implementation record; owner acceptance and hosted connection remain outstanding |
| `BOMI-STOREFRONT-COMMERCE-DEFECT-001-MISSING-STOREFRONT-HTTP-404.md` | `SC-DEF-001` closure record (`58790f6`) |
| `BOMI-STOREFRONT-COMMERCE-SC-DEF-001-HOSTED-VERIFICATION-001.md` | Hosted Vercel 404/200 verification (16 Dec 2026) |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-REGRESSION-AND-ASSESSMENT-REPORT-001.md` | Focused staging regression + SC-PAY assessment summary (16 Dec 2026) |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-ENGINEERING-ASSESSMENT-001.md` | SC-PAY implementation-ready engineering assessment |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP1-IMPLEMENTATION-001.md` | SC-PAY WP1 foundation (0037/0038/007/032; disposable verified) |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-PROVIDER-STRATEGY-AND-WP1-COMPATIBILITY-001.md` | Moniepoint-first provider strategy + WP1 compatibility review |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP1-MULTI-PROVIDER-CONFIG-001.md` | Multi-provider storefront config amendment (0039; local disposable 37/37) |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP1-HOSTED-STAGING-VERIFICATION-001.md` | SC-PAY WP1 + `0040` hosted staging apply + postflight (17 Dec 2026) |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP2-IMPLEMENTATION-001.md` | SC-PAY WP2 payment APIs, adapters, webhooks (local mock-only) |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP3-IMPLEMENTATION-001.md` | SC-PAY WP3 provider readiness (contracts, verification, mock-only tests; providers not activated) |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-PROVIDER-CAPABILITY-MATRIX-001.md` | Moniepoint + Paystack evidence-backed capability matrix |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP4-IMPLEMENTATION-001.md` | SC-PAY WP4 activation readiness (Paystack signatures + gated outbound; Moniepoint fail-closed) |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-PROVIDER-ONBOARDING-GUIDE-001.md` | Operator onboarding checklist |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-HOSTED-ACTIVATION-PACKAGE-001.md` | Owner approval package for hosted/provider activation |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-REFUND-RECONCILIATION-MATRIX-001.md` | Refund/reconciliation capability matrix |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP5-IMPLEMENTATION-001.md` | WP5 Paystack sandbox validation prepared (no external execution) |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-PAYSTACK-SANDBOX-GUIDE-001.md` | Paystack sandbox operator setup |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-PAYSTACK-SANDBOX-STAGING-TEST-PLAN-001.md` | Controlled staging test steps (not executed in WP5) |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-PAYSTACK-SANDBOX-AUTHORIZATION-PROPOSAL-001.md` | Owner approval checklist for staging sandbox |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-PAYSTACK-INIT-IDEMPOTENCY-RUNBOOK-001.md` | Initialize idempotency and retry recovery |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP6-IMPLEMENTATION-001.md` | WP6 owner-ready sandbox authorization package |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP6-TECHNICAL-PREFLIGHT-001.md` | Local technical preflight (mock-only) |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP6-TEST-REPORT-001.md` | WP6 regression test report |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP6-ROLLBACK-CLEANUP-CHECKLIST-001.md` | Post-sandbox rollback and cleanup |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP7-IMPLEMENTATION-001.md` | WP7 package index — execution **paused at Gate A** |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP7-EXECUTION-RUN-LOG-001.md` | **Authoritative** WP7 execution state, gates A/B/C, resumption |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-MULTI-PROVIDER-ARCHITECTURE-PACKAGE-001.md` | **Owner review** — business-owned multi-provider architecture (Dec 2026) |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-ARCH-DECISION-PROPOSAL-002.md` | ADP: merchant connections, adapter boundaries |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-MERCHANT-CONNECTION-MODEL-001.md` | Connection entities, lifecycle, webhook association |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-CREDENTIAL-SECURITY-DESIGN-001.md` | Encrypted per-business secrets |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-PROVIDER-CONTRACT-AND-ADAPTER-BOUNDARIES-001.md` | Neutral payment domain vs adapters |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-PROVIDER-CAPABILITY-MATRIX-002.md` | Capability-aware checkout matrix |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-PROVIDER-GAP-ASSESSMENT-002.md` | Paystack & Moniepoint gaps |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-OD-PAY-01-PROPOSAL-001.md` | Payment vs fulfilment policy (proposed) |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-AUDIT-FINDINGS-REGISTER-002.md` | Revised PAY-AUDIT findings |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-INT-01-SCOPE-REVISION-002.md` | Provider-neutral INT-01 package |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-ROADMAP-MULTI-PROVIDER-001.md` | Phased roadmap; WP7 not prerequisite for INT-01 |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-MIGRATION-IMPACT-ASSESSMENT-001.md` | Proposed 0043+ migrations |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-OWNER-APPROVAL-RECORD-001.md` | **Owner approvals** — OD-PAY-01 through OD-INT-01 (Dec 2026) |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-OWNER-SIGNOFF-PACK-001.md` | Sign-off pack (decision sheets) |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-R3-R4-HOSTED-STAGING-EXECUTION-001.md` | **R3-H / R4-H / W1 / W2** hosted staging execution evidence (18 Dec 2026) |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-GATE-D-W3-READINESS-PACKAGE-001.md` | Post–W2 Gate D & W3 readiness (Gate D **PASS**; W3 deferred) |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-CONTROLLED-DEFERRAL-001.md` | **SC-PAY controlled deferral** — provider activation frozen; resumption checklist |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-INT01-HOSTED-ACTIVATION-OWNER-DECISION-RECORD-002.md` | INT-01 hosted activation gates R3-H, R4-H, D, W1–W3 |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-OWNER-DECISION-REGISTER-ARCH-001.md` | ACCEPTED vs SIGN-OFF decisions |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-WEBHOOK-ROUTING-DESIGN-001.md` | Webhook → connection resolution |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-WP7-PRE-EXECUTION-CHECKLIST-001.md` | WP7 technical pre-execution confirmation |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-PAYSTACK-SANDBOX-EXECUTION-RUNBOOK-001.md` | Post-approval staging execution steps |
| `BOMI-STOREFRONT-COMMERCE-SC-PAY-PAYSTACK-SANDBOX-EVIDENCE-001.md` | Sandbox evidence capture plan |
| `BOMI-STOREFRONT-COMMERCE-SC-NOT-ARCHITECTURE-AND-IMPLEMENTATION-PROPOSAL-002.md` | SC-NOT (planning label H) architecture proposal (revision 001 preserved); engineering decisions in §16 |
| `BOMI-STOREFRONT-COMMERCE-SC-NOT-H5-HOSTED-STAGING-VERIFICATION-001.md` | H5 staging migration apply + postflight (16 Dec 2026) |
| `BOMI-STOREFRONT-COMMERCE-SC-NOT-H5B-FINAL-ACCEPTANCE-001.md` | H5b final hosted acceptance — grants, API, Vercel opt-out, PWA, SSL, mock-only (16 Dec 2026) |
| `BOMI-STOREFRONT-COMMERCE-SC-NOT-OWNER-ACCEPTANCE-001.md` | SC-NOT owner acceptance — LOCAL H1–H4 mock-only (16 Dec 2026) |
| `BOMI-STOREFRONT-COMMERCE-SC-NOT-VERIFICATION-CLOSURE-001.md` | Engineering verification closure (10/10 Playwright + component 3/3) |
| `BOMI-STOREFRONT-COMMERCE-SC-NOT-IMPLEMENTATION-001.md` | SC-NOT H1–H4 implementation report; **not hosted-applied** |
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
- **SC-FND Phase 1** is owner-accepted as a local foundation; **SC-REG**, **SC-CAT**, **SC-DEL**, **SC-ORD** are **OWNER-ACCEPTED — LOCAL IMPLEMENTATION**; **SC-INT-PRE-01** is **OWNER-ACCEPTED — IMPLEMENTED AND VERIFIED STAGING SCOPE (FINAL DEPLOYED COMMIT `5fee48c24429a33deccfd25f586da6aba70c3b06`)**. Hosted staging deployment was separately authorised on 14 December 2026; migration 0035/staging verification separately authorised on 15 December 2026 and final staging deployment/verification recorded at `5fee48c`.
- Phase 1 and the accepted storefront packages were implemented and verified locally; hosted staging migrations, operator API writes, SC-ORD operator endpoints, web sample/not-configured surfaces, final SC-INT-PRE-01 media quarantine lifecycle (13/13), delivery availability (7/7), responsive browser checks (17/17) and security regression (7/7) were verified. Owner-approved geography was imported to staging (`0034`/`030`; 37 states, 774 LGAs, 7,449 Ebonyi communities). SC-INT-PRE-01 acceptance remains subject to explicit retained limitations (positive collection/delivery-disabled/timeout hosted tests not performed; maintenance login/cleanup inactive; hosted R2 remediation not performed; Render deployment ID not independently retrieved; synthetic fixture/2 open quotes/12 withdrawn media retained; no hosted order/payment/notification journey). **`SC-DEF-001`** is **closed** (local + hosted Vercel HTTP 404/200 at `58790f6`; evidence in hosted verification record); **production-ready declaration** still requires other open gates and does not reopen SC-INT-PRE-01. Neither staging acceptance nor local acceptance implies production launch, full commerce activation or a complete hosted order/payment customer journey.
- **SC-NOT** migrations `0036`/`006`/`031` are **applied on hosted staging** (H5, 16 Dec 2026). **H5b** is **owner-accepted** for existing BOMI staging with mock-only delivery (16 Dec 2026); preserve current staging configuration. **H6** (providers, real messages, production, payment notifications) remains a **separate** owner gate. `DSams Oven & Table/` and `zList` stay outside storefront staging/commits unless separately authorised.
- No `BOMI-IMPL-*` or STEP number is assigned. Local migration files 0030/004/027, 0031/005/028, 0032/029, 0033 and 0034/030 are accepted/applied as recorded in `BOMI-MIGRATION-REGISTER-001.md`.
- No P22 is created.
- No existing package, milestone, acceptance or residual is reclassified.
- D Sams remains a separate demonstration frontend; Milestone 6 and Workstream F are unchanged.
