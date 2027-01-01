# BL-01 Production Blocker Remediation (`BL01-PROD-001`) — Local Acceptance Report & Production Runbook

- **Defect ID:** `BL01-PROD-001`
- **Authorised Decision:** **Option A** — Extend existing tenant-root `access.manage_grants` authority to initiate, confirm, link, and provision Model A and Model B business activations (preserving compatibility with explicit tenant-root `shared.initiate_business_activation`).
- **Base Production Commit:** `9617d573b3c09fa3f8d7d8d9a3bc0ce2c925b172` (migration `0096` live on hosted Supabase; BL-02, CI-03, MB-WP11, MB-WP09 accepted).
- **Release State:** **PRODUCTION ACCEPTED / CLOSED** (2 Jan 2027). Deployed and verified across hosted Supabase (`wadhuazwjgyvdcfceunu`), GitHub (`origin/main` `296214ae22cbbf63167b47e1bd8b9a310acc672d`, CI `4/4` green), Render (`dep-dcs323c0916s73c99ou0`), and Vercel (`MazUCDMT1koUmhfAZXKDFvgx4XCL`). Canonical closure record: `docs/implementation/BOMI-BL-01-BL-02-PRODUCTION-ACCEPTANCE-AND-CLOSURE-001.md`.

---

## 1. Root Cause

Migration `0096_bl_01_02_onboarding_and_profile_management.sql` and `apps/server/src/modules/organisation/application/business-activation.ts` gated Model A and Model B business activation exclusively on `shared.initiate_business_activation`:

1. `createBusinessActivationRequest()` required tenant-root `shared.initiate_business_activation`.
2. RLS policies `business_activation_requests_insert` / `business_activation_requests_update`, helper `bomi.actor_may_initiate_business_activation()`, `bomi.model_a_starter_self_grant_allowed(...)`, `bomi.enforce_grant_administration()`, and `SECURITY DEFINER` function `bomi.provision_independent_tenant_for_initiator(text)` all required `shared.initiate_business_activation`.
3. In production, `0` user accounts hold `shared.initiate_business_activation`, and neither tenant bootstrap nor `POST /api/v1/access-grants` (which targets `access_permission_grants` for `access.manage_grants`) grants `shared.initiate_business_activation`. Consequently, authorised tenant-root administrators received `403 permission_denied` on `POST /api/v1/business-activations`.
4. Separately, two pre-existing unused imports in `apps/server/src/modules/organisation/application/revoke-module-permission-grant.ts` caused `pnpm lint` (`foundation / verify`) to fail.

---

## 2. Permission Decision Implemented (Option A)

One consistent authorisation rule is enforced across the database, server application, and PWA layers:

- **Authorised:** An authenticated, active tenant member holding an active (`status = 'active'`) tenant-root (`scope_type = 'tenant' AND scope_id IS NULL`) `access.manage_grants` grant in `public.access_permission_grants` for the active session tenant (`bomi.current_tenant_id()`), or an active tenant-root `shared.initiate_business_activation` grant in `public.module_access_grants` for the same tenant.
- **Strictly Denied:**
  - Business-scoped `access.manage_grants` holders (`scope_type = 'business'`).
  - Revoked or inactive grants (`status <> 'active'`).
  - Ordinary tenant members without tenant-root grant authority.
  - Unauthenticated callers (`401`).
  - Cross-tenant callers or callers supplying another tenant's ID or an operating-business header (`X-Bomi-Operating-Business-Id`).
- **Unchanged invariants:** No new permission codes, no automatic permission backfills, no promotion of business-scoped admins to tenant-root admins, no changes to owner-confirmation, Model A onboarding/legal-entity ownership, Model B bootstrap permissions (`access.manage_grants`, `workflow.read`, `workflow.submit`, never `workflow.approve`), or default industry-module activation.

---

## 3. Database Migration (`0097`)

- **File:** `database/migrations/0097_bl_01_tenant_root_activation_authority.sql`
- **SHA-256:** `656bb2cce9590ec89e12091b752a5d1169286d5529723e6a252351f434066812`
- **Migration `0096` status:** Untouched (`025f619a8a2c9b904c0b8f396d0f8a6861da1930100f5f5e81568fee72b62057`).
- **Why required:** Both RLS policies on `public.business_activation_requests`, `SECURITY DEFINER` function `bomi.provision_independent_tenant_for_initiator(text)`, `bomi.model_a_starter_self_grant_allowed(...)`, and trigger function `bomi.enforce_grant_administration()` independently enforce database-level authorisation and previously rejected tenant-root `access.manage_grants`-only administrators with SQLSTATE `42501`.
- **Changes in `0097`:**
  - `bomi.actor_may_initiate_business_activation()`: requires non-null session tenant & actor, active membership (`bomi.is_active_member(bomi.current_tenant_id())`), and active tenant-root `access.manage_grants` OR active tenant-root `shared.initiate_business_activation`.
  - `business_activation_requests_insert` & `business_activation_requests_update` policies on `public.business_activation_requests`: require `host_tenant_id = bomi.current_tenant_id()`, `initiator_user_account_id = bomi.current_user_account_id()`, and `bomi.actor_may_initiate_business_activation()`.
  - `bomi.provision_independent_tenant_for_initiator(text)` (`SECURITY DEFINER`, `SET search_path = pg_catalog, bomi`): explicitly verifies authenticated session actor/tenant, active membership, and `bomi.actor_may_initiate_business_activation()` before creating the independent tenant, organisation, active membership, owner tenant-root `access.manage_grants`, and `workflow.read`/`workflow.submit` bootstrap grants.
  - `bomi.model_a_starter_self_grant_allowed(...)` & `bomi.enforce_grant_administration()`: align Model A starter self-grant check (`inventory.read`, `workforce.read`) with `bomi.actor_may_initiate_business_activation()`, preserving all existing grant administration, role/limit restrictions, and `CURRENT_USER <> 'bomi_app'` bootstrap rules.
  - Explicit `REVOKE ALL ... FROM PUBLIC; GRANT EXECUTE ... TO bomi_app;` on all 5 functions; `ENABLE` and `FORCE ROW LEVEL SECURITY` preserved on `public.business_activation_requests`.
  - **PostgreSQL 16.16 & 17.12 verification:** Atomic `BEGIN / ROLLBACK` clean, `BEGIN / COMMIT` clean, idempotent re-apply clean on both engines.

---

## 4. Files Changed

| File | Summary |
|---|---|
| `database/migrations/0097_bl_01_tenant_root_activation_authority.sql` | Forward migration aligning DB helper, RLS policies, `provision_independent_tenant_for_initiator`, and Model A starter-grant trigger with Option A. |
| `scripts/database/core-api-http-disposable-schema.mjs` | Appended migration `0097` to disposable HTTP/DB schema list. |
| `scripts/database/forms-disposable-schema.mjs` | Appended migration `0097` to forms disposable schema list. |
| `apps/server/src/modules/organisation/application/business-activation.ts` | Added `requireBusinessActivationInitiatorAuthority(client)` across create, owner-confirm, provision, and link workflows; scoped provisioning row lock to `initiator_user_account_id = bomi.current_user_account_id()`. |
| `apps/server/src/modules/organisation/application/revoke-module-permission-grant.ts` | Removed 2 pre-existing unused imports (`assertScopeWithinOperatingBusiness`, `type PermissionScopeType`). |
| `apps/web/src/lib/onboarding-permissions.ts` | Added `canInitiateBusinessActivationAtTenant(permissions)` (tenant-root `access.manage_grants` or `shared.initiate_business_activation`). |
| `apps/web/src/lib/nav-access.ts` | Updated `/businesses/add` nav guard `anyOf` to `["access.manage_grants", "shared.initiate_business_activation"]` with `tenantScope: true`. |
| `apps/web/src/app/(app)/onboarding/new/page.tsx` | Switched initiation check to `canInitiateBusinessActivationAtTenant`. |
| `apps/web/src/app/(app)/businesses/add/page.tsx` | Updated denial copy to reference tenant-root `access.manage_grants`. |
| `apps/web/src/components/onboarding/AddBusinessOnboardingFlow.tsx` | Updated denial copy to reference tenant-root `access.manage_grants`. |
| `apps/server/test/bl-01-02-onboarding-profile-http-database.spec.ts` | Added Part 4 (Tests 11–13): Option A positive Model A, positive Model B, and full HTTP + direct `bomi_app` SQL negative & grant-revocation matrix. |
| `tests/bl-01-02-contracts.spec.ts` | Added Option A unit tests for `canInitiateBusinessActivationAtTenant` and `/businesses/add` nav access. |

---

## 5. Verification Evidence

### 5.1 Full `foundation / verify` CI Pipeline (Local)
- `pnpm db:validate` — **PASS** (Prisma schema valid)
- `pnpm typecheck` — **PASS** (9/9 workspace projects)
- `pnpm lint` — **PASS** (`0 errors`, 1 pre-existing warning in `StorefrontImage.tsx`)
- `pnpm test` — **PASS** (146/146 active suites, 674/674 tests; `tests/bl-01-02-contracts.spec.ts` 10/10)
- `pnpm test:isolation` — **PASS** (PG 16.16: `session lifecycle: passed`, `tenant isolation: passed`)
- `pnpm --filter @bomi/server... build` — **PASS**
- `pnpm --filter @bomi/web build` — **PASS** (22/22 static pages, all dynamic routes built cleanly)

### 5.2 Disposable PostgreSQL 17.12 & 16.16 Matrix (8 Suites, 80 Tests Each)
Verified identically against both `postgres:17-alpine` (`PostgreSQL 17.12`) and `postgres:16-alpine` (`PostgreSQL 16.16`):
- Migration `0097` atomic rollback + apply + idempotent re-apply: **PASS** on PG 17.12 & PG 16.16.
- `bl-01-02-onboarding-profile-http-database.spec.ts` (13/13 — BL-01, BL-02, Option A Model A/B positive & negative HTTP + direct SQL RLS/function + grant revocation): **PASS** on PG 17.12 & PG 16.16.
- `ci-03-post-activation-activity-http-database.spec.ts` (CI-03 activity eligibility & permission admin): **PASS** on PG 17.12 & PG 16.16.
- `multi-business-tranche2-http-database.spec.ts` & `multi-business-tranche2-audit-database.spec.ts` (MB-WP11 isolation & audit): **PASS** on PG 17.12 & PG 16.16.
- `multi-business-tranche3-http-database.spec.ts` & `multi-business-tranche32-http-database.spec.ts` (MB-WP09 recruitment, workforce, workflow, access scoping): **PASS** on PG 17.12 & PG 16.16.
- `multi-business-model-a-starter-grant-database.spec.ts` (Model A starter grants): **PASS** on PG 17.12 & PG 16.16.
- `industry-permission-grant-revoke-http-database.spec.ts` (Grant revocation & audit): **PASS** on PG 17.12 & PG 16.16.

---

## 6. Controlled Production Release & Verification Runbook (HOLD — Requires Separate Authorisation)

When separately authorised by the owner, execute in exact order:

1. **Apply migration `0097` to hosted Supabase (`wadhuazwjgyvdcfceunu`, PG 17.12):**
   - Verify pre-flight: `0096` already applied, `public.business_activation_requests` has `relrowsecurity = true AND relforcerowsecurity = true`.
   - Apply `database/migrations/0097_bl_01_tenant_root_activation_authority.sql` inside a single transaction (`BEGIN; ... COMMIT;`) as the migration/owner role (zero downtime, backwards-compatible with running `9617d573` server because `0097` only widens the existing functions/policies to also accept tenant-root `access.manage_grants` and preserves `shared.initiate_business_activation`).
   - Post-flight SQL verification: confirm `bomi.actor_may_initiate_business_activation()` contains `access.manage_grants`, `bomi_app` has `EXECUTE` on all 5 functions (`PUBLIC` does not), and `FORCE ROW LEVEL SECURITY` remains enabled on `public.business_activation_requests`.
2. **Push `main` to GitHub (`origin/main`)** and verify `foundation / verify` turns green on GitHub Actions.
3. **Deploy Render API (`bomi-api`) & Vercel PWA (`bomi-web`)** from the pushed commit SHA and confirm `/api/health` on both services.
4. **Controlled live BL-01 production verification (non-destructive / cleanly scoped):**
   - **Negative check first:** Verify business-scoped admin, ordinary member, and unauthenticated callers receive `403` / `401` on `POST /api/v1/business-activations` and `POST /api/v1/business-activations/:id/confirm-owner`.
   - **Positive Model A check:** Using an authorised tenant-root `access.manage_grants` administrator in a designated verification tenant (never mutating live customer production business records without explicit owner instruction), initiate Model A (`POST /api/v1/business-activations`), confirm owner (`POST /api/v1/business-activations/:id/confirm-owner`), link onboarding session, activate, verify idempotent retry, and confirm `audit_events` entries.
   - **Positive Model B check:** Using an authorised tenant-root `access.manage_grants` administrator in the designated verification tenant, initiate Model B, confirm owner, provision independent tenant (`POST /api/v1/business-activations/:id/provision-tenant`), verify idempotent retry, verify independent tenant owner bootstrap permissions (`access.manage_grants`, `workflow.read`, `workflow.submit`, never `workflow.approve`), and confirm `audit_events` entries.
   - **Cleanup plan:** Because `audit_events` and core organisation tables are append-only by design under BOMI governance, execute positive live Model A/B writes ONLY in a designated smoke/verification tenant (or leave verification rows clearly named/tagged per owner direction — never delete or tamper with `audit_events`, and never touch live customer tenants such as D Sams or Acme).
5. **Lift production acceptance HOLD** for the combined BL-01/BL-02 release once live checks pass.

---

## 7. Outstanding Risks & Limitations

- **Append-only verification footprint:** Production Model A and Model B live verification creates real rows (`business_activation_requests`, `onboarding_sessions`, `businesses` / `tenants`, and append-only `audit_events`). Live positive smoke testing must target a designated verification tenant rather than live customer tenants.
- **No backfill performed:** Existing `shared.initiate_business_activation` catalogue row remains intact and backwards-compatible; no permission grants were inserted or modified.
- **Playwright `browser` CI job:** Not re-run locally during this remediation; all unit, contract, HTTP/DB/RLS (PG 16 & PG 17), isolation, lint, typecheck, and Next.js production build gates passed locally.
