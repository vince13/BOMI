# BOMI — BL-04 Final Multi-Business End-to-End Lifecycle Integration & Acceptance Mandate

**Document ID:** `BOMI-BL-04-IMPLEMENTATION-AND-ACCEPTANCE-MANDATE-001`  
**Date (UTC):** 2027-01-02  
**Programme:** Company Identity, Business Activities and Lifecycle — BL-04  
**Accepted Inputs:** BL-01, BL-02, BL-03, CI-03, MB-WP09, MB-WP11 (production accepted/closed; do not redesign or reopen)  
**Production Baseline:** commit `f1995e1f2f7e16136cca4345c11cc6c516e6db72`, migrations through `0098`, Render `dep-dcs50j3ncjis73cdldt0`, Vercel `dpl_GG9npHCbNL7jVZpV4QSMyDGpw8hJ`  
**Gate Status:** **BL-04 implementation gate pending owner approval**. Hosted database changes and deployment require separate release approval. No production changes are performed by this mandate.

---

## 1. Objective

Establish, through one integrated acceptance package, that the complete Company Identity and Business Lifecycle capability works as one coherent system across Model A (multiple businesses in one tenant), Model B (independent tenant), lifecycle transitions, permissions/isolation, audit integrity, sibling continuity and cross-module operations.

BL-04 is an **integration and acceptance package**, not a redesign. Accepted BL-01/BL-02/BL-03/CI-03/MB-WP09/MB-WP11 behaviour and APIs are reused unchanged unless a concrete integration defect is evidenced.

## 2. Integration Scope

1. **Onboarding & activation**
   - Model A: new legal entity and existing legal entity; explicit activities (F&B + Construction); activation; tenant-root and initiating-owner boundaries.
   - Model B: independent tenant provisioning, bootstrap grants (`access.manage_grants`, `workflow.read`, `workflow.submit`, never `workflow.approve`), separate tenant context, no cross-tenant leakage.
2. **Switching & management**
   - Tenant and operating-business switching, stale/unavailable business context handling, `/management/organisation` profile management for tenant/legal entity/business and sub-nodes, immutable/unauthorised field rejection.
3. **Lifecycle**
   - Business suspend/reactivate/terminal archive; last-active warning; tenant suspend/authenticated recovery; archived terminal; non-destructive state preservation; public storefront/recruitment and worker gating.
4. **Sibling continuity**
   - While one business is suspended/archived, sibling businesses, contexts and public/commerce surfaces remain operational; tenant suspension affects all businesses in that tenant only.
5. **Security & audit**
   - Tenant-root authority, business-scoped admin denial, ordinary member denial, cross-tenant isolation, revoked grant immediate loss, RLS/FORCE RLS, idempotency and locked transitions; lifecycle/profile/activity audit integrity.
6. **Cross-module integration**
   - Recruitment, workforce, workflow and commerce integration with multi-business contexts, plus BL-02 profile editing and CI-03 post-activation activity withdraw/reactivate and grant enforcement.
7. **Regression**
   - Existing accepted suites remain green: BL-01/02, BL-03, CI-03, MB tranche2/tranche3 (WP09/WP11), storefront, recruitment, onboarding WP04, isolation, typecheck, lint, unit tests and builds.

## 3. Genuine Defects / Missing Acceptance Requirements

- **No known product integration defect** is evidenced by accepted BL-01/BL-02/BL-03/CI-03/MB-WP09/MB-WP11 records.
- **Missing acceptance requirement:** no single automated end-to-end BL-04 suite currently exercises the complete chain across Model A + Model B + lifecycle + switching + profile + CI-03 + cross-module + isolation in one disposable PostgreSQL/HTTP/DB run.
- **Missing acceptance requirement:** no consolidated BL-04 production acceptance gate/evidence package currently combines the accepted capabilities and proves cross-package integrity on hosted production.
- **Expected implementation footprint:** test harness + dedicated BL-04 disposable test spec + runner + acceptance documentation only. No new migration, permission code, schema redesign or notification/environment change is expected unless a concrete defect is proven during integration.

## 4. Implementation Gate Plan (Local Only, Pending Approval)

1. Add `pnpm test:business-lifecycle-e2e` disposable runner and Jest/HTTP/DB spec (PG16 and PG17 verification where practical) using only disposable PostgreSQL and local Docker.
2. Cover two businesses in one tenant (Model A, F&B + Construction across two legal entities) and one independent business in a second tenant (Model B), exercising the full chain:
   onboarding/activation → switching → profile management → CI-03 activity lifecycle/grant enforcement → business lifecycle (suspend/reactivate/archive; sibling continuity) → tenant suspend/authenticated recovery with second-tenant isolation → permissions/revocation → audit/idempotency → recruitment/workforce/workflow/commerce integration.
3. Add browser/PWA integration coverage for management/lifecycle/context-switching if locally runnable; otherwise document and retain existing local Playwright coverage plus API/DB verification.
4. Run full regression gates and production builds; fix only evidenced integration defects without reopening accepted packages.
5. Produce local acceptance report and stop at the production release gate.

## 5. Acceptance Gates (Local)

| Gate | Acceptance Requirement |
|---|---|
| **G1 — Model A/B onboarding** | Model A new/existing LE and Model B independent tenant provisioning activate end to end with explicit activities and correct bootstrap permissions. |
| **G2 — Switching & profiles** | Tenant/business switching, stale business handling, organisation/legal-entity/business profile edit + immutability + scoped authority pass. |
| **G3 — Lifecycle & siblings** | Business suspend/reactivate/terminal archive, tenant suspend/recovery, last-active warning, non-destructive state, sibling continuity and public/worker gating pass. |
| **G4 — Security & isolation** | Tenant-root-only authority, business-scope/ordinary/cross-tenant/revoked-grant denial, RLS/FORCE RLS, idempotency/locking pass. |
| **G5 — Audit integrity** | Profile, activity, business-lifecycle and tenant-lifecycle audit rows contain actor, previous/next state, changed fields/reason and survive idempotent repeats without duplication. |
| **G6 — Cross-module** | Recruitment, workforce, workflow and commerce operations/scoping remain correct across multiple businesses and lifecycle states. |
| **G7 — Regression** | BL-01/02, BL-03, CI-03, MB-WP09/WP11, storefront, recruitment, onboarding WP04 and isolation suites pass. |
| **G8 — Quality & evidence** | Typecheck, lint, unit tests, server/web builds pass; BL-04 local acceptance report documents G1–G8 and exact package tests. |

## 6. Production Acceptance Gate (Separate Approval Required)

After local acceptance and separate owner approval:

1. Confirm hosted migration state remains through `0098`; **no BL-04 migration expected**.
2. Confirm accepted implementation commit and CI green; deploy matching Render `bomi-api` and Vercel `bomi-web` builds only after approval.
3. Run non-destructive production acceptance using existing disposable verification tenants, restore temporarily suspended records except dedicated disposable terminal-archive fixture, and confirm D Sams/Acme and `zList` remain unchanged.
4. Submit one consolidated BL-04 production acceptance and programme closure report; close Company Identity and Business Lifecycle programme.

**Gate request:** Approve BL-04 local implementation and disposable verification.
