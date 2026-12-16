# BOMI Storefront Commerce — governance and owner-decision register (registered)

**Status:** SC-FND/SC-REG/SC-CAT/SC-DEL/SC-ORD local implementations accepted; SC-INT-PRE-01 **OWNER-ACCEPTED — IMPLEMENTED AND VERIFIED STAGING SCOPE at final commit `5fee48c24429a33deccfd25f586da6aba70c3b06`**; separate defect `SC-DEF-001` open; SC-NOT proposal submitted for owner review only; hosted migrations 0030–0035 applied/verified staging; production launch/payments/notifications/real customer commerce not performed. Historical Phase 1 review stage noted below preserved.
**Date:** 14 December 2026; reconciled 16 December 2026
**Implementation authority:** Local engineering granted 14 December 2026; hosted staging deployment separately authorised 14 December 2026; production launch not performed

---

> **Implementation addendum (14 December 2026):** Phase 1 engineering was authorised on 14 December 2026 and completed locally with disposable verification. See `BOMI-STOREFRONT-COMMERCE-PHASE-1-IMPLEMENTATION-001.md`. Hosted migrations, deployment, live commerce, payments and D Sams changes were not performed at that stage.
>
> **Staging acceptance / defect / SC-NOT proposal addendum (16 December 2026):** SC-INT-PRE-01 owner acceptance is reconciled to the implemented and verified hosted staging scope at final deployed commit `5fee48c24429a33deccfd25f586da6aba70c3b06`; hosted migration 0035 applied/verified 15 December 2026 (do not reapply); separate defect `SC-DEF-001` (missing storefront HTTP 200 → 404) is open and must be resolved before any production-ready declaration; retained SC-INT limitations remain explicit and open (positive collection/delivery-disabled/hosted timeout tests not performed; maintenance login/`DATABASE_URL_MAINTENANCE` unconfigured and scheduled cleanup inactive; hosted R2 remediation not performed; Render deployment ID not independently retrieved; synthetic fixture/2 open quotes/12 withdrawn media retained; no hosted order/payment/notification journey; no production readiness/full commerce activation). **SC-NOT** architecture and implementation proposal submitted for owner review only (`BOMI-STOREFRONT-COMMERCE-SC-NOT-ARCHITECTURE-AND-IMPLEMENTATION-PROPOSAL-002.md`); OD-27 and related SC-NOT owner decisions remain open; no SC-NOT implementation, migration, provider activation, secrets, real messages or provider costs authorised. This addendum reconciles status only; historical governance rows below are preserved.

## 1. Governance status

| Item                                     | Status                                                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Workstream name                          | **Storefront Commerce**                                                                            |
| Workstream identifier                    | **G**                                                                                              |
| Programme/STEP/IMPL/migration identifier | **G only**; no STEP/IMPL number. Local migration files 0030/004/027 are prepared; none are hosted. |
| Formal registration                      | **Registered 14 December 2026**                                                                    |
| Phase 1                                  | **Implemented locally; hosted not applied**                                                        |
| Authority to implement                   | **Local engineering granted 14 Dec 2026; hosted staging deployment separately authorised 14 Dec 2026; production launch not performed**                         |
| Authority to create accounts/deploy      | **None**                                                                                           |

This document records the registration outcome and the remaining owner decisions. It is reconciled with the authoritative registers listed in §3.

## 2. Governance roles

| Role                     | Responsibility                                                      | Owner/assignment                   |
| ------------------------ | ------------------------------------------------------------------- | ---------------------------------- |
| Workstream owner         | Scope, delivery, acceptance coordination                            | **Owner to assign**                |
| Architecture owner       | Commerce contracts, tenancy, API/DB design                          | **Owner/technical lead to assign** |
| Security owner           | Service auth, RLS, customer identity, rate limits, payment security | **Owner to assign**                |
| Product/UX owner         | Storefront template, customer journeys, D Sams preservation         | **Owner to assign**                |
| Data protection owner    | Consent, retention, deletion, customer PII                          | **Owner/legal to assign**          |
| Finance/payment owner    | Fees, settlement, refunds, reconciliation                           | **Owner/finance to assign**        |
| D Sams integration owner | Custom frontend/BFF and first integration                           | **Owner to assign**                |
| Operations owner         | Order acceptance/SLA/status/kitchen/delivery                        | **Owner/ops to assign**            |

No names are invented here.

## 3. Authoritative register entries (applied 14 December 2026)

### 3.1 `docs/implementation/implementation-register.md`

**Applied:** Workstream G registration and Phase 1 approval note.

| Field                    | Content                                                                                   |
| ------------------------ | ----------------------------------------------------------------------------------------- |
| Name                     | Storefront Commerce                                                                       |
| Status                   | **Registered — Phase 1 implemented locally; hosted not applied**                          |
| Identifier               | **Workstream G**                                                                          |
| Scope document           | `docs/implementation/storefront-commerce/`                                                |
| First package            | Phase 1 — Storefront Commerce Contract and Core Foundation                                |
| Dependencies             | Universal Core, Workstream A/B, F&B/operations, finance, inventory/evidence as applicable |
| Relationship             | Separate from Milestone 6 and D Sams internal operational readiness                       |
| Implementation authority | **Local engineering granted 14 Dec 2026; hosted staging deployment separately authorised 14 Dec 2026; production launch not performed**                |

### 3.2 `docs/implementation/approval-register.md`

**Applied:** owner approval row for Workstream G registration and Phase 1 scope (governance/design), followed by local Phase 1 engineering and disposable verification.

### 3.3 `docs/architecture/BOMI-COMPLETION-ROADMAP-001.md`

**Applied:** Workstream G added to the workstream index with **no STEP assigned**; STEP-01–16 unchanged.

### 3.4 `docs/implementation/phase-register.md`

**Applied note:** P00–P21 remain the planning authority; Workstream G does not create P22 and does not alter phase numbering.

### 3.5 `docs/implementation/deferred-scope-register.md`

**Applied note:** Workstream G is registered, not a deferred-capability closure. Existing deferred items, R9, RES-1–8 and `authority_limits` remain unchanged.

### 3.6 `docs/implementation/BOMI-MIGRATION-REGISTER-001.md`

**Applied note:** Migrations 0030, functions 004 and policies 027 are prepared locally and disposable-verified; no hosted migration is applied or claimed.

### 3.7 Workstream map

Existing workstreams A–F remain unchanged. **Workstream G — Storefront Commerce** is registered separately, outside STEP-01–16, with no STEP/IMPL number. Local migration files 0030/004/027 are prepared and disposable-verified; none are hosted.

## 4. Registration outcome

The owner approved formal registration and Phase 1 on 14 December 2026.

- Workstream G is registered.
- Phase 1 was approved as design/contract only and then authorised for local implementation on 14 December 2026.
- Phase 1 implementation was authorised on 14 December 2026 and completed locally; hosted application/deployment requires separate authorisation.
- Role assignments remain owner decisions.
- No technical detail requires a separate approval; the approved Phase 1 scope covers routine Phase 1 technical decisions.

## 5. Owner decision register

| ID    | Decision                                                                              | Needed by                                       | Status                                          | Notes                                 |
| ----- | ------------------------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------- | ------------------------------------- |
| OD-01 | D Sams remains demonstration until commerce verified                                  | Already settled                                 | **Settled**                                     | No live orders/payments               |
| OD-02 | Guest checkout default                                                                | Phase 1 / SC-CUS / SC-ORD                       | **Settled**                                     | Guest token/order model               |
| OD-03 | Optional registered accounts                                                          | SC-CUS                                          | **Settled direction; enablement decision open** | Supabase signup currently disabled    |
| OD-04 | Consent/policy version/evidence                                                       | Phase 1 / SC-CUS                                | **Settled direction; legal policy open**        | No repeat acceptance per login        |
| OD-05 | Nigeria/Ebonyi delivery configuration                                                 | Phase 1 / SC-DEL                                | **Settled direction; staging geography imported; commercial rules open** | No frontend hardcode; 37 states/774 LGAs/7,449 Ebonyi communities staged |
| OD-06 | Product authority via existing permissions                                            | Phase 1 / SC-CAT                                | **Settled direction; codes/templates open**     | No parallel auth                      |
| OD-07 | Shared template + custom frontend                                                     | SC-INT                                          | **Settled direction; scope open**               | Same commerce core                    |
| OD-08 | Hybrid architecture; preserve D Sams                                                  | All                                             | **Settled**                                     | No apps/web merge                     |
| OD-09 | Investigate Monnify/Moniepoint                                                        | SC-PAY                                          | **Settled research direction; provider open**   | Provider abstraction                  |
| OD-10 | Payments do not block catalogue/order                                                 | All                                             | **Settled**                                     | SC-PAY later                          |
| OD-11 | Workstream placement/registration                                                     | Completed 14 Dec 2026                           | **REGISTERED**                                  | Workstream G; Phase 1 design approved |
| OD-12 | Monnify contract, merchant entity, account ownership                                  | Before SC-PAY                                   | **OPEN**                                        | No account created                    |
| OD-13 | Final provider fees/VAT/fee bearer                                                    | Before SC-PAY                                   | **OPEN**                                        | Published rates are indicative        |
| OD-14 | Refund activation/constraints/refund policy                                           | Before SC-PAY                                   | **OPEN**                                        | Monnify refunds have constraints      |
| OD-15 | Settlement account/destination                                                        | Before SC-PAY                                   | **OPEN**                                        | Owner/finance                         |
| OD-16 | Customer self-registration/Auth enablement                                            | Before SC-CUS implementation                    | **OPEN**                                        | Separate from operator Auth           |
| OD-17 | Privacy notice/terms/retention/deletion/marketing consent                             | Phase 1 design; before SC-CUS/SC-ORD production | **OPEN**                                        | Owner/legal                           |
| OD-18 | Nigerian geography source/licence                                                     | Before SC-DEL implementation                    | **APPROVED — OCHA COD-AB (CC BY-IGO) + GRID3 Settlement Names (CC BY 4.0) + owner-approved Ebonyi areas/neighbourhoods** | Staging import done 15 Dec 2026 under `0034`/`030`; 272 duplicate-name rows withheld; area/neighbourhood dataset still required |
| OD-19 | Ebonyi coverage + delivery fees/minimums/free thresholds/days/slots/cut-offs/capacity | Before SC-DEL implementation                    | **PARTIAL — geography imported; commercial rules/areas open** | Owner/ops: area/neighbourhood dataset, duplicate disambiguation and Ebonyi delivery fee/minimum/slot rules remain open |
| OD-20 | Commerce permission codes/role templates                                              | Before SC-CAT implementation                    | **OPEN**                                        | Proposal in Phase 1                   |
| OD-21 | Public media storage/CDN and image rights                                             | Phase 1 decision; before SC-CAT production      | **OPEN**                                        | Private evidence R2 separate          |
| OD-22 | Order acceptance SLA/status/cancellation/return policy                                | Before SC-ORD implementation                    | **OPEN (SC-ORD accepted locally; production policy still open)** | Owner/ops |
| OD-23 | Storefront credential ownership/rotation                                              | Before SC-REG implementation                    | **OPEN**                                        | Security/owner                        |
| OD-24 | Shared template scope/branding/onboarding                                             | Before SC-INT implementation                    | **OPEN**                                        | Owner/product                         |
| OD-25 | Permanent domain strategy and D Sams long-term frontend model                         | Before SC-INT/D Sams production                 | **OPEN**                                        | No bomi.com dependency                |
| OD-26 | Customer data across businesses/tenants                                               | Before SC-CUS implementation                    | **OPEN**                                        | Per-tenant default recommended        |
| OD-27 | Notification provider/templates                                                       | Before SC-NOT implementation                    | **OPEN — SC-NOT proposal submitted 16 Dec 2026 for owner review; implementation not authorised** | Email/SMS provider, templates, consent/privacy, queue/worker, tracking-link and related decisions listed in `BOMI-STOREFRONT-COMMERCE-SC-NOT-ARCHITECTURE-AND-IMPLEMENTATION-PROPOSAL-002.md`; no provider account/secrets/messages/costs |
| OD-28 | Staging/production hosting and monitoring for storefront                              | Before staging/production gate                  | **OPEN**                                        | Workstream B/F dependencies           |

## 6. Decision timing principles

- Do not demand Monnify details before Phase 1; provider abstraction can be designed earlier.
- Do not demand final delivery fees before Phase 1; model can be designed earlier.
- Do not enable customer signup before the privacy/customer-account decision.
- Do not create provider accounts or external infrastructure during planning.
- Do not register the workstream silently; owner approval is the gate.
- Do not let a package begin merely because its dependency document exists.

## 7. Workstream acceptance rules

- One owner governance decision approves the workstream and Phase 1.
- Each package gets its own scope/acceptance before implementation.
- A package cannot close R9, RES-1–8, authority_limits, or deferred P09/P10/P11 items.
- A package handback must reconcile this workstream, the implementation register, deferred-scope register and migration register where applicable.
- No accepted package is reopened by implication.
- No P22, STEP or IMPL identifier is assigned by this proposal.

## 8. Conflict-resolution rule

If Storefront Commerce needs a change in an existing BOMI core/module contract, the owning workstream/package decides that change under its own governance. Storefront Commerce may propose a contract extension but must not silently alter accepted F&B, finance, inventory, workflow, evidence or permissions behaviour.
