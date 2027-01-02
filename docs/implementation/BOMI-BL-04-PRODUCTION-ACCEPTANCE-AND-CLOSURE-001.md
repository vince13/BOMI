# BOMI — BL-04 Production Acceptance, Programme Closure & Final Delivery Record

**Document ID:** `BOMI-BL-04-PRODUCTION-ACCEPTANCE-AND-CLOSURE-001`  
**Closure Date (UTC):** 2027-01-02  
**Owner Decision:** **BL-04 LOCAL ACCEPTED; PHASE A ACCEPTED; PHASE B ACCEPTED; COMPANY IDENTITY & BUSINESS LIFECYCLE PROGRAMME CLOSED (COMPLETE).**  
**Accepted Production Release:** `f1995e1f2f7e16136cca4345c11cc6c516e6db72`  
**Database Migration Baseline:** hosted migrations through **`0098`** (`0098_bl_03_business_and_tenant_lifecycle.sql`, SHA-256 `03725af4beb3e145125d057cbcf995c76a9a95c96ec0fdfe43c10cd3b9efef9a`)  
**Production Services (unchanged):** Render `bomi-api` deploy `dep-dcs50j3ncjis73cdldt0`; Vercel `bomi-web` deploy `dpl_GG9npHCbNL7jVZpV4QSMyDGpw8hJ` (alias `bomi-murex.vercel.app`).  
**No BL-04 runtime code or migration:** no application release and no database migration were required or performed for BL-04.

---

## 1. Programme Completion Status

| Capability / Package | Final Status | Accepted Evidence |
|---|---|---|
| **BL-01 — Onboarding Completion & Identity Clarity** | **PRODUCTION ACCEPTED / CLOSED** | `BOMI-BL-01-BL-02-PRODUCTION-ACCEPTANCE-AND-CLOSURE-001.md`; accepted commit `296214ae22cbbf63167b47e1bd8b9a310acc672d`, migrations `0096` + `0097` (`BL01-PROD-001`). |
| **BL-02 — Organisational & Business Profile Management** | **PRODUCTION ACCEPTED / CLOSED** | `BOMI-BL-01-BL-02-PRODUCTION-ACCEPTANCE-AND-CLOSURE-001.md`; accepted commit `296214ae...`, migration `0096`. |
| **BL-03 — Business & Tenant Lifecycle Management** | **PRODUCTION ACCEPTED / CLOSED** | `BOMI-BL-03-PRODUCTION-ACCEPTANCE-AND-CLOSURE-001.md`; accepted commit `f1995e1...`, migration `0098`, production acceptance 33/33 PASS. |
| **BL-04 — Final Multi-Business End-to-End Lifecycle Integration & Acceptance** | **LOCAL ACCEPTANCE PASSED (G1–G8); PRODUCTION ACCEPTANCE PASSED (Phase A + Phase B); ACCEPTED / CLOSED** | Local: `BOMI-BL-04-LOCAL-ACCEPTANCE-REPORT-001.md` (8/8 PG16.16/PG17.12 + regressions/quality). Mandate: `BOMI-BL-04-IMPLEMENTATION-AND-ACCEPTANCE-MANDATE-001.md`. Plan: `BOMI-BL-04-PRODUCTION-ACCEPTANCE-PLAN-001.md`. Phase A: `BOMI-BL-04-PHASE-A-READ-ONLY-ACCEPTANCE-REPORT-001.md` (24/24 PASS). Phase B: `BOMI-BL-04-PHASE-B-CONTROLLED-ACCEPTANCE-REPORT-001.md` (51/51 PASS; cleanup 11/11 OK). |
| **CI-03 — Post-Activation Activity Management & Enforcement** | **PRODUCTION ACCEPTED** | Migration `0095`; 40/40 hosted checks; BL-04 production integration reads/cycles verified. |
| **MB-WP09 — Operating Business Context & Multi-Business Scoping** | **PRODUCTION ACCEPTED** | Migrations `0092`–`0094`; D Sams/Acme scoped reads re-verified in BL-04 production Phase A/B. |
| **MB-WP11 — Module Eligibility, Grant Revocation & Industry Separation** | **PRODUCTION ACCEPTED** | Migration `0095`; fail-closed eligibility and P-1/P-2 behavior verified in BL-04 local and production Phase B. |
| **Company Identity & Business Lifecycle Programme (BL-01 through BL-04)** | **COMPLETE — CLOSED** | This record; authoritative registers updated. No further lifecycle implementation phase is created. |

---

## 2. BL-04 Acceptance Evidence Summary

### 2.1 Local implementation and disposable acceptance
- Integrated suite: `pnpm test:business-lifecycle-e2e` (`apps/server/test/bl-04-company-identity-lifecycle-e2e-http-database.spec.ts`, `scripts/database/run-bl-04-e2e.mjs`, `scripts/database/bl-04-disposable-schema.mjs`).
- Result: **8/8 PASS** on PostgreSQL 16.16 and 17.12; required regressions (BL-01/02 13/13, BL-03 9/9, CI-03 11/11, MB tranche2 18/18, MB tranche3 69/69, storefront 149 checks + 30 tests, recruitment 7/7, onboarding WP04 PASS, isolation PASS), Playwright multi-business PWA 2/2, typecheck, lint, unit tests (148 suites / 683 tests), server/web builds PASS.
- No product/runtime code, migration or schema change was required for BL-04.

### 2.2 Production Phase A (read-only) — 24/24 PASS
- Verified exact Render/Vercel release identities (`f1995e1`), hosted migration state through `0098` (no `0099`/App Hub objects), Model A/B persisted outcomes and Model B bootstrap grants, switching/profiles/lifecycle previews, CI-03/MB-WP09/MB-WP11 reads, PWA GET-only smoke, cross-tenant isolation, audit baseline and D Sams/Acme 206-table snapshot parity.
- Report: `BOMI-BL-04-PHASE-A-READ-ONLY-ACCEPTANCE-REPORT-001.md`; evidence `.local/bl-04-phase-a-readonly.json` (local).

### 2.3 Production Phase B (controlled, reversible) — 51/51 PASS; cleanup 11/11 OK
- Reversible profile edits/exact restore, CI-03 activity register/withdraw/reactivate cycle, business and tenant suspend/recovery, sibling continuity, public storefront/recruitment availability gating, worker claims/gating/resumption, temporary grant revocation/restoration, audit/idempotency checks.
- All temporary fixtures removed; no `bl04-prod-*` fixtures remain; functional fixture baseline restored (`mismatchKeys: []`); audit records retained (no deletion; Tenant A `705→715`, IMPL-018 `192→210`, Model B `3→3`, D Sams `3,892→3,892`).
- Tenant A storefront credential metadata, nonces, credential-specific rate buckets, recruitment/notification rows and grants restored to accepted baseline.
- **D Sams/Acme parity at BL-04 completion:** 206 tables; preflight and immediate post-cleanup digest both `483afdad6d80b2f67266ab78bf3cf663`; **0 of 206 changed tables**.
- External post-completion observation (not BL-04): concurrent D Sams storefront requests using D Sams' own credential changed D Sams auth/credential metadata after BL-04 completion; BL-04 made zero D Sams/Acme writes. Recorded in `BOMI-BL-04-PHASE-B-CONTROLLED-ACCEPTANCE-REPORT-001.md`; owner accepted Phase B.
- Report: `BOMI-BL-04-PHASE-B-CONTROLLED-ACCEPTANCE-REPORT-001.md`; evidence `.local/bl-04-phase-b-controlled.json` (local).

---

## 3. Publication Reconciliation

The accepted production parent is `57b9337e687af1c5525872dda5b5b609aa37ca0e` (docs-only BL-03 closure on top of runtime `f1995e1`). BL-04 publication was reconciled onto that accepted production parent in correct commit order; unrelated local workstream commits (App Hub, Moments) interleaved in the local working branch were **not** included.

| Order | Published BL-04 Commit | Original Local Commit | Content |
|---:|---|---|---|
| 1 | `7ef6cc6` | `d459c2d` | BL-04 implementation and acceptance mandate |
| 2 | `e5fb6c2` | `f32c0a8` | Integrated BL-04 disposable suite, runner, schema bundle, local acceptance report and register updates |
| 3 | `29d470b` | test-infra reconciliation | `test:business-lifecycle-e2e` package script (required for clean publication tree; originally carried by an unrelated interleaved local commit) |
| 4 | `c9aec88` | `e861829` | BL-04 production acceptance plan |
| 5 | `bcd4be7` | `abaf7fc` | Phase A read-only production verification report |
| 6 | `79d579a` | `12d5e2f` | Phase B controlled production verification report |
| 7 | closure commit (final `main` tip) | closure docs/registers | This closure record, programme register updates and approval record |

All standalone BL-04 files are byte-identical to the original accepted local commits; register changes were applied cleanly to the accepted `57b9337` base without unrelated workstream entries. No `DSams Oven & Table/` or `zList/` content was staged or published.

---

## 4. Production Protection Confirmation

- **No runtime deployment:** existing Render and Vercel production releases on `f1995e1` remain the accepted production services.
- **No database migration:** hosted database remains at migrations through `0098`.
- **No configuration/credential/permission/environment change:** none performed for BL-04 closure.
- **Hook protection:** any Render/Vercel build triggered by the documentation/test-only push is prevented/canceled before completion; post-push verification of production commit identity and aliases is recorded in the final delivery report.
- **Protected tenants:** BL-04 wrote no D Sams/Acme records; DSams/Acme remain read-only throughout.

---

## 5. Deferred / Out-of-Programme Work

No further **Company Identity & Business Lifecycle** implementation phase is created. The following are explicitly outside/left outside this completed programme:

- **CI-07 (Acme hosted data reconciliation):** retired from engineering backlog; remains an owner-approved administrative workflow via live CI-03 when the owner elects to run it (no migration/code required).
- **Other BOMI workstreams:** AI Governance/intelligence, App Hub, Moments, storefront/commerce broader backlog (including SC-PAY provider activation controlled deferral and SC-NOT H6), independent D Sams application repository, and `zList/` remain separate workstreams; they are not part of BL-01–BL-04 closure.
- **Minor optional deferral:** CI-03.1 sidebar narrowing when no operating business is selected remains minor/deferred and is not a BL-01–BL-04 blocker.

**Final closure:** Company Identity & Business Lifecycle programme is **COMPLETE**. No new lifecycle implementation phase is authorised by this record.
