# BOMI — BL-03 Business & Tenant Lifecycle Management Local Implementation & Acceptance Report

**Superseding Production Status (2027-01-02):** **PRODUCTION ACCEPTED / CLOSED** at commit `f1995e1f2f7e16136cca4345c11cc6c516e6db72` with migration `0098` applied to hosted Supabase `wadhuazwjgyvdcfceunu` (SHA-256 `03725af4...efef9a`), Render `dep-dcs50j3ncjis73cdldt0`, Vercel `dpl_GG9npHCbNL7jVZpV4QSMyDGpw8hJ` — see `BOMI-BL-03-PRODUCTION-ACCEPTANCE-AND-CLOSURE-001.md`. Local acceptance evidence below is preserved verbatim.  
**Document ID:** `BOMI-BL-03-BUSINESS-AND-TENANT-LIFECYCLE-LOCAL-ACCEPTANCE-REPORT-001`  
**Date (UTC):** 2027-01-02  
**Programme:** Company Identity, Business Activities and Lifecycle — BL-03  
**Baseline Commit:** `e877d6d` (`docs(bl-01,bl-02): record production acceptance and closure for BL-01, BL-02 and BL01-PROD-001`)  
**Migration Authored (Local Only — NOT Applied to Hosted):** `database/migrations/0098_bl_03_business_and_tenant_lifecycle.sql`  
**Migration SHA-256:** `03725af4beb3e145125d057cbcf995c76a9a95c96ec0fdfe43c10cd3b9efef9a`  
**Execution Boundary:** Local implementation, local disposable PostgreSQL 16 and 17 verification, automated HTTP/RLS/worker tests, builds, documentation and local git commit only. **No hosted Supabase DDL/DML, no production data or permission changes, no `git push`, no Render/Vercel deployment, no credential or environment-variable changes, and no `DSams Oven & Table/` or `zList` edits were performed.**

---

## 1. Approved Owner Decisions Implemented

| Decision | Binding Requirement | Implementation Evidence |
|---|---|---|
| **Decision 1** | Tenant-root administrators may suspend or archive the last active business in an active tenant. Preview must explicitly warn that zero active businesses will remain. The tenant is not auto-suspended and the operation is not blocked. | `bomi.business_lifecycle_impact_counts` returns `active_businesses_total`; server preview computes `active_businesses_remaining_after`, `will_leave_zero_active_businesses`, and explicit warnings. Verified in BL-03 Tests 3 and 9 including actual suspend/archive of the last active business while `tenants.status` stays `active`. |
| **Decision 2** | Suspension/archival is non-destructive. Public storefront lookup/catalogue/quote/checkout/order and public recruitment listings/intake return customer-safe unavailable responses. Publication state, opening status, records and grants are preserved; reactivation restores availability from preserved state. | `bomi.storefront_hierarchy_active(uuid)` centrally gates `StorefrontRequestRunner` before any public storefront/payment/recruitment handler; it reads parent business and tenant status without mutating `commerce_storefronts.publication_state`, `recruitment_openings.status`, grants or records. Verified in BL-03 Tests 3, 6, 7 and 9 across catalogue, catalogue detail, policies, site content, quotes, orders, payment intents, recruitment status/openings/opening and applications. |
| **Lifecycle scope** | Business `active ↔ suspended`, `active → archived`, `suspended → archived`; `archived` terminal. Tenant `active ↔ suspended`. No new legal-entity lifecycle API/statuses. | `businesses_status_check` expanded to `active/suspended/archived`; `tenants.status` remains `active/suspended`; transition functions reject invalid/terminal transitions (`22023`/`23514`). Existing legal entity lifecycle remains untouched and is protected against archival while non-archived child businesses exist (`23514`). |
| **Authority** | Tenant-root only via existing permission codes (`access.manage_grants` or `shared.manage_organisation` at tenant root); no new permission codes or grant backfills; business-scoped admins and ordinary members denied; revoked grants lose authority immediately; cross-tenant inspection/mutation blocked. | `bomi.user_has_tenant_root_lifecycle_authority`, `bomi.current_actor_may_manage_lifecycle`; all lifecycle RPCs are `SECURITY DEFINER`, locked and audited. Verified positive tests for both existing permission codes and negative matrix in BL-03 Tests 2, 7 and 8. Zero new permission codes seeded (permission row count unchanged). |
| **Recovery without auth bypass** | Suspended tenants block ordinary API operations including `X-Tenant-Id`; only allow-listed recovery routes remain available (`auth/session`, `organisation/tenant` read, tenant lifecycle preview/status); reactivation works via authenticated tenant-root recovery route without direct SQL. | `openAuthorisedSession` returns `tenant_suspended` unless explicitly allow-listed; `OrganisationController` allow-lists only tenant profile read, tenant lifecycle preview and tenant status transition; `AuthController.session` is allow-listed and reports `tenantStatus`, `canRecoverSuspendedTenant`, `tenantLegalName`, `operatingBusinessId: null` and `displayName: null` while suspended. Verified in BL-03 Test 7. |
| **Security invariants** | Preserve strict RLS, FORCE RLS, tenant isolation, BL-02 immutability and worker least privilege. | New terminal/legal-entity integrity checks run ahead of BL-02 immutability; `bomi_app` direct status mutations remain blocked (`42501` for active business/tenant, `23514` for terminal/archived rules). FORCE RLS verified on businesses, tenants, legal entities, storefronts, recruitment openings, notifications, AI runs and audit events. Worker function ownership/ACLs preserved after `0098` redefinitions. |

---

## 2. Database Migration (`0098`)

**File:** `database/migrations/0098_bl_03_business_and_tenant_lifecycle.sql` (897 lines)

### 2.1 Changes

- Expands `public.businesses.status` CHECK to `active/suspended/archived` using an idempotent dynamic constraint replacement (`\mstatus\M` Postgres word-boundary match).
- Adds tenant-root lifecycle authority helpers (`bomi.user_has_tenant_root_lifecycle_authority`, `bomi.current_actor_may_manage_lifecycle`).
- Replaces `bomi.authorised_tenant_labels(uuid)` so tenant-root administrators can discover their suspended tenant for sign-in/recovery while ordinary members and business-scoped admins only see active tenants.
- Adds `bomi.storefront_hierarchy_active(uuid)` for non-destructive public availability gating.
- Adds `bomi.organisation_lifecycle_scope_active(uuid,text,uuid)` for background worker lifecycle checks (tenant active + scope mapped through `bomi.scope_business_id` for business/brand/branch/location; legal-entity scope remains tenant-gated).
- Hardens `bomi.enforce_organisation_profile_update()` for terminal archived business status, legal-entity child-business archive protection, and preserved BL-02 `bomi_app` immutability.
- Adds locked, idempotent, audited `bomi.transition_business_lifecycle_status(uuid,text,text)` and `bomi.transition_tenant_lifecycle_status(text,text)`:
  - `FOR UPDATE` row locks; idempotent repeat returns `already_applied = true` with no audit write.
  - Business transitions reject while tenant is suspended (`42501`); archived is terminal (`23514`); invalid status (`22023`); missing/cross-tenant business (`P0002`).
  - Explicit audit rows `business_lifecycle_status_changed` / `tenant_lifecycle_status_changed` include actor, previous/next status, changed fields, previous values and optional reason.
- Adds read-only impact count functions `bomi.business_lifecycle_impact_counts(uuid)` and `bomi.tenant_lifecycle_impact_counts()` (tenant-root admin only, tenant-local only, boundedcounts).
- Redefines `bomi.notification_claim_due(integer,integer)` and `bomi.claim_ai_task_run(text,integer)` to skip work for suspended/archived business scopes and suspended tenants while preserving queued work.
- Explicit least-privilege `REVOKE`/`GRANT` statements for all new/updated functions, including conditional `EXECUTE` grants to `bomi_notification_owner` and `bomi_ai_task_worker_owner` when those roles exist.

### 2.2 PostgreSQL 16 & 17 Migration Verification

Command: `pnpm test:bl-03-migrations`  
Script: `scripts/database/verify-bl-03-migrations.mjs`  
Dedicated disposable schema bundle: `scripts/database/bl-03-disposable-schema.mjs` (101 pre-0098 files including full storefront, recruitment settings, notification and AI provider infrastructure objects; `0098` applied last).

| Engine | Result |
|---|---|
| **PostgreSQL 16.16** | Pre-0098 101-file apply PASS; pre-state assertions PASS; `BEGIN/ROLLBACK` clean PASS; `BEGIN/COMMIT` clean PASS; ownership/ACL/FORCE RLS PASS; idempotent re-apply PASS (6/6) |
| **PostgreSQL 17.12** | Pre-0098 101-file apply PASS; pre-state assertions PASS; `BEGIN/ROLLBACK` clean PASS; `BEGIN/COMMIT` clean PASS; ownership/ACL/FORCE RLS PASS; idempotent re-apply PASS (6/6) |

Total: **12/12 PASS**. Verified after re-apply: `notification_claim_due` remains owned by `bomi_notification_owner`, `claim_ai_task_run` remains owned by `bomi_ai_task_worker_owner`, worker caller roles retain EXECUTE, `bomi_app`/PUBLIC do not, worker definitions contain lifecycle filters, and permission catalogue row count is unchanged.

---

## 3. Backend API, Session & Worker Changes

- **Lifecycle APIs (`apps/server/src/api/organisation.controller.ts`):**
  - `GET /api/v1/organisation/businesses/:id/lifecycle-preview?targetStatus=active|suspended|archived`
  - `PATCH /api/v1/organisation/businesses/:id/status` `{ status, reason? }`
  - `GET /api/v1/organisation/tenant/lifecycle-preview?targetStatus=active|suspended`
  - `PATCH /api/v1/organisation/tenant/status` `{ status, reason? }`
- **Application logic (`apps/server/src/modules/organisation/application/organisation-lifecycle.ts`):** preview count computation, last-active warnings, terminal warnings, idempotency/error mapping (`403 permission_denied`, `403 tenant_suspended`, `404 business_not_found`/`tenant_not_found`, `409 business_archived_terminal`, `400 validation_failed`).
- **Validation/contracts:** lifecycle Zod schemas in `packages/validation/src/core-api.ts`; `tenant_suspended` added to `TenantAccessFailureReason` in `packages/contracts/src/index.ts`.
- **Suspended-tenant session enforcement:** `AuthorisedSession` gains `tenantStatus` and narrow `allowSuspendedTenant` option; `AuthorisedRequestRunner` maps `tenant_suspended`. Only `GET /auth/session`, `GET /organisation/tenant`, and tenant lifecycle preview/status routes opt in; all other routes return `403 tenant_suspended`.
- **Session payload (`AuthController.session`):** returns `tenantStatus`, `canRecoverSuspendedTenant`, `tenantLegalName`; `operatingBusinessId` and `displayName` are `null` while tenant is suspended; `displayName` is only resolved while tenant is active.
- **Public gate (`StorefrontRequestRunner`):** after credential, nonce and rate-limit checks, calls `bomi.storefront_hierarchy_active` inside the storefront transaction and returns customer-safe `404 storefront_unavailable` when parent business or tenant is not active. Applies to both storefront commerce and public recruitment controllers.
- **Revoked-grant immediate loss:** lifecycle authority is resolved from active grant rows on every request; BL-03 Test 8 revokes a tenant-root grant via the existing grant API and immediately confirms preview/transition/tenant status are denied (`403`/SQL `42501`).

---

## 4. PWA Changes

- **`/management/organisation`** (`apps/web/src/app/(app)/management/organisation/page.tsx`, `OrganisationProfileManager.tsx`, `OrganisationLifecycleControls.tsx`):
  - Tenant-root (`access.manage_grants` or `shared.manage_organisation`) sees business suspend/reactivate/archive and organisation suspend/reactivate controls.
  - Preview panel displays server warnings, including last-active-business zero-remaining warning, terminal archive warning, non-destructive preservation warning and recovery warning; confirmation requires explicit preview; archived business shows terminal message only.
  - Optional reason input is sent with lifecycle transition.
- **Contextual suspended-tenant recovery (`OrganisationSuspendedScreen.tsx`, `(app)/layout.tsx`):**
  - Layout renders standalone recovery screen without `AppFrame` when `tenantStatus === "suspended"`, preserving tenant legal-name label.
  - Tenant-root administrators see **Reactivate organisation** calling `PATCH /api/bomi/organisation/tenant/status`; ordinary members see denial/contact guidance only.
- **Operating business context (`app-session.server.ts`, `BusinessContextSwitcher.tsx`, `AppFrame*`):**
  - Detects stored operating-business cookie no longer present in active operating contexts for the current tenant (`selectedBusinessUnavailable`), clears the stale cookie via new `DELETE /api/session/operating-context`, displays a clear notice, and computes effective permissions without the unavailable business ID.
  - App session while suspended returns tenant status/recovery flag and no operating business/permissions.
- **Proxy allow-list (`/api/bomi/[...path]/route.ts`):** PATCH allowed for `organisation/tenant/status` and `organisation/businesses/:id/status` (with existing CSRF marker/origin/content-type protections).
- **Permission helper (`onboarding-permissions.ts`):** `hasTenantRootLifecycleAuthority` requires tenant-scoped (`scope_type = 'tenant'`, `scope_id == null`) `access.manage_grants` or `shared.manage_organisation`.

---

## 5. Acceptance Test Suite (Dedicated BL-03)

**Test spec:** `apps/server/test/bl-03-business-tenant-lifecycle-http-database.spec.ts`  
**Runner:** `scripts/database/run-bl-03-http.mjs` (`pnpm test:bl-03`) — fresh disposable Docker PostgreSQL, full BL-03 schema bundle, NestJS HTTP app, direct `bomi_app` SQL, notification/AI worker login roles.

| Test | Coverage | Result on PG16 / PG17 |
|---|---|---|
| 1 | FORCE RLS on 8 protected tables; expanded status constraint; `bomi_app` direct business/tenant/legal-entity status mutation blocked; legal entity archive blocked while active child business remains | PASS / PASS |
| 2 | Unauthenticated, business-scoped admin, ordinary member, cross-tenant admin, cross-tenant business ID, operating-business header non-elevation; positive preview for both `access.manage_grants` and `shared.manage_organisation`; impact counts | PASS / PASS |
| 3 | Business `active → suspended → active`; last-active warning; non-destructive preservation of publication/opening/grant/task; audit payload; idempotent repeat; concurrent same-target locking (one change + one replay); invalid status | PASS / PASS |
| 4 | `active → archived`; archived terminal rejection (`409 business_archived_terminal`); idempotent archived repeat; preview terminal state; legal entity archive protection | PASS / PASS |
| 5 | Notification and AI worker claims active, blocked on suspended business, preserved queued, restored on reactivation; `bomi_app` direct worker RPC denied | PASS / PASS |
| 6 | Public storefront (catalogue/detail/policies/site-content/quotes/orders/payment intents) and recruitment (status/openings/detail/applications) available; unavailable (`404 storefront_unavailable`) on business suspension with publication/opening state preserved; restored on reactivation including intake | PASS / PASS |
| 7 | Tenant suspend/reactivate via recovery routes; tenant preview warnings/counts; suspended session payload and recovery flags; restricted tenant discovery; operating contexts empty; ordinary APIs blocked (`403 tenant_suspended`); tenant profile read allow-list; direct business transition rejected (`42501`); public unavailable; workers blocked; ordinary/business admin reactivation denied; reactivation audit and restoration | PASS / PASS |
| 8 | Revoked tenant-root grant loses preview/transition/tenant-status authority immediately (`403`/`42501`); no status mutation; audit history retained | PASS / PASS |
| 9 | Last-active-business archive preview warning; `suspended → archived`; publication/opening/grant/task preserved; public unavailable; archived terminal; archived worker work never claimed | PASS / PASS |

**Executed results:**
- `pnpm test:bl-03` on PostgreSQL 16.16 — **PASS, 9/9 tests, 1 suite**
- `BOMI_BL03_PG_VERSION=17 pnpm test:bl-03` on PostgreSQL 17.12 — **PASS, 9/9 tests, 1 suite**

---

## 6. G1–G8 Gate Matrix

| Gate | Requirement | Verification Evidence | Status |
|---|---|---|---|
| **G1 — Lifecycle scope & authority** | Business `active↔suspended`, `active/suspended→archived`, archived terminal; tenant `active↔suspended`; tenant-root only via existing permission codes; no new codes/backfills. | `0098` functions; BL-03 Tests 2, 3, 4, 7, 9; migration verifier permission count unchanged; PG16/PG17 9/9 each. | **PASS** |
| **G2 — Last-active warning** | Preview explicitly warns zero active businesses and tenant is not auto-suspended or blocked. | BL-03 Test 3 (suspension of last active business) and Test 9 (archival preview + operation); tenant remains active in DB. | **PASS** |
| **G3 — Non-destructive public availability** | Storefront lookup/catalogue/quote/checkout/order and recruitment listings/intake return customer-safe unavailable; preserved state restores on reactivation. | `StorefrontRequestRunner` gate; BL-03 Tests 6, 7, 9 covering all listed public endpoints; publication/opening/grant records preserved. | **PASS** |
| **G4 — Suspended tenant recovery & ordinary blocking** | Ordinary API operations including `X-Tenant-Id` blocked; only allow-listed recovery routes work; tenant-root recovery works without direct SQL; session payload contextual. | `AuthorisedSession` + controllers; BL-03 Test 7 session/payload/route/allow-list/denial/reactivation assertions. | **PASS** |
| **G5 — Worker lifecycle gating** | Notification and AI workers do not claim suspended/archived business or suspended-tenant work; queued work preserved and resumes. | `0098` `notification_claim_due`/`claim_ai_task_run`; BL-03 Tests 5, 7, 9; migration verifier ownership/ACL checks on PG16/PG17. | **PASS** |
| **G6 — Security, RLS & integrity** | Strict/FORCE RLS preserved; BL-02 `bomi_app` immutability preserved; legal entity status protection; cross-tenant isolation; revoked grant immediate denial; no auth bypass. | BL-03 Tests 1, 2, 7, 8; migration verifier FORCE RLS check; `pnpm test:isolation` PASS; `pnpm test:bl-01-02` 13/13 PASS. | **PASS** |
| **G7 — Audit, idempotency & concurrency** | All transitions audited with actor/previous/next/reason; repeats idempotent with no duplicate audit; concurrent same-target transitions lock safely. | BL-03 Tests 3, 4, 7, 8, 9 audit assertions and concurrent request assertion. | **PASS** |
| **G8 — Regression, quality & builds** | BL-01/BL-02, CI-03, MB-WP11/MB-WP09, storefront, recruitment, isolation, typecheck, lint, unit tests and builds pass. | Commands/results in §7 below. | **PASS** |

---

## 7. Regression & Quality Evidence

| Command | Observed Result |
|---|---|
| `pnpm test:bl-03-migrations` | **PASS** — 12/12 checks (PG 16.16 & 17.12: pre-schema, rollback, commit, ownership/ACL/RLS, idempotent re-apply) |
| `pnpm test:bl-03` | **PASS** — 1 suite / 9 tests on PG16.16 |
| `BOMI_BL03_PG_VERSION=17 pnpm test:bl-03` | **PASS** — 1 suite / 9 tests on PG17.12 |
| `pnpm test:bl-01-02` | **PASS** — 1 suite / 13 tests |
| `pnpm test:ci-03` | **PASS** — 1 suite / 11 tests |
| `pnpm test:multi-business-tranche2` | **PASS** — 2 suites / 18 tests (includes MB-WP11 isolation/audit) |
| `pnpm test:multi-business-tranche3` | **PASS** — 8 suites / 69 tests (includes MB-WP09/scoping/outbox/CI-03 post-activation activity) |
| `pnpm test:storefront-disposable` | **PASS** — 149/149 SQL checks; 5/5 Jest suites, 30/30 tests |
| Recruitment disposable HTTP (`node scripts/database/recruitment-63838-disposable-test.mjs`) | **PASS** — 1 suite / 7 tests |
| `pnpm test:isolation` | **PASS** — `session lifecycle: passed`; `tenant isolation: passed` |
| `pnpm typecheck` / `pnpm db:validate` | **PASS** — 9/9 workspace projects; Prisma schema valid |
| `pnpm lint` | **PASS** — 0 errors (1 pre-existing warning in unchanged `StorefrontImage.tsx`) |
| `pnpm test` | **PASS** — 146/146 active suites, 676/676 tests (33 env-gated suites skipped) |
| `pnpm --filter @bomi/server... build` | **PASS** |
| `pnpm --filter @bomi/web build` | **PASS** — Next.js 15.5.29 production build, including `/management/organisation` |

### 7.1 Disposable Harness Drift Corrected During Regression

During BL-03 regression the following pre-existing disposable-test drift / time-dependent fixture issues were encountered and corrected so the relevant regression suites exercise the current server/schema truthfully:

1. `scripts/database/storefront-commerce-schema.mjs` now appends `0092`, `0093` and `0098` so storefront HTTP integration tests have the lifecycle storefront gate and its `bomi.scope_business_id` dependency.
2. `scripts/database/storefront-commerce-disposable-test.mjs` corrected the stale pre-notification schema split point, updated stale commerce-permission counts to the current schema (15 base / 17 with INT-01), and applied the existing WP1/INT-01 payment bundles to the main disposable fixture because current storefront order code requires the payment columns they introduce.
3. `apps/server/src/modules/commerce/application/commerce.integration.spec.ts` replaced a hard-coded `2026-12-21` delivery-slot date (already in the past) with a dynamically computed next Monday timestamp.
4. `scripts/database/recruitment-63838-disposable-test.mjs` now includes `0098` in both its fresh and existing-schema paths.
5. `scripts/database/core-api-http-disposable-schema.mjs` and `scripts/database/forms-disposable-schema.mjs` now include `0098` last.

These are test-harness-only corrections; no production runtime behaviour or unrelated application feature was redesigned.

---

## 8. Files Changed / Added

### New files

| File | Purpose |
|---|---|
| `database/migrations/0098_bl_03_business_and_tenant_lifecycle.sql` | BL-03 migration: lifecycle functions, storefront/worker gates, trigger hardening, explicit grants. |
| `apps/server/src/modules/organisation/application/organisation-lifecycle.ts` | Lifecycle previews, transitions, error mapping and warnings. |
| `apps/server/test/bl-03-business-tenant-lifecycle-http-database.spec.ts` | Dedicated HTTP/DB/RLS/worker acceptance suite (9 tests). |
| `scripts/database/bl-03-disposable-schema.mjs` | Dedicated 102-file BL-03 disposable schema bundle. |
| `scripts/database/run-bl-03-http.mjs` | Disposable PG runner for BL-03 HTTP suite (PG16/17 selectable). |
| `scripts/database/verify-bl-03-migrations.mjs` | PG16/PG17 apply/rollback/idempotent/ACL/FORCE RLS migration verifier. |
| `apps/web/src/components/management/OrganisationLifecycleControls.tsx` | `/management/organisation` lifecycle preview/confirm controls. |
| `apps/web/src/components/app-frame/OrganisationSuspendedScreen.tsx` | Suspended-tenant recovery screen with tenant-root reactivate action. |
| `docs/implementation/BOMI-BL-03-BUSINESS-AND-TENANT-LIFECYCLE-LOCAL-ACCEPTANCE-REPORT-001.md` | This report. |

### Modified files

- **Server/contracts/validation:** `apps/server/src/api/auth.controller.ts`, `apps/server/src/api/organisation.controller.ts`, `apps/server/src/infrastructure/database/authorised-request-runner.ts`, `authorised-session.ts`, `authorised-session.spec.ts`, `apps/server/src/infrastructure/storefront/storefront-request-runner.ts`, `packages/contracts/src/index.ts`, `packages/validation/src/core-api.ts`.
- **Web/PWA:** `apps/web/src/app/(app)/layout.tsx`, `apps/web/src/app/(app)/management/organisation/page.tsx`, `apps/web/src/app/api/bomi/[...path]/route.ts`, `apps/web/src/app/api/session/operating-context/route.ts`, `apps/web/src/components/app-frame/AppFrame.tsx`, `AppFrameClient.tsx`, `BusinessContextSwitcher.tsx`, `apps/web/src/components/management/OrganisationProfileManager.tsx`, `apps/web/src/lib/app-session.server.ts`, `apps/web/src/lib/onboarding-permissions.ts`.
- **Disposable test harnesses/package script:** `package.json`, `scripts/database/core-api-http-disposable-schema.mjs`, `scripts/database/forms-disposable-schema.mjs`, `scripts/database/storefront-commerce-schema.mjs`, `scripts/database/storefront-commerce-disposable-test.mjs`, `scripts/database/recruitment-63838-disposable-test.mjs`, and the test-only date fix in `apps/server/src/modules/commerce/application/commerce.integration.spec.ts`.

---

## 9. Release Readiness & Deployment Hold

**Local status:** BL-03 implementation, dedicated PG16/PG17 acceptance, worker gating, storefront/recruitment gating, regression and quality gates are **PASS — release-ready for owner review**.

**Not authorised / not performed:** migration `0098` has **not** been applied to hosted Supabase; no hosted data or permission mutation; no GitHub push; no Render or Vercel deployment; no credential/environment-variable changes; no production smoke; no changes to `DSams Oven & Table/` or `zList`.

### When Separate Production Authorization Is Granted

1. **Preflight (read-only):** confirm hosted migration head includes `0097`, required notification/AI owner roles exist, and `businesses`/`tenants` RLS remains forced.
2. **Backup/PITR checkpoint** immediately before apply.
3. **Apply `0098`** in one transaction as the migration owner. It is additive/idempotent: no new permission codes, no grant backfills, no destructive data change.
4. **Post-flight verify:** business status constraint accepts `suspended`; transition/preview functions and explicit grants exist; worker functions retain `bomi_notification_owner` / `bomi_ai_task_worker_owner` ownership and worker-only EXECUTE; FORCE RLS remains enabled; `bomi_app` still cannot directly mutate lifecycle status.
5. **Deploy** Render API and Vercel PWA from the authorised commit.
6. **Controlled non-destructive smoke** in a designated verification tenant (never live customer records): preview last-active warning, suspend/reactivate business, verify storefront/recruitment unavailable/restored, suspend/reactivate tenant via recovery route, verify ordinary member denied while suspended, verify revoked-grant denial, then ensure no active verification suspension remains.

### Residual Risks / Notes

- Approved Decision 1 intentionally permits leaving an active tenant with zero active businesses; UI/API warn explicitly but do not block.
- Public availability is derived from parent status and preserved publication/opening state; no destructive mutation is performed on storefront or recruitment records.
- The recovery screen and business context switcher were verified through TypeScript, ESLint, unit tests and production Next.js build; no new browser E2E Playwright run was executed in this local BL-03 gate.
- Full-repo `pnpm format:check` reports pre-existing warnings/errors in unrelated files and untracked artefacts; BL-03 new files passed Prettier formatting individually.
