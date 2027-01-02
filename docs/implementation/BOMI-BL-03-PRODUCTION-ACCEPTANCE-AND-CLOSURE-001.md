# BOMI — BL-03 Business & Tenant Lifecycle Management Production Acceptance and Closure Record

**Document ID:** `BOMI-BL-03-PRODUCTION-ACCEPTANCE-AND-CLOSURE-001`  
**Closure Date (UTC):** 2027-01-02  
**Owner Decision:** **APPROVED — PRODUCTION ACCEPTED / CLOSED**  
**Accepted Commit:** `f1995e1f2f7e16136cca4345c11cc6c516e6db72`  
**Parent Commit:** `e877d6de4e58b08b0aa8646026542c1492f5b5df`  
**Migration:** `database/migrations/0098_bl_03_business_and_tenant_lifecycle.sql`  
**Migration SHA-256:** `03725af4beb3e145125d057cbcf995c76a9a95c96ec0fdfe43c10cd3b9efef9a`

---

## 1. Production Release Evidence

| Artefact / Environment | Accepted Production Reference | Verification Result |
|---|---|---|
| **GitHub (`vince13/BOMI`, `main`)** | Push `296214a..f1995e1`; commit `f1995e1f2f7e16136cca4345c11cc6c516e6db72` | Exact accepted commit on `origin/main`; no force-push; no unrelated files; `DSams Oven & Table/` and `zList/` excluded. |
| **GitHub Actions** | SHA `f1995e1f2f7e16136cca4345c11cc6c516e6db72` | **4/4 jobs success**: `foundation / verify`, `foundation / browser`, `codeql / analyze`, `ai-governance-disposable / disposable-postgresql` (3/3 workflow runs success). |
| **Hosted Database (Supabase `wadhuazwjgyvdcfceunu`, PG 17.12)** | Preflight confirmed `0096`/`0097` present and `0098` absent. Backup taken then `0098` applied once inside `BEGIN; ... COMMIT;` | `0098` SHA-256 verified before apply. Migration applied once transactionally. All postflight checks PASS. |
| **Render API (`bomi-api`, `srv-dcbdslflk1mc73d6v2qg`)** | Deploy **`dep-dcs50j3ncjis73cdldt0`** (`https://bomi-gtxf.onrender.com`) on `f1995e1f2f7e16136cca4345c11cc6c516e6db72` | Status `live`; `GET /health` `200`; `GET /health/grant-routing` `200` with `buildCommit: f1995e1f2f7e16136cca4345c11cc6c516e6db72`. No service/env/credential changes. |
| **Vercel PWA (`bomi` / `bomi-web`, `prj_vY7OYe7TR4baZX0whnuU7ixlI7kI`)** | Deploy **`dpl_GG9npHCbNL7jVZpV4QSMyDGpw8hJ`** (`https://bomi-j8bbaoygn-vincents-projects-634c172c.vercel.app`, alias `https://bomi-murex.vercel.app`) on `f1995e1f2f7e16136cca4345c11cc6c516e6db72` | Status `READY`; Vercel metadata `githubCommitSha: f1995e1f2f7e16136cca4345c11cc6c516e6db72`, `githubCommitRef: main`, repo `BOMI`; `GET /api/health` `200`; protected route redirects `307`. No env/credential changes. |

---

## 2. Fresh PostgreSQL 17 Backup & Restoration Verification

| Item | Evidence |
|---|---|
| Backup file | `/Users/newgen/.bomi-backups/bomi-staging-bomi-wadhuazwjgyvdcfceunu-pre-0098-20270102T011212Z.dump` |
| Size | `5,696,384` bytes |
| SHA-256 | `6db4df11fda60a301c715e2ffddf3ec29d6944ea89b8a107360a616502a9438b` |
| Format / TOC | Custom format; `4,057` TOC entries (archive header; `4,066` `pg_restore --list` lines) |
| Restorability | Restored successfully into a disposable **PostgreSQL 17.12** (`postgres:17-alpine`) container. Because a vanilla PostgreSQL image does not ship Supabase's hosted `supabase_vault` extension, 26 hosted cluster roles were provisioned and a local no-op `supabase_vault` extension stub was used solely to permit the dump's extension-owned empty `vault.secrets` table definition; all application schemas/data/objects restored with `--exit-on-error`. |
| Restored verification | `219` public tables; `11` tenants; `11` businesses; `32` user accounts; `4,825` audit events; `107` permissions; `0096` present; `0097` present; `0098` absent. |

Backup integrity and restorability passed before migration apply.

---

## 3. Migration 0098 Application & Postflight

- **Pre-apply state:** hosted Supabase `wadhuazwjgyvdcfceunu`, PostgreSQL 17.12, `0096`/`0097` present, `0098` transition/storefront functions and `suspended` business constraint absent.
- **Apply:** migration file hash matched `03725af4beb3e145125d057cbcf995c76a9a95c96ec0fdfe43c10cd3b9efef9a`; applied once in a single transaction (`COMMIT` succeeded).
- **Production data/grants integrity (before = after):** tenants `11`, legal entities `10`, businesses `11`, tenant memberships `23`, access permission grants `22` (active `18`, revoked `4`), permissions `107`, storefronts `2`, recruitment openings `10`, audit events `4,825`, business statuses `active: 11`, tenant statuses `active: 11`, business activation requests `3` — **exact match, no unintended production business/ grant changes**.
- **Postflight verification (all PASS):**
  - Lifecycle functions present: `transition_business_lifecycle_status`, `transition_tenant_lifecycle_status`, `business_lifecycle_impact_counts`, `tenant_lifecycle_impact_counts`, `storefront_hierarchy_active`, `organisation_lifecycle_scope_active`, `user_has_tenant_root_lifecycle_authority`, `current_actor_may_manage_lifecycle`.
  - Business status constraint accepts `suspended`; tenant constraint remains `active/suspended`.
  - `bomi_app` has EXECUTE on transition/preview/storefront-gate/actor-lifecycle functions; `PUBLIC` does not; internal authority helper denied to `bomi_app`/`PUBLIC`.
  - Worker ownership: `notification_claim_due` owned by `bomi_notification_owner`; `claim_ai_task_run` owned by `bomi_ai_task_worker_owner`; worker roles retain EXECUTE; `bomi_app` denied; lifecycle scope helper executable by both owners; both claim function definitions contain the lifecycle filter.
  - `authorised_tenant_labels` contains recovery-path authority check.
  - FORCE RLS verified on all 8 protected tables (`businesses`, `tenants`, `legal_entities`, `commerce_storefronts`, `recruitment_openings`, `commerce_notifications`, `ai_task_runs`, `audit_events`).
  - Permission count unchanged (`107`); no new permission codes or grant backfills.

---

## 4. Production Functional Acceptance Results — 33/33 PASS

Evidence file: `.local/bl-03-production-acceptance.json` (local, gitignored). Executed against live Render API, live Vercel PWA and hosted Supabase using existing disposable verification tenants only.

### 4.1 Deployment / Health
- Render exact commit `f1995e1...` live; PWA live and protected route redirect verified.

### 4.2 Authority & Security
- Unauthenticated lifecycle preview `401`; business-scoped admin preview/transition `403 permission_denied`; ordinary member preview/tenant preview `403`; existing revoked-grant user `403`.
- Cross-tenant admin request to Tenant A `403 tenant_not_authorised`; Tenant A admin targeting another tenant's business `404 business_not_found`.
- Live grant creation `201` → tenant-root preview `200` → grant revocation `200` → immediate preview/transition denial `403 permission_denied`.

### 4.3 Business Lifecycle (Disposable Tenant A)
- Last-active-business preview returned `willLeaveZeroActiveBusinesses: true`, `activeBusinessesTotal: 1`, `activeBusinessesRemainingAfter: 0`, and explicit warnings about zero remaining active businesses and no automatic tenant suspension.
- Suspend `POST`/`PATCH /api/v1/organisation/businesses/:id/status` returned `200` (`active → suspended`); tenant stayed `active`; storefront remained `published`; recruitment opening remained `published`; active grants unchanged.
- Explicit `business_lifecycle_status_changed` audit row verified with actor, previous/next status and reason; idempotent repeat returned `alreadyApplied: true` with no duplicate lifecycle audit row.
- Suspended business excluded from operating contexts.
- Reactivation `200` (`suspended → active`) restored public storefront and recruitment availability and worker claims.

### 4.4 Non-Destructive Public Storefront & Recruitment
- Active baseline: catalogue, product, policies, site-content and recruitment status/opening all `200`.
- During business suspension: all 11 storefront/recruitment endpoints (catalogue, product, policies, site-content, quotes, orders, payment intents, recruitment status, openings, opening detail, applications) returned customer-safe `404 storefront_unavailable`; suspended recruitment intake recorded `0` applications.
- After reactivation: catalogue/opening restored `200`; recruitment application returned `201` with `APP-...` reference.
- During tenant suspension: all 10 tested storefront/recruitment endpoints returned `404 storefront_unavailable`; publication/opening state preserved.

### 4.5 Worker Gating
- Active business/tenant: notification claim probe claimed controlled test notification; AI worker probe claimed queued run for the disposable business.
- Suspended business: notification and AI claims returned no work; queued notification preserved (`status: queued`, `attempt_count: 0`).
- Suspended tenant: notification and AI claims returned no work.
- After business/tenant reactivation: both notification and AI claims resumed (probes run inside rolled-back transactions; no production queue state altered).

### 4.6 Tenant Suspension & Authenticated Recovery
- Tenant preview reported counts (`activeLegalEntities: 1`, `activeBusinesses: 1`, `activeMemberships: 6`, published storefront/opening counts) and required blocking/non-destructive/recovery warnings.
- Tenant suspend `200` (`active → suspended`); business/storefront/opening state preserved.
- Session payload while suspended: tenant-root admin `tenantStatus: suspended`, `canRecoverSuspendedTenant: true`, tenant name, `operatingBusinessId: null`, `displayName: null`; ordinary/business-scoped admins `canRecoverSuspendedTenant: false`.
- `/api/v1/tenants` included suspended tenant only for tenant-root admin; ordinary member did not see it; `/auth/operating-contexts` returned empty.
- Ordinary API routes and business lifecycle APIs returned `403 tenant_suspended` for both ordinary and tenant-root callers; allow-listed tenant profile read and tenant recovery preview remained available; ordinary tenant profile read denied `403 tenant_suspended`.
- Ordinary and business-scoped admin tenant reactivation attempts denied `403`.
- Tenant-root admin reactivated tenant through authenticated `PATCH /api/v1/organisation/tenant/status` (`200`, `suspended → active`); session restored `active`, operating context restored, public storefront/recruitment restored, workers resumed, and `tenant_lifecycle_status_changed` audit row verified.

### 4.7 Sibling Continuity & Terminal Archival (Disposable IMPL-018 Tenant)
- Suspend `BL-01 Model A Verify Ops (disposable)` (`307ba7bd...`) `200`; siblings `Pilot Hosted` (`25aec17c...`) and `BL01 Model A 20270101231346` (`04a8ca3c...`) remained `active`.
- Operator `/auth/operating-contexts` excluded suspended business and retained sibling; sibling session `/auth/session` with sibling operating context `200`; suspended business context `403`.
- Reactivation restored both sibling contexts.
- Dedicated disposable business `BL01 Model A 20270101231346` (`04a8ca3c-f33b-47db-ad70-87c65bdba723`) archived via `PATCH` (`active → archived`) with preview terminal warning: `200`; archived terminal transitions to `active`/`suspended` returned `409 business_archived_terminal`; repeat archived `200 alreadyApplied: true`; preview after archive `transitionAllowed: false`; audit row verified; siblings remained `active`. This dedicated disposable business is intentionally retained `archived` for terminal-state verification.

### 4.8 Regression Checks
- **BL-02:** reversible tenant profile update/restore `200`; profile status mutation `400`; business-scoped admin and ordinary profile update `403`; profile history `200`.
- **BL-01:** business activation list `200`; ordinary and business-scoped admin activation creation denied `403`.
- **CI-03:** module activations `200`, module permission grants `200`, effective permissions `200` including `access.manage_grants`.
- **MB-WP09:** tenant-wide operating contexts/effective business-scoped listing correctly restricted to the admin's Pilot Hosted business only.
- **MB-WP11:** cross-tenant lifecycle inspection denied `403 tenant_not_authorised` in both directions.

### 4.9 Cleanup / Reconciliation
- Temporary recruitment opening, temporary test application, and temporary controlled notification row deleted successfully (`ok: true`).
- Temporary grant remains `revoked`; Tenant A tenant/business restored `active`; IMPL-018 siblings active; only dedicated disposable `BL01 Model A 20270101231346` remains intentionally `archived`.
- Verification-tenant reconciliation: Tenant A active with `Hosted Assurance Business` active; IMPL-018 active with `Pilot Hosted` + `BL-01 Model A Verify Ops (disposable)` active and `BL01 Model A 20270101231346` archived; `0` leftover `bl03-prod-*` openings/applications; Tenant A SMS notification count `0`.

### 4.10 D Sams & Acme Unchanged
- Dynamic snapshot of all `206` public tables carrying `tenant_id` for D Sams tenant `b98b020f-3696-4309-bf8d-30870d0890fa` taken before and after all production checks: **0 changed tables**. D Sams and Acme businesses both remain `active`; 10 recruitment openings and storefront unchanged.

---

## 5. Closure

- **Outstanding defects / genuine blockers:** **None.**
- **BL-03 status:** **PRODUCTION ACCEPTED / CLOSED.**
- **Next programme package:** **BL-04 — Final Multi-Business End-to-End Lifecycle Integration & Acceptance** (not started in this release).
- **Local closure commit:** this documentation record is committed locally only; no post-release commit was pushed, so `origin/main` and deployed Render/Vercel builds remain the exact accepted production commit `f1995e1f2f7e16136cca4345c11cc6c516e6db72`.
