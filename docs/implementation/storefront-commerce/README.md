# BOMI Storefront Commerce — registered governance package

**Status:** REGISTERED — PHASE 1 APPROVED (DESIGN/CONTRACT ONLY)  
**Date:** 14 December 2026  
**Workstream:** G — Storefront Commerce  
**Phase 1:** Approved — design/contract only  
**Implementation authority:** NOT GRANTED. Phase 1 implementation, code, migrations, SQL, hosted changes, external accounts and deployment require separate authorisation.

## Purpose of this folder

This folder contains the registered definition of the reusable **Workstream G — Storefront Commerce** capability. Phase 1 is approved as design/contract only.

It does not modify the permanent P00–P21 baseline, the STEP-01–16 roadmap, the A–F workstream scopes, accepted implementation packages, deferred-scope records, acceptance residuals or migrations. Workstream G is added as a separate track with no STEP number.

## Documents

| Document                                                     | Purpose                                                                                           |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `BOMI-STOREFRONT-COMMERCE-WORKSTREAM-CHARTER-001.md`         | Formal charter: purpose, outcomes, principles, ownership and relationship to BOMI                 |
| `BOMI-STOREFRONT-COMMERCE-SCOPE-AND-BOUNDARIES-001.md`       | What is in and out of scope; boundaries with Universal Core, F&B, D Sams and existing workstreams |
| `BOMI-STOREFRONT-COMMERCE-PACKAGE-BREAKDOWN-001.md`          | Registered package structure (SC-*), dependencies, sequencing and parallelisation                 |
| `BOMI-STOREFRONT-COMMERCE-PHASE-1-SCOPE-001.md`              | Detailed Phase 1 foundation package; not implemented                                              |
| `BOMI-STOREFRONT-COMMERCE-ACCEPTANCE-MATRIX-001.md`          | Acceptance criteria, evidence levels and release gates                                            |
| `BOMI-STOREFRONT-COMMERCE-GOVERNANCE-AND-DECISIONS-001.md`   | Applied governance register entries and owner-decision register                                   |
| `BOMI-STOREFRONT-COMMERCE-RISKS-CONFLICTS-GAPS-001.md`       | Risks, architectural conflicts and gaps discovered in the repository                              |
| `BOMI-STOREFRONT-COMMERCE-OWNER-SUMMARY-001.md`              | One-page owner decision summary                                                                   |
| `BOMI-STOREFRONT-COMMERCE-GOVERNANCE-PACKAGE-001.md`         | Consolidated governance package entry point                                                       |
| `BOMI-WORKSTREAM-G-REGISTRATION-AND-PHASE-1-APPROVAL-001.md` | Authoritative registration and Phase 1 approval record                                            |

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
- **Phase 1 — Storefront Commerce Contract and Core Foundation** is approved as design/contract only.
- Phase 1 implementation is **not authorised**.
- No `BOMI-IMPL-*`, STEP or migration number is assigned.
- No P22 is created.
- No existing package, milestone, acceptance or residual is reclassified.
- D Sams remains a separate demonstration frontend; Milestone 6 and Workstream F are unchanged.
