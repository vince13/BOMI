# BOMI — Company Identity, Business Activities and Lifecycle
## Programme Reconciliation, Capability Mapping and End-to-End Change Structure

**Document ID:** `BOMI-COMPANY-IDENTITY-LIFECYCLE-PROGRAMME-RECONCILIATION-001`  
**Date (UTC):** 2027-01-02 (Updated for BL-04 production acceptance and programme closure)  
**Mandate type:** Programme reconciliation, capability register and delivery architecture (closed after BL-04 production acceptance)  
**Production baseline verified:** GitHub `main` `f1995e1f2f7e16136cca4345c11cc6c516e6db72` (migrations `0095`–`0098` live on Supabase `wadhuazwjgyvdcfceunu` PG 17.12; GitHub CI `4/4` jobs green; Render `dep-dcs50j3ncjis73cdldt0`; Vercel `dpl_GG9npHCbNL7jVZpV4QSMyDGpw8hJ`)  
**Execution status:** **BL-01**, **BL-02**, **BL01-PROD-001**, **BL-03**, and **BL-04** are **PRODUCTION ACCEPTED / CLOSED**; **CI-03**, **MB-WP09**, and **MB-WP11** are **PRODUCTION ACCEPTED**; **COMPANY IDENTITY & BUSINESS LIFECYCLE PROGRAMME COMPLETE** (`BOMI-BL-04-PRODUCTION-ACCEPTANCE-AND-CLOSURE-001.md`). Production remains on release `f1995e1f2f7e16136cca4345c11cc6c516e6db72` with migrations through `0098`; no BL-04 runtime deployment or migration was required. **No changes to `DSams Oven & Table/` or `zList/`.**

---

## Executive Overview

BOMI has already built and production-accepted the hardest architectural foundations of multi-business identity and activity governance through **Multi-Business WP01–WP11** and **CI-03** (`49b9466` / `c792150`, migration `0095`). Specifically:

- The canonical hierarchy (`tenants` → `legal_entities` → `businesses` → `brands`/`branches`/`locations`) and operating-business context enforcement are live in production.
- Multi-activity registration, withdrawal, reactivation, exact-scope impact preview, P-1 grant preservation with immediate operational ineligibility, P-2 explicit audited revocation, and business-scoped vs tenant-scoped activity administration (**CI-03**) are **implemented and production accepted (40/40 checks passed)**.
- Because **CI-03** is now live in production, **CI-07** (Acme hosted data reconciliation) no longer requires a custom database migration or ad-hoc SQL script: it is now an owner-approved administrative procedure executable through the supported, audited CI-03 UI/API.

What genuinely remains across the six business objectives is **not** seven sequential CI packages. It collapses cleanly into **four coordinated implementation packages (`BL-01` through `BL-04`)**, two of which (`BL-01` and `BL-02`) can execute in parallel immediately:

1. **`BL-01` — Onboarding Completion & Identity Clarity** *(**PRODUCTION ACCEPTED / CLOSED** 2027-01-02; commit `296214ae`, migrations `0096` + `0097` [`BL01-PROD-001`]; closes CI-01 + CI-02)*
2. **`BL-02` — Organisational & Business Profile Management** *(**PRODUCTION ACCEPTED / CLOSED** 2027-01-02; commit `296214ae`, migration `0096`; closes CI-04 post-activation editing for tenant, legal entity, business and hierarchy nodes)*
3. **`BL-03` — Business & Tenant Lifecycle Management** *(**PRODUCTION ACCEPTED / CLOSED** 2027-01-02; commit `f1995e1`, migration `0098`; unifies CI-05 + CI-06 and enforces locked owner policies D-1, D-2, and D-3)*
4. **`BL-04` — Final Multi-Business End-to-End Lifecycle Integration & Acceptance** *(**LOCAL AND PRODUCTION ACCEPTED / CLOSED** 2027-01-02; Phase A 24/24 read-only, Phase B 51/51 controlled + cleanup 11/11; no migration; closes Objective 6 across Model A and Model B and completes the programme)*

---

## Deliverable 1 — Current-State Assessment

Every capability below was verified directly against SQL migrations (`database/migrations/`), RLS policies (`database/policies/`), server controllers/services (`apps/server/src/`), PWA pages/components (`apps/web/src/`), test suites, and read-only queries against live production (`wadhuazwjgyvdcfceunu`).

### Classification Key
1. **Implemented and production accepted**
2. **Implemented and tested locally, but not production accepted**
3. **Partially implemented**
4. **Designed or documented, but not implemented**
5. **Not implemented**
6. **Implemented but defective or requiring correction**

### Verified Capability Register

| Capability | Classification | Verified Code / Schema / Live Evidence | Genuine Gaps Remaining |
|---|---|---|---|
| **Post-activation activity lifecycle (register, withdraw, reactivate, impact preview, audit history, P-1/P-2 enforcement, scoped admin controls)** — *CI-03* | **1. Implemented and production accepted** | `c792150` / `49b9466`, migration `0095`, `create-module-activation.ts`, `update-module-activation-status.ts`, `module-activation-impact-preview.ts`, `RegisteredActivitiesPanel.tsx`, `/management/access`, `ci-03-staging-acceptance.mjs` (40/40 PASS). | None for CI-03 core. Optional CI-03.1 (narrowing Industries sidebar when no operating business is selected) remains minor/deferred; when operating business context IS set, `listPermissions()` already filters via `0095` `permission_grant_eligible_at_scope`. |
| **Canonical data hierarchy (`tenants`, `legal_entities`, `businesses`, `brands`, `branches`, `locations`)** | **1. Implemented and production accepted** | `0001_tenant_foundation.sql`, `0002_organisation_hierarchy.sql`, `002_organisation_rls.sql`. `businesses` explicitly carries no single-industry column (`industry_module_activations` is authoritative). | Legacy `organisations` table (`0001`) still exists alongside `legal_entities`; `onboarding_sessions.organisation_id` references it historically. No schema blocker, but UI copy should never conflate it with `legal_entities`. |
| **Operating-business context & switcher (Multi-Business WP01, WP03, WP04, WP07, WP09–WP11)** | **1. Implemented and production accepted** | `0092`, `0093`, `0094`, `0095`; `GET /api/v1/auth/operating-contexts`, `POST /api/session/operating-context`, `BusinessContextSwitcher.tsx`, `authorised-session.ts`, commerce/order/storefront isolation verified live (`403` cross-storefront, D Sams `1` vs Acme `0` orders). | Switcher shows `businessName (tenantLegalName)` when ≥2 contexts exist, or `businessName` only for single-business users; does not surface Legal Entity vs Tenant boundary clearly on management screens. |
| **Module eligibility enforcement & industry grant revocation (MB-WP11)** | **1. Implemented and production accepted** | `module-eligibility.ts`, `require-permission.ts`, `list-effective-permission-grants.ts`, `revoke-module-permission-grant.ts`, `0095`. Fail-closed in all non-test runtimes (`NODE_ENV !== "test"`). | None. |
| **Onboarding activity selection & server activation gate (MB-WP05, MB-WP11, BL-01)** | **1. Implemented and production accepted** *(**CLOSED** 2027-01-02)* | Commit `296214ae`, migrations `0096` + `0097`; `onboarding-activation.ts`, `/onboarding/[id]/activities`, `OnboardingIndustryActivitiesForm.tsx`, Model A live activation verified (`04a8ca3c-...`). | None — closed. |
| **Model A / Model B "Add a business" provisioning (MB-WP02, BL-01, BL01-PROD-001)** | **1. Implemented and production accepted** *(**CLOSED** 2027-01-02)* | Commit `296214ae`, migrations `0096` + `0097` (Option A: tenant-root `access.manage_grants`); Render `dep-dcs323c0916s73c99ou0`, Vercel `MazUCDMT1koUmhfAZXKDFvgx4XCL`; live Model A (`a9b87a99-...`), Model B (`712b8432-...` → tenant `8d6fb300-...`), idempotency, negative security & revocation verified. | None — closed. |
| **Identity clarity in UI (Tenant vs Legal Entity vs Operating Business — BL-01 / BL-02)** | **1. Implemented and production accepted** *(**CLOSED** 2027-01-02)* | `BusinessContextSwitcher.tsx`, `AppFrameClient.tsx`, onboarding steps, `/management/organisation` (`OrganisationProfileManager.tsx`) verified live on Vercel `https://bomi-murex.vercel.app` (`200`). | None — closed. |
| **Post-activation business, legal entity & tenant profile editing (BL-02)** | **1. Implemented and production accepted** *(**CLOSED** 2027-01-02)* | Commit `296214ae`, migration `0096`; `organisation-profile.ts`, `/management/organisation`, tightened UPDATE RLS, `enforce_organisation_profile_update()`, `record_organisation_change()` field-diff audit, `reject_inactive_owner()`; live production verification & regression PASS. | None — closed. |
| **Business lifecycle (`active` / `suspended` / `archived` / reactivate)** | **1. Implemented and production accepted** *(**CLOSED** 2027-01-02)* | Commit `f1995e1`, migration `0098`; `businesses.status` `active/suspended/archived`; preview + `PATCH /api/v1/organisation/businesses/:id/status`; public storefront/recruitment/worker lifecycle gating via `storefront_hierarchy_active` and `organisation_lifecycle_scope_active`; locked/audited transitions; last-active warning; terminal archive enforcement; UI controls. Production acceptance 33/33 PASS incl. suspend/reactivate/terminal archive, public unavailable/restoration, worker gating and sibling continuity. | None — closed. |
| **Tenant lifecycle (`active` / `suspended` / reactivate)** | **1. Implemented and production accepted** *(**CLOSED** 2027-01-02)* | Commit `f1995e1`, migration `0098`; tenant preview + `PATCH /api/v1/organisation/tenant/status`; `openAuthorisedSession` suspended-tenant guard with narrow recovery allow-list; session payload and tenant discovery; tiered recovery screen/UI; public storefront/recruitment/worker gating. Live tenant suspend and authenticated recovery verified; ordinary APIs blocked `403 tenant_suspended`; audit verified; D Sams/Acme unchanged. | None — closed. |
| **End-to-end multi-business lifecycle verification** | **1. Implemented and production accepted** *(**CLOSED** 2027-01-02)* | BL-04 (`pnpm test:business-lifecycle-e2e`) passed 8/8 on PG16.16/PG17.12 covering Model A (two legal entities / F&B + Construction), Model B independent tenant, switching/profiles, CI-03, business/tenant lifecycle and sibling continuity, security/RLS/audit, and recruitment/workforce/workflow/commerce integration; local regressions/builds/PWA PASS. Production Phase A read-only 24/24 PASS; Phase B controlled 51/51 PASS, cleanup 11/11 OK, 0/206 D Sams/Acme tables changed at completion; no migration/runtime deployment (`BOMI-BL-04-PHASE-A-READ-ONLY-ACCEPTANCE-REPORT-001.md`, `BOMI-BL-04-PHASE-B-CONTROLLED-ACCEPTANCE-REPORT-001.md`, `BOMI-BL-04-PRODUCTION-ACCEPTANCE-AND-CLOSURE-001.md`). | None — closed. External D Sams storefront traffic observation recorded in Phase B report; no BL-04 protected-tenant writes. |
| **Hosted data reconciliation (Acme F&B vs Construction)** — *CI-07* | **4. Designed/documented; executable today via CI-03** | Read-only live query on `wadhuazwjgyvdcfceunu` confirms Acme (`283da677-...`) has `food_and_beverage:active` (`d2ef66f6-...`), `7` active F&B grants, `0` construction activations/grants, `0` F&B products, `0` orders, `0` construction projects. D Sams (`4f7342ef-...`) is healthy and accurate (`food_and_beverage:active`, `28` grants, `2` products, `1` order, `1` published storefront). | Not an engineering/code gap anymore. Requires only an owner decision to execute the standard audited CI-03 workflow (register `construction`, withdraw `food_and_beverage`, explicitly revoke 7 stale F&B grants, apply construction grants). |

---

## Deliverable 2 — CI Reconciliation Matrix

Mapping the six required business objectives against the original CI-01..CI-07 packages and Multi-Business WP01–WP11:

| # | Business Objective | Original CI Package(s) | Multi-Business Work Already Delivered | Existing DB / API / PWA Assets | Already Accepted | Genuine Remaining Gaps | Disposition of Original CI Package(s) |
|---|---|---|---|---|---|---|---|
| **1** | **Company identity:** Clearly distinguish tenant, legal entity and operating business | **CI-01** *(Identity clarity)* | **WP01** (ADR-001 hierarchy & ownership model), **WP03** (operating context & switcher) | `tenants`, `legal_entities`, `businesses`; `GET /auth/operating-contexts`; `BusinessContextSwitcher.tsx`; `/management/access` scoped forms | Canonical hierarchy, operating context, switcher, tenant vs business grant scope separation | UI labels/surfaces still conflate group vs business settings; no dedicated Organisation vs Business overview; single-business switcher hides tenant context | **Merge CI-01 into `BL-01`** (identity labels & onboarding copy) and **`BL-02`** (separate Tenant/LE/Business profile cards) |
| **2** | **Onboarding:** Allow owners to select correct business activities during onboarding | **CI-02** *(Onboarding completion)* + **CI-03** *(post-activation follow-on)* | **WP02** (`business_activation_requests`, Model A/B backend APIs, `0093`), **WP05** (construction templates, multi-module activate loop), **WP11** (removed silent F&B default, enforced `industry_modules_required`) | `onboarding_sessions`, `business_activation_requests`, `business-activation.controller.ts`, `OnboardingIndustryActivitiesForm.tsx`, `/businesses/add`, `/onboarding/*` | Server `industry_modules_required` gate, multi-module activation persistence, backend Model A/B APIs, post-activation CI-03 activity management | Wire `/businesses/add` → `/onboarding/new?arrangement=` to `business-activations` API (Model A & Model B); promote Activities step ahead of Review; align PWA `canActivate` with Model A initiating owner | **Merge CI-02 + CI-01 UI clarity into `BL-01`**; **Retire CI-03 as DONE (Production Accepted)** |
| **3** | **Business profile:** Edit business names and information after activation | **CI-04** *(Organisational profile PATCH)* | **WP01** (entity ownership rules), Storefront `PATCH` (customer-facing profile already separate) | `POST` routes in `organisation.controller.ts`; `002_organisation_rls.sql` (UPDATE policies exist on hierarchy); `commerce_storefronts` (`public_config`, media, slug) | Create-time persistence; customer-facing storefront profile editing (clearly separate from internal identity) | Add audited `PATCH` APIs + PWA UI for `businesses` (name + internal profile), `legal_entities` (name), `tenants` (`legal_name`), and sub-nodes; tighten RLS/auth; fix `reject_inactive_owner()` for unchanged owner on hierarchy updates | **Keep & sharpen CI-04 as `BL-02`** (standalone, parallelizable with `BL-01`) |
| **4** | **Business lifecycle:** Suspend, deactivate and reactivate businesses properly | **CI-05** *(Business lifecycle)* | **WP03 / WP09 / WP11** (`authorised_operating_contexts` & `actor_may_operate_business` already require `businesses.status = 'active'`) | `businesses.status IN ('active','archived')`; `businesses_audit` trigger; storefront independent status | Operating-context exclusion of non-active businesses in `0092`/`0093`/`0095` | Add `suspended` state to `businesses.status`; build `PATCH .../businesses/:id/status` + impact preview + confirmation UI; enforce `businesses.status = 'active'` in public storefront, public recruitment & background workers; block legal-entity archive while child businesses are non-archived; handle switcher eviction gracefully | **Merge CI-05 + CI-06 into `BL-03`** (shared session, public-surface, worker and audit enforcement in one migration `0096`) |
| **5** | **Tenant lifecycle:** Manage the overall organisation and its status | **CI-06** *(Tenant lifecycle)* | **WP02** (Model B independent tenant provisioning `0093`), `003_authorised_tenant_labels.sql` (`t.status = 'active'`) | `tenants.status IN ('active','suspended')`; `003_authorised_tenant_labels.sql`; `0092`/`0093`/`0095` operating context checks | Tenant status column exists; operating-context & tenant-label SQL already check `t.status = 'active'` | Fix critical gap: enforce `tenants.status = 'active'` in `openAuthorisedSession` / `is_active_member` with a controlled tenant-admin reactivation route; add `tenants` UPDATE grant/RLS/audit trigger; enforce `tenants.status = 'active'` on public storefront/recruitment & workers; add tenant lifecycle API + UI | **Merge CI-06 with CI-05 into `BL-03`** |
| **6** | **Final integration:** Verify all capabilities work together across multiple businesses | *(Cross-cutting across CI-01..CI-06)* | **WP08 / WP09 / WP11** (Tranche 2, Tranche 3, Tranche 3.2, CI-03 disposable & hosted suites) | `run-multi-business-tranche3-http.mjs`, `run-ci-03-activity-management-http.mjs`, `ci-03-staging-acceptance.mjs` | Local 69/69 tranche3+CI-03 & live 40/40 CI-03 + MB-WP11 isolation | Build unified end-to-end Model A (2 businesses in 1 tenant) + Model B (independent tenant) lifecycle integration test suite (disposable HTTP/DB + Playwright PWA + hosted verification) | **Create `BL-04`** (dedicated final integration & acceptance gate) |
| — | **Hosted data reconciliation (Acme)** | **CI-07** *(Hosted data reconciliation)* | **CI-03** (live audited activity withdraw/register + grant revoke) | Live `/management/access` + CI-03 APIs + `PATCH module-permission-grants/:id` | Tooling 100% live and production accepted | No code/migration gap. Requires only owner authorization to run the standard CI-03 administrative procedure on Acme. | **Retire CI-07 from engineering backlog** → Owner-approved Administrative Runbook |

---

## Deliverable 3 — Target Capability Model

### 3.1 Core Entity Semantics (Zero Unnecessary New Entities)

No new organisational tables are required. Existing tables cleanly represent the full model:

| Entity | Table | Authoritative Meaning | Fields Owned Here | Distinct From |
|---|---|---|---|---|
| **Tenant** | `tenants` | **Organisation-level security, RLS, membership and administration boundary** (`bomi.current_tenant_id()`). Contains one or more legal entities and businesses. | `legal_name` (group/organisation name), `status` (`active` \| `suspended`), `display_timezone` (`0051`) | Individual business trading identity; storefront branding |
| **Legal Entity** | `legal_entities` | **Registered legal person** within a tenant (incorporated company, partnership, sole proprietorship). Parent of one or more operating businesses. | `name` (registered legal name), `status` (`active` \| `archived`), `owner_user_account_id` | Tenant security boundary; day-to-day trading/brand name |
| **Operating Business** | `businesses` | **Operating unit / trading business** managed under one tenant and one legal entity. Unit of operating context (`x-operating-business-id`), commerce isolation, activity activation, and day-to-day operations. | `name` (operating/trading name), optional `description` / internal profile note, `status` (`active` \| `suspended` \| `archived`), `owner_user_account_id`, `legal_entity_id` | Legal entity name (may differ, e.g., trading-as name); customer-facing storefront `public_config`/slug/media; user permissions |
| **Registered Activities** | `industry_module_activations` | **Industry capabilities active at a business (or sub-node)** (`food_and_beverage`, `hospitality`, `construction`). Determines module eligibility (MB-WP11 + CI-03). | `module_code`, `scope_type`, `scope_id`, `status` (`active` \| `withdrawn`) | User permission grants (`*_permission_grants`) |
| **Customer-Facing Storefront** | `commerce_storefronts` | **Public commerce presence** attached to one operating business. | `name`, `slug`, `public_config` (public address/phone/logo/copy), `status`, `publication_state` | Internal business identity (`businesses.name`) |

### 3.2 How the Five Organisational Topologies Map Cleanly

| Topology | Representation in Existing Schema | Supported Today? |
|---|---|---|
| **1. Single-business organisation** | 1 `tenant` → 1 `legal_entity` → 1 `business` (+ 1+ `industry_module_activations`) | **Yes** |
| **2. Organisation operating multiple businesses (one legal entity)** | 1 `tenant` → 1 `legal_entity` → N `businesses` (each with independent activities, grants, storefronts, orders) | **Yes** (Model A) |
| **3. Organisation with multiple legal entities** | 1 `tenant` → N `legal_entities` → 1+ `businesses` per LE (e.g., D Sams LE → D Sams business; Acme LE → Acme business under one tenant) | **Yes** (Model A; already live on tenant `b98b020f-...`) |
| **4. Businesses sharing a tenant (group)** | Same `tenant_id`, shared `tenant_memberships`, strict per-business isolation via `x-operating-business-id` & `scope_within_operating_business`, optional explicit `shared.view_group_reporting` | **Yes** (Model A) |
| **5. Independent businesses in separate tenants** | Separate `tenants` rows provisioned via Model B (`provision_independent_tenant_for_initiator`); zero cross-tenant RLS visibility; user switches tenants via `GET /auth/operating-contexts` | **Backend Yes; PWA wiring completed in `BL-01`** |

### 3.3 Minimal, Non-Redundant Lifecycle State Model

Do **not** introduce redundant aliases (`deactivated` vs `suspended` vs `inactive`). Use the smallest clear state set with exact operational effects:

#### A. Operating Business Lifecycle (`businesses.status`)

| State | Operational Meaning | Allowed Transitions | Authority Required | Operational Effects |
|---|---|---|---|---|
| **`active`** | Normal day-to-day operations | `active -> suspended`, `active -> archived` | Suspend: `access.manage_grants` at business or tenant (or `shared.manage_business_lifecycle` — see §6 Decisions). Archive: **tenant-scoped** admin only. | Included in `authorised_operating_contexts()`; normal reads/writes, storefront, recruitment, workers. |
| **`suspended`** | **Reversible operational pause** (compliance hold, seasonal closure, dispute, maintenance) | `suspended -> active` (reactivate), `suspended -> archived` | Suspend/reactivate: business or tenant lifecycle admin. Archive: tenant-scoped admin only. | **Immediate:** excluded from `authorised_operating_contexts()` (blocks new operational sessions); existing operating-business requests return `403`; **public storefront checkout/ordering & public recruitment intake return unavailable** (via DB check on `businesses.status = 'active'`); business-scoped background workers skip/defer work. **Preserved:** all historical records, orders, journals, forms, activations and grants remain intact (zero deletion; zero silent grant revocation). **Tenant admins** retain read-only inspection & audit visibility at tenant scope. |
| **`archived`** | **Permanent non-destructive closure** (business shut down or divested) | Terminal by default *(or tenant-admin-only restore if owner approves — see §6 Decision 2)* | **Tenant-scoped** admin only + explicit confirmation with impact summary. | Same operational blocks as `suspended`, plus permanently excluded from active business pickers and new onboarding/grant targets. All historical records remain intact and auditable under the originating `business_id`. |

*Legal entity safeguard:* `legal_entities.status` (`active` \| `archived`) refuses `active -> archived` while any child `businesses` row under that `legal_entity_id` has `status IN ('active', 'suspended')`.

#### B. Tenant Lifecycle (`tenants.status`)

| State | Operational Meaning | Allowed Transitions | Authority Required | Operational Effects |
|---|---|---|---|---|
| **`active`** | Organisation operational | `active -> suspended` | **Tenant-scoped** admin (`access.manage_grants` @ `tenant` or dedicated `shared.manage_tenant_lifecycle`) + deliberate confirmation. | Normal member sessions, all active legal entities and active businesses operate normally. |
| **`suspended`** | **Organisation-wide operational pause** (distinct from suspending individual businesses) | `suspended -> active` (reactivate) | **Tenant-scoped** admin via dedicated allow-listed recovery endpoint (`PATCH /api/v1/organisation/tenant/status`) — prevents irreversible self-lockout while keeping RLS intact. | **Immediate:** `openAuthorisedSession` rejects all standard operational requests with `403 tenant_suspended` (only session probe + tenant-status reactivation allowed for tenant admin); `authorised_operating_contexts()` returns empty for this tenant; **all** public storefronts, public recruitment endpoints, and background workers for every business in the tenant are paused via `tenants.status = 'active'` DB checks. **Preserved:** child `legal_entities.status`, `businesses.status`, `industry_module_activations`, grants, and historical data are **not mutated or deleted** — when the tenant is reactivated, every previously `active` business resumes and every previously `suspended`/`archived` business stays `suspended`/`archived`! |

---

## Deliverable 4 — Revised Implementation Structure

Four coordinated packages replace the remaining CI-01, CI-02, CI-04, CI-05, and CI-06 items (with CI-03 already accepted and CI-07 retired to an operational procedure).

```mermaid
flowchart LR
  DONE[Accepted Baseline: MB-WP01..11 + CI-03]
  BL01[BL-01: Onboarding Completion & Identity Clarity]
  BL02[BL-02: Org & Business Profile Management]
  BL03[BL-03: Business & Tenant Lifecycle]
  BL04[BL-04: Final Multi-Business Integration & Acceptance]

  DONE --> BL01
  DONE --> BL02
  BL02 --> BL03
  BL01 --> BL04
  BL03 --> BL04
```

**Parallelism:** `BL-01` and `BL-02` have **zero dependency on each other** and can be built and verified in parallel immediately.

---

### Package `BL-01` — Onboarding Completion & Identity Clarity *(closes CI-01 + CI-02)*

1. **Business outcome:** Owners can cleanly add either a group business (Model A) or an independent company (Model B) from the PWA, choose real business activities before Review without hidden defaults, and clearly see the distinction between Tenant (group), Legal Entity (registered company), and Operating Business (trading unit).
2. **Existing capabilities reused:** `business-activation.controller.ts` (`POST /api/v1/business-activations`, `confirm-owner`, `provision-independent`, `link-onboarding`), `0093` `provision_independent_tenant_for_initiator`, `OnboardingIndustryActivitiesForm.tsx`, `onboarding-draft-readiness.ts`, `BusinessContextSwitcher.tsx`.
3. **Exact gaps addressed:**
   - Wire `/businesses/add` (`group` / `independent`) → `/onboarding/new?arrangement=group|independent` to invoke `/api/v1/business-activations` (`create` → `confirm-owner` → `link-onboarding` for Model A; `create` → `confirm-owner` → `provision-independent` → tenant context switch → onboarding draft in new tenant for Model B).
   - Add a dedicated **Activities** onboarding step/section before Review (e.g., `/onboarding/[id]/activities` or prominent section on `/onboarding/[id]/business` + step indicator in onboarding nav) so owners explicitly choose `food_and_beverage`, `hospitality`, and/or `construction` before Locations & Review.
   - Align `canActivate` on `/onboarding/[id]/review/page.tsx` with the server Model A initiating-owner rule (`hasManageGrantsAtTenant(perms)` OR linked Model A initiator holding `shared.initiate_business_activation`).
   - Add concise identity clarity across shell/management/onboarding: clearly label **Organisation (Tenant)**, **Legal Entity**, and **Operating Business** (including single-business switcher context and `/management` header).
4. **Database / schema changes:** **None** (reuses `0015`, `0019`, `0092`, `0093`).
5. **Backend / API changes:** Minor — expose `GET /api/v1/business-activations` (list caller's own requests so PWA can resume an in-progress Model A/B flow safely) and verify `onboarding/:id` returns linked `business_activation_request` metadata if present.
6. **PWA / UI changes:** Update `apps/web/src/app/(app)/onboarding/new/page.tsx`, `apps/web/src/app/(app)/businesses/add/page.tsx`, `apps/web/src/app/(app)/onboarding/[id]/review/page.tsx`, add onboarding Activities step/nav link, refine labels in `BusinessContextSwitcher.tsx` and `/management`.
7. **Permissions, isolation & audit:** Preserve `shared.initiate_business_activation` @ tenant for Model A/B initiation; preserve existing `business_activation_requests` RLS & audit events; preserve no-self-approval rule on onboarding review.
8. **Dependencies:** None (builds directly on accepted MB-WP02/WP11 + CI-03).
9. **Dedicated tests & regression:** Disposable HTTP/DB test for `GET /business-activations` + full Model A and Model B onboarding flows; Playwright e2e for `/businesses/add` → Model A/B → activity selection → activate; regression on `test:onboarding-wp04` and `test:multi-business-tranche3`.
10. **Acceptance criteria:** Owner completes Model A and Model B flows purely via PWA (zero raw API calls); empty activities remain blocked (`400 industry_modules_required`); Model A initiating owner can activate without needing tenant `access.manage_grants`; multi-activity selection persists exact rows in `industry_module_activations`; UI clearly labels Tenant vs Legal Entity vs Business.
11. **Deployment requirements & gates:** App-only release (Render + Vercel; **no database migration**). Standard local → hosted verification gate.

---

### Package `BL-02` — Organisational & Business Profile Management *(closes CI-04)*

1. **Business outcome:** Authorised administrators can update the tenant's legal name, legal entity registered names, operating business trading names/profile descriptions, and sub-node names (`brands`, `branches`, `locations`) after activation — with full audit history, stable UUIDs, and strict separation from customer-facing storefront fields.
2. **Existing capabilities reused:** `0002_organisation_hierarchy.sql` (`businesses_audit`, `legal_entities_audit`, `brands_audit`, `branches_audit`, `locations_audit`), `0095` `reject_inactive_owner()` pattern, `requireAccessManageGrants`, `operatingBusinessGrantScopeFilterSql`, `/management` workspace and `/api/bomi/[...path]` proxy.
3. **Exact gaps addressed:**
   - **Small migration `0096` (or `0096a` if shipped before `BL-03`):**
     - Add optional `description text` (or `profile_summary text`) column on `businesses` (if internal profile text beyond `name` is needed — note: no single-industry column!).
     - Grant `UPDATE` on `tenants` to `bomi_app` with strict RLS `tenants_admin_update` (requiring tenant-scoped grant administration) + add `tenants_audit` trigger calling `bomi.record_organisation_change()` (with `previous_legal_name` / `previous_status`).
     - Tighten `UPDATE` RLS policies on `legal_entities`, `businesses`, `brands`, `branches`, `locations` from broad `is_active_member` to `bomi.current_actor_holds_grant_administration(scope_type, scope_id)` (or dedicated profile/org admin helper) so ordinary members cannot execute direct SQL updates even under RLS!
     - Extend `bomi.reject_inactive_owner()` so `UPDATE` preserving unchanged `owner_user_account_id` succeeds on `legal_entities`, `businesses`, `brands`, `branches`, `locations` (preventing broken edits when the original creator account was later disabled).
   - **API endpoints:**
     - `GET /api/v1/organisation/tenant` & `PATCH /api/v1/organisation/tenant` (`{ legalName }` — tenant-scoped admin only).
     - `PATCH /api/v1/organisation/legal-entities/:id` (`{ name }` — tenant-scoped admin or LE-scoped admin).
     - `PATCH /api/v1/organisation/businesses/:id` (`{ name, profileSummary? }` — business-scoped or tenant-scoped admin; enforces operating-business match).
     - `PATCH /api/v1/organisation/brands/:id`, `PATCH /api/v1/organisation/branches/:id`, `PATCH /api/v1/organisation/locations/:id` (`{ name }` — scoped admin).
     - `GET /api/v1/organisation/profile-history` (or extend Evidence/Management audit view to include `tenants`, `legal_entities`, `businesses` updates with `previous_name` → `name`).
   - **PWA UI:** Add **Business Profile** & **Organisation (Tenant & Legal Entities)** section under `/management` (e.g., `/management/organisation` or tab on `/management`) with explicit copy distinguishing **Internal Business Identity** from **Customer-Facing Storefront** (linking to `/storefront` for public name/slug/logo/address). Allow `PATCH` for these exact paths in `apps/web/src/app/api/bomi/[...path]/route.ts`.
4. **Database / schema changes:** Small additive migration (RLS tightening on hierarchy UPDATE + `tenants` UPDATE/audit + `reject_inactive_owner()` extension + optional `businesses.profile_summary`).
5. **Backend / API changes:** Zod schemas in `packages/validation/src/core-api.ts`; application services + routes in `organisation.controller.ts`.
6. **PWA / UI changes:** New profile management panel(s) under `/management`; proxy allow-list update.
7. **Permissions, isolation & audit:** Business-only admin can edit **only** their authorised business (and child brand/branch/location), **never** another business, legal entity, or tenant `legal_name`. Tenant-scoped admin can edit tenant `legal_name`, legal entities, and businesses within their tenant. Cross-tenant IDs return non-disclosing `404`. Every rename emits `audit_events` with `previous_name` and actor ID; UUIDs remain immutable so historical orders/journals/forms keep referential integrity.
8. **Dependencies:** None (can run in parallel with `BL-01`).
9. **Dedicated tests & regression:** Disposable HTTP + RLS test suite covering tenant/LE/business/sub-node renames, inactive original owner, business-only vs tenant admin isolation, cross-tenant `404`, audit payload verification, and storefront non-interference; update disposable schema bundles; regression on `test:ci-03`, `test:multi-business-tranche3`, `test:isolation`.
10. **Acceptance criteria:** Authorised admins rename tenant, legal entity, and operating business via PWA with audit trail; business-only admin receives `403` on sibling business, legal entity, and tenant `PATCH`; historical records stay linked to stable UUIDs; storefront `slug`/`public_config` remains untouched.
11. **Deployment requirements & gates:** Apply migration **before** deploying Render API; backup → apply → verify → deploy → live non-destructive verification.

---

### Package `BL-03` — Business & Tenant Lifecycle Management *(unifies CI-05 + CI-06)*

1. **Business outcome:** Authorised administrators can safely **suspend**, **reactivate**, and **archive** individual operating businesses (without affecting sibling businesses or deleting historical data) and **suspend / reactivate** an entire tenant organisation (with guaranteed non-destructive preservation and controlled administrator recovery).
2. **Existing capabilities reused:** `0092`/`0093`/`0095` `authorised_operating_contexts()` and `actor_may_operate_business()` (already filter `b.status = 'active' AND t.status = 'active'`), `BL-02` `tenants` UPDATE/audit + tightened hierarchy UPDATE RLS + `reject_inactive_owner()` fix, CI-03 impact-preview and two-step confirmation UX pattern (`RegisteredActivitiesPanel.tsx`).
3. **Exact gaps addressed:**
   - **Database migration (single unified lifecycle migration):**
     - Expand `businesses.status` CHECK from `('active', 'archived')` to `('active', 'suspended', 'archived')`.
     - Add DB trigger preventing `legal_entities` transition to `archived` while any child `businesses` row has `status IN ('active', 'suspended')`.
     - Fix the **tenant suspension enforcement gap**: update `openAuthorisedSession` (`authorised-session.ts`) and/or `bomi.is_active_member()` so `tenants.status = 'suspended'` blocks all ordinary operational sessions (`403 tenant_suspended`), while permitting an explicit allow-listed recovery path (`GET /api/v1/auth/session`, `GET /api/v1/organisation/tenant`, `PATCH /api/v1/organisation/tenant/status`) for a tenant-scoped administrator so a suspended tenant can always be safely reactivated without SQL/service-role intervention.
     - Enforce `businesses.status = 'active' AND tenants.status = 'active'` inside public storefront lookup/order functions (`004_storefront_commerce.sql`, `0061`, `0062`), public recruitment lookup/application functions (`009_recruitment.sql`), and background worker claim queries (notification outbox, AI schedules) so suspended/archived businesses and suspended tenants cannot accept external orders, applications, or automated jobs.
     - Enhance `bomi.record_organisation_change()` so `businesses` and `tenants` status transitions record `previous_status` and `status` in `audit_events`.
   - **Backend / API:**
     - `GET /api/v1/organisation/businesses/:id/lifecycle-preview?targetStatus=suspended|archived|active` (read-only impact summary: active users with grants at business, active storefronts, published openings, open workflow tasks/draft forms, child brands/branches/locations).
     - `PATCH /api/v1/organisation/businesses/:id/status` (`{ status: "active" | "suspended" | "archived", reason? }` — idempotent, audited, returns `{ id, status, previousStatus, alreadyApplied, actorUserAccountId, changedAt }`).
     - `GET /api/v1/organisation/tenant/lifecycle-preview?targetStatus=suspended|active` (counts active legal entities, active businesses, active memberships, live storefronts).
     - `PATCH /api/v1/organisation/tenant/status` (`{ status: "active" | "suspended", reason? }` — tenant-scoped admin only, idempotent, audited).
   - **PWA / UI:**
     - Business lifecycle controls (Suspend / Reactivate / Archive) inside `/management/organisation` with impact preview + deliberate typed/two-step confirmation.
     - Tenant lifecycle controls (Suspend organisation / Reactivate organisation) visible **only** to tenant-scoped administrators, visually separated from individual business controls.
     - Suspended/archived UX handling: if the user's currently selected operating business becomes `suspended`/`archived`, `BusinessContextSwitcher` cleanly switches to another active business or displays an unambiguous status banner; if the tenant is `suspended`, show a dedicated **Organisation Suspended** screen with a **Reactivate Organisation** action for tenant-scoped administrators only.
4. **Database / schema changes:** Unified lifecycle migration (`businesses.status` CHECK, LE archive guard, public storefront/recruitment/worker active-status guards, audit `previous_status`, tenant session guard).
5. **Backend / API changes:** Lifecycle preview & status controllers/services, `authorised-session.ts` suspended-tenant guard + recovery allow-list, worker active-status filters.
6. **PWA / UI changes:** Business & Tenant lifecycle panels with preview/confirmation, suspended-tenant recovery screen, switcher eviction handling.
7. **Permissions, isolation & audit:** Business-only admin cannot suspend/archive another business or suspend the tenant (`403`); archiving a business and suspending/reactivating a tenant require **tenant-scoped** authority; zero hard deletes; zero silent grant revocation; sibling businesses in Model A remain 100% unaffected when one business is suspended/archived.
8. **Dependencies:** Depends on `BL-02` (shares `tenants` UPDATE/audit RLS, `reject_inactive_owner()` fix, and `/management/organisation` surface).
9. **Dedicated tests & regression:** Dedicated disposable HTTP/DB + RLS lifecycle suite covering: business suspend/reactivate/archive, idempotency, sibling business unaffected, operating-context eviction, public storefront & recruitment blocked when business or tenant is suspended, LE archive blocked while active business exists, tenant suspend blocking all normal endpoints (`403 tenant_suspended`) while tenant admin successfully reactivates via recovery endpoint, historical orders/journals/grants preserved intact after suspend & reactivate; full regression across `test:ci-03`, `test:multi-business-tranche3`, `test:sc-pay-wp2-http-disposable`, recruitment, forms, and `test:isolation`.
10. **Acceptance criteria:** All lifecycle transitions audited and idempotent; suspended business blocks operational sessions, public storefront checkout, public recruitment intake, and background workers while sibling businesses keep working; reactivating business restores access cleanly without recreating grants; suspending tenant pauses all businesses and blocks non-recovery sessions while preserving individual business statuses; tenant admin reactivates tenant cleanly via UI/API without DB intervention.
11. **Deployment requirements & gates:** Backup → apply migration **before** deploying Render API → verify DB objects/ACLs → deploy Render + Vercel → live verification on designated disposable tenant (zero mutation of D Sams / Acme).

---

### Package `BL-04` — Final Multi-Business Lifecycle Integration & Acceptance *(closes Objective 6)*

1. **Business outcome:** End-to-end proof that Company Identity, Onboarding, Profile Editing, Activity Management (CI-03), Business Lifecycle, and Tenant Lifecycle work seamlessly together across multiple businesses in one tenant (Model A) and an independent business in a separate tenant (Model B), with zero data leakage and preserved historical ownership.
2. **Existing capabilities reused:** All of MB-WP01–WP11, CI-03, `BL-01`, `BL-02`, `BL-03`, disposable Postgres harness infrastructure, and Playwright PWA test harness.
3. **Exact gaps addressed:**
   - Single automated **End-to-End Multi-Business Lifecycle Integration Suite** (`pnpm test:business-lifecycle-e2e`) running against disposable PostgreSQL + live local server + PWA:
     - **Model A:** 1 tenant → 2 legal entities → 2 operating businesses (Business 1: F&B; Business 2: Construction) created through the full `/businesses/add` → onboarding activity selection → activation workflow.
     - **Model B:** Independent business provisioned into a second tenant via `/businesses/add` → `provision-independent` → onboarding → activation.
     - Exercises: business switching (both intra-tenant Model A and cross-tenant Model B), business/LE/tenant profile edits, CI-03 activity add/withdraw/reactivate + P-1/P-2 grant handling, suspending Business 2 while Business 1 continues normal F&B & storefront operations, reactivating Business 2, archiving Business 2 and verifying historical construction records remain attributed to Business 2's UUID, suspending Tenant 1 (proving Tenant 2 stays 100% operational) and reactivating Tenant 1.
   - Controlled live production non-destructive verification pass (using disposable tenant `IMPL-018 Pilot Activation Tenant (disposable)` + read-only D Sams/Acme isolation checks) and final programme closure report.
4. **Database / schema changes:** None (unless defects found during integration require fixes).
5. **Backend / API & PWA changes:** Bug fixes only if integration uncovers edge cases.
6. **Dependencies:** `BL-01`, `BL-02`, `BL-03`.
7. **Acceptance criteria:** 100% green automated disposable HTTP/DB + Playwright E2E suite, zero regressions in `test:ci-03`, `test:multi-business-tranche3`, `test:isolation`, Forms, Recruitment, and Storefront suites, and 100% green live production verification with zero mutation to D Sams or Acme.
8. **Deployment requirements & gates:** Only if integration fixes touch app code; otherwise programme closure sign-off.

---

## Deliverable 5 — Programme Acceptance Framework

Every remaining objective is accepted only when **all** measurable gates pass in both local disposable verification and controlled live verification:

| Objective | Measurable Acceptance Criteria | Verification Method |
|---|---|---|
| **1. Company Identity** | Tenant, Legal Entity, and Operating Business are explicitly labelled and separated across AppFrame, Switcher, Onboarding, and Management; business-only admins cannot view or edit tenant/LE controls. | Playwright UI checks + API `403` isolation tests |
| **2. Onboarding** | Owner completes Model A and Model B flows from `/businesses/add` with zero raw API calls; Activities step appears before Review; empty activities return `400 industry_modules_required`; Model A initiator can activate without tenant `access.manage_grants`; selected activities persist exact rows in `industry_module_activations`. | Disposable HTTP/DB + Playwright E2E |
| **3. Business Profile** | Tenant `legal_name`, LE `name`, and Business `name`/profile update via audited `PATCH` APIs & PWA; business-only admin blocked (`403`) from sibling business/LE/tenant; cross-tenant returns `404`; inactive original owner does not block rename; UUIDs & storefront `slug`/`public_config` remain untouched. | Disposable HTTP/DB + RLS tests + live probe |
| **4. Business Lifecycle** | `active ↔ suspended → archived` transitions are audited (`previous_status`) and idempotent; suspended/archived business is evicted from `authorised_operating_contexts()`, returns `403` on operational APIs, pauses public storefront/recruitment & workers, preserves all grants/history, and leaves sibling businesses 100% operational; LE archive fails while child business is active/suspended. | Disposable HTTP/DB + RLS + storefront/recruitment tests + live disposable-tenant probe |
| **5. Tenant Lifecycle** | `active ↔ suspended` is tenant-admin-only, audited, and idempotent; suspended tenant returns `403 tenant_suspended` on all ordinary endpoints (including `x-tenant-id`-only calls without `x-operating-business-id`), pauses all child storefronts/recruitment/workers, preserves child business statuses & historical data, and allows tenant-admin recovery via allow-listed reactivation route without SQL intervention. | Disposable HTTP/DB + RLS + live disposable-tenant probe |
| **6. Final Integration** | Full Model A (2 businesses, 1 tenant) + Model B (separate tenant) lifecycle suite green end-to-end; zero cross-business or cross-tenant leakage; historical records keep originating business attribution after renames, activity changes, suspensions and archives; zero regressions in CI-03, MB-WP01–11, Forms, Recruitment, Storefront, and RLS isolation. | `pnpm test:business-lifecycle-e2e` + full regression suite + live verification |

---

## Deliverable 6 — Hosted Data Reconciliation (`CI-07`) & Genuine Owner Decisions

### 6.1 Hosted Data Reconciliation Assessment (`CI-07`)

Read-only inspection of live production (`wadhuazwjgyvdcfceunu`, 2027-01-01) shows:

| Tenant / Business | Live DB State | Discrepancy? | Required Action |
|---|---|---|---|
| **D Sams Oven & Table** (`4f7342ef-...`, under tenant `b98b020f-...`) | `food_and_beverage:active`, 28 active F&B grants, 2 F&B products, 1 commerce order, 1 published storefront | **None** — accurate | **No action** |
| **Acme Building And Construction Nig Ltd** (`283da677-...`, under tenant `b98b020f-...`) | `food_and_beverage:active` (`d2ef66f6-...`, created `2026-12-23`), 7 active F&B grants, 0 construction activations, 0 construction grants, 0 F&B products, 0 orders, 0 construction projects | **Yes** — legacy pre-WP11 F&B activation instead of `construction` | **Owner-approved administrative workflow using live CI-03** (NO migration, NO SQL DML): (1) register `construction`, (2) preview & withdraw `food_and_beverage`, (3) explicitly revoke 7 stale F&B grants, (4) apply intended construction grants/template. |
| All other 9 tenants (`Pooler Rehearsal Tenant A`, `Hosted Assurance Tenant B`, `IMPL-018 Pilot Activation Tenant (disposable)`, `C-PKG-06`, `BL-05`, `AI Intelligence A/B`, `Promotion A/B`) | Synthetic / rehearsal / disposable verification tenants | None impacting live customers | **No action** |

**Conclusion on CI-07:** Retire CI-07 from the engineering backlog. Execute Acme's reconfiguration solely as an **owner-approved administrative workflow via live CI-03** whenever the owner chooses — completely independent of `BL-01` through `BL-04`.

### 6.2 Locked Owner Policy Decisions (Approved & Binding)

All three owner policy decisions have been **locked and approved** by the owner:

| # | Decision | Approved Policy (Binding) | Implementation Status |
|---|---|---|---|
| **D-1** | **Who may suspend/reactivate an individual operating business (`BL-03`)?** | **Tenant-scoped administrators only** may suspend an operating business. Do not grant business-scoped administrators authority to suspend an entire operating business. | Implemented and production accepted in **BL-03** (`0098`, `f1995e1`); BL-04 re-verified. |
| **D-2** | **Is `businesses.status = 'archived'` terminal (`BL-03`)?** | **`archived` is terminal.** `suspended` is reversible; `archived` cannot be ordinarily reactivated. | Implemented and production accepted in **BL-03** (`0098`, `f1995e1`); BL-04 re-verified terminal behavior without archiving another fixture. |
| **D-3** | **Permission code reuse vs dedicated duties (`BL-01` / `BL-02` / `BL-03`)** | **Reuse existing permission codes at the correct scope** (`access.manage_grants` and `shared.manage_organisation` where semantics support the operation; do not create new permission codes or grant backfills by default). | Implemented and production accepted in **BL-01/BL-02** (and BL-03 lifecycle authority): `0096`/`0098`, zero new permission codes/grant backfills; BL-04 re-verified. |

---

## Deliverable 7 — Delivery Recommendation & Direct Answers

1. **What have we already completed towards the six objectives?**
   - **Production accepted:** Canonical hierarchy (`tenants` → `legal_entities` → `businesses` → sub-nodes), operating-business context & switcher, strict cross-business commerce/order/module isolation, onboarding `industry_modules_required` server gate (silent F&B default removed), backend Model A/B provisioning APIs (`0093`), industry grant revocation (MB-WP11), and **complete post-activation activity management (`CI-03`, `c792150` / `0095`, 40/40 live checks passed)**.

2. **Which original CI packages are fully or partly satisfied?**
   - **Fully satisfied & production accepted:** **CI-03**.
   - **Superseded into administrative procedure (zero engineering needed):** **CI-07** (Acme is now remediable via live CI-03 UI/API under owner approval).
   - **Partly satisfied:** **CI-01** (data model & switcher done; management/onboarding clarity remaining) and **CI-02** (server gate & Review form done; PWA Model A/B wiring, pre-Review Activities step, and Model A activate gate remaining).
   - **Not yet implemented (product layer):** **CI-04** (org/business profile `PATCH`), **CI-05** (business `suspended`/lifecycle API + storefront/recruitment/worker enforcement), and **CI-06** (tenant suspension enforcement in `openAuthorisedSession`/`is_active_member` + recovery API/UI).

3. **What is genuinely left to build?**
   - PWA wiring for Model A/B onboarding + pre-Review Activities step + identity clarity labels (`BL-01`).
   - Audited post-activation profile `PATCH` APIs/UI + hierarchy UPDATE RLS tightening + `reject_inactive_owner()` extension (`BL-02`).
   - Unified Business (`active`/`suspended`/`archived`) & Tenant (`active`/`suspended` with recovery path) lifecycle transitions + session, public-storefront, public-recruitment, and worker enforcement (`BL-03`).
   - End-to-end Model A + Model B multi-business lifecycle integration suite (`BL-04`).

4. **What is the simplest coherent implementation structure to finish the work?**
   - **Four packages (`BL-01`, `BL-02`, `BL-03`, `BL-04`)** — with **`BL-01` and `BL-02` running in parallel**, followed by **`BL-03`** (one unified lifecycle migration), and closing with **`BL-04`** (final multi-business E2E integration & acceptance). Everything outside these four (AI Governance, payment-provider activation, D Sams independent repo, `zList/`, and Acme's administrative CI-03 cleanup) stays strictly outside this engineering programme.

5. **What should be the next implementation package?**
   - Start **`BL-01` (Onboarding Completion & Identity Clarity)** immediately — it requires **zero database migrations**, requires **zero pending owner policy decisions**, immediately unblocks owners creating Model A and Model B businesses end-to-end through the PWA, and can execute **in parallel with `BL-02` (Organisational & Business Profile Management)** once you confirm Decision D-3 (reusing existing admin duties vs seeding new ones).

6. **What should be the final end-to-end acceptance test?**
   - **`BL-04` (`pnpm test:business-lifecycle-e2e`)**: one automated disposable HTTP/DB + Playwright PWA suite (followed by a non-destructive live check on the designated disposable tenant) exercising **two businesses inside one tenant (Model A: F&B + Construction across two legal entities)** plus **one independent business in a second tenant (Model B)** through the full chain: add business → explicit activity onboarding → activate → switch contexts → rename tenant/LE/business → CI-03 activity withdraw/reactivate & P-1/P-2 grant enforcement → suspend/reactivate/archive one business while proving the sibling business & storefront stay 100% operational → suspend/reactivate the first tenant while proving the second tenant stays 100% isolated and operational → verify historical record attribution and zero data loss.

---

## BL-04 Local Acceptance Update (2 January 2027)

**BL-04 local implementation and disposable acceptance are COMPLETE and PASSING (G1–G8).** The dedicated suite `pnpm test:business-lifecycle-e2e` (`apps/server/test/bl-04-company-identity-lifecycle-e2e-http-database.spec.ts` with `scripts/database/run-bl-04-e2e.mjs` and `bl-04-disposable-schema.mjs`) passed 1 suite / 8 tests on PostgreSQL 16.16 and 17.12. The same run integrated Model A (F&B + Construction across two legal entities), Model B (independent tenant), switching, profile management, CI-03 activity/grant enforcement, business/tenant lifecycle with sibling continuity and public gating, authority/revocation/RLS, audit integrity, and recruitment/workforce/workflow/commerce scoping. Required regressions (BL-01/02, BL-03, CI-03, MB tranche2/tranche3, storefront, recruitment, onboarding WP04, isolation), multi-business PWA Playwright (2/2 with system Chrome), typecheck, lint, unit tests (148 suites / 683 tests), server build and web build all passed. **No product/runtime code, migration, permission, schema, hosted database or deployment change was made.** Full command evidence: `BOMI-BL-04-LOCAL-ACCEPTANCE-REPORT-001.md`. **Remaining gates:** owner acceptance of BL-04 local completion, then a separate explicit production-release decision and non-destructive production verification.


---

## Programme Closure Update (2 January 2027)

**COMPANY IDENTITY & BUSINESS LIFECYCLE PROGRAMME — COMPLETE / CLOSED.** Owner accepted BL-04 local acceptance, Production Phase A read-only verification and Production Phase B controlled verification; all BL-01 through BL-04 requirements have passed. **BL-01, BL-02, BL01-PROD-001, BL-03 and BL-04 are production accepted/closed; CI-03, MB-WP09 and MB-WP11 are production accepted.** Accepted production release remains `f1995e1f2f7e16136cca4345c11cc6c516e6db72` (Render `dep-dcs50j3ncjis73cdldt0`, Vercel `dpl_GG9npHCbNL7jVZpV4QSMyDGpw8hJ`), database migrations through `0098`. BL-04 required no runtime code, migration, deployment, credential/config or permission change.

Test evidence: local disposable suite 8/8 on PostgreSQL 16.16 and 17.12 plus required regressions and quality gates (`BOMI-BL-04-LOCAL-ACCEPTANCE-REPORT-001.md`); Production Phase A 24/24 read-only PASS (`BOMI-BL-04-PHASE-A-READ-ONLY-ACCEPTANCE-REPORT-001.md`); Production Phase B 51/51 controlled + cleanup 11/11 OK (`BOMI-BL-04-PHASE-B-CONTROLLED-ACCEPTANCE-REPORT-001.md`); consolidated closure `BOMI-BL-04-PRODUCTION-ACCEPTANCE-AND-CLOSURE-001.md`. BL-04 publication chain was reconciled onto accepted parent `57b9337` in order (mandate, test infrastructure/script, plan, Phase A, Phase B, closure/register commit).

**Deferred/outside programme:** CI-07 (Acme hosted data reconciliation) is retired from engineering backlog and remains an owner-approved administrative workflow via live CI-03; AI Governance/intelligence, App Hub, Moments, broader storefront/commerce backlog (SC-PAY controlled provider deferral, SC-NOT H6), independent D Sams repository and `zList/` are separate workstreams. **No further Company Identity & Business Lifecycle implementation phase is created.**
