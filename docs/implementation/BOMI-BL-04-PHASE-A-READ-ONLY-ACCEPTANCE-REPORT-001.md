# BOMI — BL-04 Phase A Read-Only Production Verification Report

**Document ID:** `BOMI-BL-04-PHASE-A-READ-ONLY-ACCEPTANCE-REPORT-001`  
**Date (UTC):** 2027-01-02  
**Plan:** `BOMI-BL-04-PRODUCTION-ACCEPTANCE-PLAN-001.md`  
**Status:** **PHASE A COMPLETE — PASS (24/24 checks). PHASE B NOT AUTHORISED / NOT EXECUTED.**  
**Authorised scope:** GET/HEAD HTTP requests and genuinely read-only PostgreSQL transactions only. No hosted writes, fixtures, lifecycle transitions, migrations, deployments, credential/config changes or pushes.

---

## 1. Production Identity & Migration State

| Item | Verified Result | Status |
|---|---|---|
| **Render API** | `GET /health` `200` (`ok`, `bomi-server`); `GET /health/grant-routing` `200` with `buildCommit = f1995e1f2f7e16136cca4345c11cc6c516e6db72`. Render API confirms live deploy **`dep-dcs50j3ncjis73cdldt0`** on commit `f1995e1...` (`live`). Most recent deploy `dep-dcs5ah6k1f9s73bthcs0` on `57b9337...` is `canceled`; runtime remains `f1995e1`. | **PASS** |
| **Vercel PWA** | Deployment **`dpl_GG9npHCbNL7jVZpV4QSMyDGpw8hJ`** `READY`, `target: production`, alias includes `bomi-murex.vercel.app`, `githubCommitSha = f1995e1...`, ref `main`, repo `BOMI`. `GET /api/health` `200`; `GET /login` `200`; `GET /management/organisation` unauthenticated `307 → /login?next=%2Fmanagement%2Forganisation`. | **PASS** |
| **GitHub `main`** | `origin/main` = **`57b9337e687af1c5525872dda5b5b609aa37ca0e`**. GitHub check-runs API reports **4/4 success** (`browser`, `verify`, `disposable-postgresql`, `analyze`). | **PASS** |
| **Hosted DB migrations / schema** | Migration state remains through **`0098`**: all expected BL-01/02/03/CI-03 functions present (`transition_business_lifecycle_status`, `transition_tenant_lifecycle_status`, `business_lifecycle_impact_counts`, `tenant_lifecycle_impact_counts`, `storefront_hierarchy_active`, `organisation_lifecycle_scope_active`, `user_has_tenant_root_lifecycle_authority`, `current_actor_may_manage_lifecycle`, `authorised_tenant_labels`, `enforce_organisation_profile_update`, `notification_claim_due`, `claim_ai_task_run`). `0099`/`0100` App Hub tables (`app_catalogue`, `app_versions`, `app_installations`, `app_placements`) and functions are **absent**; permission catalogue remains **107** total / **0** `apps.%`. `businesses` CHECK includes `active/suspended/archived`; `tenants` CHECK includes `active/suspended`; all 8 protected tables (`businesses`, `tenants`, `legal_entities`, `commerce_storefronts`, `recruitment_openings`, `commerce_notifications`, `ai_task_runs`, `audit_events`) have `ENABLE` + `FORCE ROW LEVEL SECURITY`. Worker claim functions are owned by their worker owners and contain the lifecycle filter. | **PASS** |

---

## 2. Phase A Check Results (Every Executed Check)

**Evidence run:** `.local/bl-04-phase-a-readonly.json` (local, sanitized) — **24 passed / 0 failed / 24 total**; **HTTP methods used: `GET` only**; all DB access inside `BEGIN READ ONLY` + `SELECT`.

| # | Check ID | Result | Key Evidence |
|---:|---|---|---|
| 1 | `A0-1 render health and build identity` | **PASS** | `/health` `200`, service `bomi-server` |
| 2 | `A0-1 render live deploy identity` | **PASS** | Live deploy `dep-dcs50j3ncjis73cdldt0`, commit `f1995e1...`, buildCommit matches |
| 3 | `A0-1 vercel deployment identity` | **PASS** | `dpl_GG9npHCbNL7jVZpV4QSMyDGpw8hJ`, READY, production, commit `f1995e1...`, alias `bomi-murex.vercel.app` |
| 4 | `A0-1 PWA health, login and protected redirect` | **PASS** | Health `200`, login `200`, protected `307 → /login` |
| 5 | `A0-1 GitHub main commit` | **PASS** | `origin/main` `57b9337e...`; check-runs 4/4 success |
| 6 | `A0-2 hosted migration state through 0098` | **PASS** | Expected functions/constraints/RLS present; `0099`/`0100` objects absent; permissions 107/0 apps |
| 7 | `A1-1 fixture baseline and Model A persisted outcomes` | **PASS** | Disposable fixture states active/archived as accepted; 3 onboarding activation outcomes; Model A request `a9b87a99...` active; explicit activation rows preserved (construction withdrawn on sibling, F&B active on Pilot Hosted and archived fixture; no silent F&B default on construction business) |
| 8 | `A1-2 Model B independent tenant provisioning and bootstrap grants` | **PASS** | Tenant `8d6fb300...` active; active membership for initiator `a0190180...0002`; bootstrap grants exactly `access.manage_grants`, `workflow.read`, `workflow.submit` (no `workflow.approve`); Model B request `712b8432...` active |
| 9 | `A1-2 Model B effective permissions and session` | **PASS** | Effective permissions match bootstrap trio (no `workflow.approve`); session `200`, tenant active, `operatingBusinessId: null` |
| 10 | `A1-2/A5-1 Model B tenant isolation` | **PASS** | Pilot admin tenants list includes Model B + IMPL-018 only; Tenant A admin list includes Tenant A only; cross-tenant calls `403 tenant_not_authorised`; Tenant B against Tenant A `403 tenant_not_authorised` |
| 11 | `A2-1 switching and session reads` | **PASS** | Tenant A session scoped to BIZ_A; single-tenant no-header auto-selects own tenant; multi-tenant no-header `403 tenant_selection_required`; admin contexts include BIZ_A; Pilot owner includes `Pilot Hosted`; Pilot operator includes sibling `307ba7bd`; all exclude archived `04a8ca3c` |
| 12 | `A2-1 profile reads and scoped organisation data` | **PASS** | Tenant/LE/business/brand/branch/location/profile-history GETs `200` for Tenant A and IMPL-018; expected business sets and baseline names |
| 13 | `A3-1 lifecycle previews (business, sibling, archived, tenant)` | **PASS** | Tenant A business preview: active→suspended allowed, last-active warning, counts 1→0; IMPL-018 Pilot Hosted: 2→1 active, willLeaveZero false; archived `04a8ca3c`: `transitionAllowed: false` terminal warning; Tenant A tenant preview: blocking/non-destructive/recovery warnings; all GET `200` |
| 14 | `A4-1 lifecycle authority and cross-tenant denial matrix` | **PASS** | Unauthenticated `401`; business-scoped admin `403 permission_denied`; ordinary `403`; revoked grant `403`; cross-tenant admin `403 tenant_not_authorised`; cross-tenant business id `404 business_not_found`; Tenant B `403 tenant_not_authorised` |
| 15 | `A4-1 CI-03 / MB-WP11 activity and permission reads` | **PASS** | Tenant A module activations (3 active on Hosted Assurance Business), 22 module grants, 107 permissions, effective permissions 45, impact-preview `200`, history `200`; Pilot Hosted F&B active/hospitality withdrawn; operator effective permissions `200` |
| 16 | `A4-2 MB-WP09 scoped reads and MB-WP11 permission state` | **PASS** | Multi-business contexts include D Sams + Acme; D-Sams-only contexts contain only D Sams; per-context organisation businesses singleton exact match; workflow/recruitment/directory/access grants scoped with zero cross-business rows; Acme recruitment `403 permission_denied` (accepted fail-closed state); D Sams recruitment 6 applications / 10 openings all D Sams |
| 17 | `A4-2 MB-WP11 read-only activity/eligibility/effective-permission state` | **PASS** | D Sams and Acme read-only activations show `food_and_beverage` active; Acme impact-preview `200`; D Sams and Acme effective permissions `200` (86 rows each reported by endpoint) |
| 18 | `A3-1 public surface baseline (read-only DB; signed GETs deferred)` | **PASS** | Tenant A storefront `82a0aa37...` active/published, owning business active; catalogue `published: 1`; zero fixture recruitment openings; signed public GETs deliberately **not** executed in Phase A because storefront signature guard consumes nonces/updates credential `last_used_at` |
| 19 | `A6-1 cross-module read-only scoping` | **PASS** | Workforce/workflow GETs `200` for authorised fixture roles with zero cross-business rows; unauthorised sibling context `403 operating_business_not_authorised`; disposable fixtures have zero recruitment grants/openings so recruitment operator GETs `403` fail-closed with no leak; positive recruitment scoping verified via D Sams/Acme reads above |
| 20 | `A5-2 audit baseline read-only` | **PASS** | Audit counts: Model B `3`, IMPL-018 `192`, Tenant A `705`, D Sams tenant `3,892`; archived `04a8ca3c` audit row actor `a0190180...0002`, `previous_status: active → archived`; lifecycle/activity audit rows present |
| 21 | `A7-1 D Sams/Acme protected-tenant before snapshot` | **PASS** | `206` tenant-bearing tables; snapshot digest `86e62a9204ee5396b1583c493213044c` |
| 22 | `A2-2/A6 PWA authenticated GET-only smoke` | **PASS** | `/management/organisation` `200` with fixture JWT cookies set locally; content matched Organisation/Pilot; no page errors; non-GET/HEAD requests intercepted and blocked (none attempted); no session POST performed; screenshot `.local/bl-04-phase-a-organisation.png` |
| 23 | `A7-1 D Sams/Acme protected-tenant parity` | **PASS** | Before/after both `206` tables and digest `86e62a9204ee5396b1583c493213044c`; **0 changed tables** |
| 24 | `Fixture baseline unchanged after Phase A` | **PASS** | Fixture tenants/businesses/activations equal before and after; no unexpected production state |

---

## 3. Isolation & Protected-Tenant Evidence

- **Cross-tenant isolation:** All wrong-tenant/cross-tenant GET probes returned the expected non-disclosing denial (`403 tenant_not_authorised`, `404 business_not_found`); no cross-tenant rows appeared in scoped reads.
- **D Sams / Acme scoping:** `GET /auth/operating-contexts` shows multi-business admin contexts for both D Sams and Acme; D-Sams-only admin context contains only D Sams. Each operating-context list is restricted to its exact business; recruitment reads are `200` with only D Sams rows for D Sams and `403 permission_denied` for Acme (no Acme recruitment data exposed); workflow/directory/access-grant reads show zero cross-business row leakage.
- **D Sams/Acme before/after parity:** Dynamic snapshot of **206/206** `tenant_id`-bearing public tables before and after Phase A:
  - Before digest: `86e62a9204ee5396b1583c493213044c` (`206` tables)
  - After digest: `86e62a9204ee5396b1583c493213044c` (`206` tables)
  - Changed tables: **0**
- **Audit:** Read-only audit baseline captured; no audit rows changed/deleted by Phase A. Protected-tenant snapshot proves no audit or data mutation.
- **Fixture baseline:** Disposable fixture tenancies/businesses/activations remained byte-for-byte equal before/after (no writes).

---

## 4. Notes, Scope Boundaries & Blockers

- **No blockers.**
- **Public signed storefront GETs deferred to Phase B:** The accepted storefront authentication guard consumes a request nonce and updates credential usage (`last_used_at`) even on GET; therefore signed public storefront/recruitment GETs were **not** called in Phase A. Read-only DB checks confirmed the published storefront/catalogue state. This avoids violating the Phase A GET/only-read-DB restriction.
- **Disposable recruitment operator reads:** Disposable Tenant A/IMPL-018 have `0` active recruitment grants and `0` recruitment openings; operator recruitment GETs correctly return `403` fail-closed. Positive recruitment scoping was verified read-only using the D Sams/Acme operator.
- **Model B state:** Hosted Model B independent tenant `8d6fb300...` is active with the accepted bootstrap grants (`access.manage_grants`, `workflow.read`, `workflow.submit`, no `workflow.approve`) and active initiator membership. It has `0` businesses/onboarding sessions in hosted production, consistent with the accepted BL-01 production scope; full Model B business activation remains covered by local BL-04 disposable acceptance and Phase B is not authorised to create new tenants/businesses.
- **Execution compliance:** HTTP calls were **GET only** (`methodsUsed: ["GET"]`); all database reads used `BEGIN READ ONLY` with `SELECT` statements only; no fixtures, lifecycle transitions, migrations, deployments, credential/config changes, pushes, or D Sams/Acme writes were performed. No unexpected production state was encountered.

---

## 5. Evidence Retained & Phase B Gate

- Sanitized evidence JSON: `.local/bl-04-phase-a-readonly.json` (local, gitignored; 24 checks, release/deploy IDs, migration/RLS checks, isolation results, parity hashes; no tokens/secrets/customer PII).
- PWA screenshot: `.local/bl-04-phase-a-organisation.png` (local).
- This report committed locally only; **not pushed**.

**Phase A decision requested:** Owner review/acceptance of Phase A read-only verification.  
**Phase B:** **NOT AUTHORISED by the Phase A instruction and NOT EXECUTED.** Any controlled writes or lifecycle transitions require a separate owner decision.
