# BOMI Storefront Commerce — governance package 001 (registered)

**Status:** SC-FND/SC-REG/SC-CAT/SC-DEL/SC-ORD **OWNER-ACCEPTED — LOCAL IMPLEMENTATION**; SC-INT-PRE-01 **OWNER-ACCEPTED — IMPLEMENTED AND VERIFIED STAGING SCOPE (FINAL DEPLOYED COMMIT `5fee48c24429a33deccfd25f586da6aba70c3b06`)**; separate defect `SC-DEF-001` open; SC-NOT proposal submitted for owner review only; hosted migrations 0030–0035 applied/verified staging; production launch/payments/notifications/real customer commerce not performed
**Date:** 14 December 2026; reconciled 16 December 2026
**Workstream identifier:** G — **Storefront Commerce**  
**Identifier:** Workstream G  
**Implementation authority:** Local engineering granted 14 December 2026; hosted staging deployment separately authorised 14 December 2026; production launch not performed

This is the consolidated entry point for the registered **Workstream G — Storefront Commerce**. Detailed content is in the companion documents in this folder.

---

> **Implementation addendum (14 December 2026):** Phase 1 engineering was authorised on 14 December 2026 and completed locally with disposable verification. See `BOMI-STOREFRONT-COMMERCE-PHASE-1-IMPLEMENTATION-001.md`. Hosted migrations, deployment, live commerce, payments and D Sams changes were not performed.

## 1. What was inspected

- P00–P21 phase register and the no-P22 rule.
- STEP-01–16 completion roadmap and A–G consolidated execution plan (G registered separately).
- Implementation register, approval register, deferred-scope register and migration register.
- Universal Core architecture, RLS/auth, permissions, finance, inventory, F&B, workflow and evidence.
- D Sams frontend and the Storefront Integration Architecture Assessment.
- Monnify/Moniepoint public payment documentation.
- Existing D Sams/F&B/customer/order gaps.

## 2. Registered workstream structure

A reusable **Workstream G — Storefront Commerce**, separate from Milestone 6 and D Sams internal operational readiness.

It owns:

- storefront registry and service authentication;
- commerce catalogue, media, pricing, publication and authority;
- Nigerian geography/delivery configuration;
- guest/optional registered customers and consent;
- quote/order/idempotency/status/secure tracking;
- BOMI operational order integration;
- payment-provider abstraction and Monnify adapter;
- notifications;
- shared template and custom frontend contracts.

It does not own:

- tenancy, permissions, RLS, audit, finance, inventory, workflow or F&B operations;
- D Sams brand/UI or internal BOMI workspace;
- accepted packages, RLS residuals or deferred P09/P10/P11 scope.

## 3. Relationship to existing workstreams

| Existing                      | Relationship                                                  |
| ----------------------------- | ------------------------------------------------------------- |
| A Platform integrity/security | Prerequisite for service auth/RLS claims                      |
| B Infrastructure/ops          | Staging, media, queues, observability, backup                 |
| C Core management ops         | Design system, permission UI, internal PWA                    |
| D Industry ops                | F&B/kitchen/production operational source                     |
| E Intelligence/offline        | Not a dependency for initial commerce                         |
| F Pilot/production            | D Sams internal gate; separate customer-commerce go-live gate |
| M6                            | Internal D Sams readiness; not Storefront Commerce            |
| P00–P21                       | No P22; align to P04/P11/P18/P20/P21                          |
| STEP-01–16                    | No STEP assigned; owner decides placement                     |

## 4. Package labels

| Label  | Package                                                    | Depends on                        |
| ------ | ---------------------------------------------------------- | --------------------------------- |
| SC-FND | Commerce Foundation and Contracts (Phase 1)                | Phase 1 approval                  |
| SC-REG | Storefront Registry and Service Authentication             | SC-FND                            |
| SC-CAT | Catalogue, Media, Pricing, Publication and Authority       | SC-FND, SC-REG                    |
| SC-DEL | Geography, Delivery and Collection Configuration           | SC-FND, SC-REG                    |
| SC-CUS | Customer Identity, Consent and Accounts                    | SC-FND, SC-REG; order for history |
| SC-ORD | Quote, Order, Idempotency, Tracking and BOMI Operations    | SC-FND–SC-CUS                     |
| SC-PAY | Payment Provider Abstraction, Monnify and Reconciliation   | SC-ORD                            |
| SC-NOT | Notifications                                              | SC-ORD                            |
| SC-INT | Shared Storefront Template and Custom Frontend Integration | SC-FND–SC-NOT                     |

SC-CAT/SC-DEL/SC-CUS can be designed in parallel after contract lock. SC-PAY/SC-NOT can run in parallel after SC-ORD. SC-INT is last.

## 5. Phase 1 scope

**Approved Phase 1 — Storefront Commerce Contract and Core Foundation** establishes design/contract artefacts for:

- storefront registry/service-auth contracts;
- catalogue/pricing/media/variant/publication schema;
- fine-grained commerce permissions in existing authority architecture;
- Nigeria geography/delivery schema;
- guest/optional customer/consent/policy model;
- quote/order/event/token/idempotency contract;
- public API/error taxonomy;
- rate-limit, audit and public-media design;
- threat model and acceptance matrix.

It does **not** implement live catalogue, orders, payments, notifications or shared template.

## 6. Governance outcome

- **Workstream G — Storefront Commerce** is formally registered.
- Package labels use the SC-FND…SC-INT mnemonic set; no `BOMI-IMPL` or STEP number. Local migration files 0030/004/027 are prepared; none hosted.
- Phase 1 was approved as design/contract only and then authorised for local implementation on 14 December 2026.
- The authoritative register entries are recorded in the implementation/approval/roadmap/deferred/migration records.
- Existing registers, milestones, accepted packages, deferred items and residuals remain unchanged.
- Phase 1 implementation was authorised on 14 December 2026 and completed locally; hosted application/deployment requires separate authorisation.

## 7. Acceptance and release

- L0 design → L1 local → L2 contract/integration → L3 staging → L4 production → L5 owner acceptance.
- A package is not complete because code/tests exist.
- Cross-tenant, cross-storefront, customer/operator, price/fee/slot tamper, idempotency, guest token, audit/consent, payment webhook/reconciliation and regression tests are mandatory.
- D Sams remains demo until a separate customer-commerce go-live gate and owner acceptance.

## 8. Risks and gaps

- F&B catalogue has no price/media/variants/publication.
- F&B service orders are not customer orders.
- No customer model, consent model or customer request runner.
- No public commerce API/service auth/rate limiting.
- No Nigerian delivery configuration.
- Private R2 evidence is not public media.
- No payment abstraction; Monnify constraints/fees/refund eligibility unconfirmed.
- D Sams is a nested untracked Git repository with local credential-looking comments.
- Workstream A/B residual/staging dependencies remain.
- `inventory_items` SKU mismatch and other source-level gaps must be resolved by owning workstreams.

## 9. Files created

All files are under `docs/implementation/storefront-commerce/`:

- `README.md`
- `BOMI-STOREFRONT-COMMERCE-WORKSTREAM-CHARTER-001.md`
- `BOMI-STOREFRONT-COMMERCE-SCOPE-AND-BOUNDARIES-001.md`
- `BOMI-STOREFRONT-COMMERCE-PACKAGE-BREAKDOWN-001.md`
- `BOMI-STOREFRONT-COMMERCE-PHASE-1-SCOPE-001.md`
- `BOMI-STOREFRONT-COMMERCE-ACCEPTANCE-MATRIX-001.md`
- `BOMI-STOREFRONT-COMMERCE-GOVERNANCE-AND-DECISIONS-001.md`
- `BOMI-STOREFRONT-COMMERCE-RISKS-CONFLICTS-GAPS-001.md`
- `BOMI-STOREFRONT-COMMERCE-OWNER-SUMMARY-001.md`
- `BOMI-STOREFRONT-COMMERCE-GOVERNANCE-PACKAGE-001.md` (this file)
- `BOMI-WORKSTREAM-G-REGISTRATION-AND-PHASE-1-APPROVAL-001.md` (authoritative registration record)

No application code, migration, SQL, environment, account, deployment or Git commit was created.

## 10. Registration outcome

Workstream G is registered and Phase 1 was approved as design/contract only and then authorised for local implementation on 14 December 2026.

No further governance decision is required for routine Phase 1 technical details. A separate owner authorisation is required before Phase 1 engineering implementation, migrations, hosted changes, deployment or payment/provider work.

## 11. Reconciliation addendum (16 December 2026)

Historical §§1–10 describe the 14 December 2026 registration/Phase 1 stage and are preserved. Current status: SC-REG/SC-CAT/SC-DEL/SC-ORD are owner-accepted local implementations; SC-INT-PRE-01 owner acceptance is reconciled to the implemented and verified hosted staging scope at final deployed commit `5fee48c24429a33deccfd25f586da6aba70c3b06` (migration 0035 applied/security-verified on hosted staging 15 December 2026 — do not reapply; hosted media 13/13, delivery 7/7, browser 17/17, security regression 7/7; final local Jest 77/344, 397 total; Render healthy/246 OpenAPI paths, deployment ID not independently retrieved; Vercel `dpl_NCfWkkuxXnqok1zcMNDRwvQmHKSy` READY). Acceptance is limited to that scope and does not imply production readiness or full commerce activation; retained limitations remain open (positive collection with active point not hosted-tested; delivery-disabled negative not hosted-tested; hosted timeout/503 injection not performed; maintenance login/`DATABASE_URL_MAINTENANCE` unconfigured and scheduled cleanup inactive; broad hosted R2 inventory/legacy remediation not performed; Render deployment ID not independently retrieved; synthetic fixture 1 coverage area/7 active slots, 2 open synthetic quotes and 12 withdrawn synthetic media retained; no hosted order/payment/notification journey). Separate defect `SC-DEF-001` (missing storefront returns HTTP 200 instead of 404; root `apps/web/src/app/loading.tsx` streaming boundary) is open and must be resolved before any production-ready declaration; it does not reopen SC-INT-PRE-01 (`BOMI-STOREFRONT-COMMERCE-DEFECT-001-MISSING-STOREFRONT-HTTP-404.md`). SC-NOT architecture and implementation proposal submitted for owner review only (`BOMI-STOREFRONT-COMMERCE-SC-NOT-ARCHITECTURE-AND-IMPLEMENTATION-PROPOSAL-002.md`); no SC-NOT implementation, migration, provider activation, secrets, real messages or provider costs authorised; OD-27 and related decisions remain open.
