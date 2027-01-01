# CI-03 — Implementation and Local Acceptance Report

**Report ID:** `BOMI-CI-03-IMPLEMENTATION-AND-LOCAL-ACCEPTANCE-001`  
**Mandate reference:** `docs/implementation/BOMI-CI-03-POST-ACTIVATION-ACTIVITY-MANAGEMENT-MANDATE-001.md` (mandate commit `c7a5668`)  
**Date (UTC):** 2027-01-01  
**Acceptance scope:** **LOCAL IMPLEMENTATION & LOCAL ACCEPTANCE ONLY** — **NOT** hosted staging or production acceptance.  
**Hosted changes performed:** **NONE** (no hosted staging/production migration, no Render/Vercel deployment, no Acme / Track A DML).

---

## 1. Executive Summary

CI-03 post-activation registered activity management has been implemented, corrected for all four review defects, aligned for enforcement-flag consistency, and verified locally against disposable PostgreSQL 16 databases and authenticated application sessions.

Key outcomes:

- **Full governed lifecycle** for `industry_module_activations` (`POST` register, `PATCH` withdraw/reactivate, `GET` list, `GET` impact-preview, `GET` audit history) without deleting rows or silently mutating historical permission grants (**P-1** / **P-2**).
- **Database + server authorization parity** via migration `0095_ci_03_module_activation_authorization.sql` and unified fail-closed enforcement across `module-eligibility.ts`, `require-permission.ts`, and `list-effective-permission-grants.ts`.
- **All four review defects fixed and verified:**
  1. Tenant scope visibility restricted to `canManageGrantsAtTenant` in `/management/access` (`AccessGrantForm` and `RoleTemplateApplyForm`).
  2. `RegisteredActivitiesPanel` excludes all modules present in activation history (`active` or `withdrawn`) from the Register dropdown so withdrawn modules are restored exclusively via **Reactivate**.
  3. `module-activation-impact-preview.ts` validates an active activation row at the **exact** target `(scope_type, scope_id)` and rejects inherited-only descendant withdrawal requests with `400 module_not_active`.
  4. Disposable database harnesses audited and updated (`core-api-http-disposable-schema.mjs`, `forms-disposable-schema.mjs`, `recruitment-63838-disposable-test.mjs`), while leaving pure storefront/payments SQL bundle `storefront-commerce-schema.mjs` intact.
- **Dedicated CI-03 HTTP/database test suite** (`pnpm test:ci-03`, 11/11 passing) wired into `package.json` and `pnpm test:multi-business-tranche3` (8/8 suites, 69/69 tests passing).

---

## 2. API Contracts

All routes require an authenticated tenant session (`Authorization: Bearer <jwt>`, `x-tenant-id: <uuid>`), obey operating-business context (`x-operating-business-id: <uuid>` where provided), and execute under RLS as `bomi_app`.

| Method | Path | Purpose | Request / Query | Response & Status Codes |
|---|---|---|---|---|
| `GET` | `/api/v1/organisation/module-activations` | List activation rows visible in tenant / operating business scope | Optional `x-operating-business-id` header | `200` array of `{ id, tenant_id, module_code, scope_type, scope_id, status, owner_user_account_id, created_at, updated_at }` |
| `POST` | `/api/v1/organisation/module-activations` | Register a new industry activity at scope | Body: `{ moduleCode, scopeType, scopeId }` (`scopeType` ≠ `tenant`) | `201` `{ ok: true, id, moduleCode, scopeType, scopeId, status: "active", previousStatus: null, alreadyApplied, actorUserAccountId, changedAt }`; `400 scope_not_supported` / `scope_not_found` / `owner_inactive`; `403` unauthorized; `409 module_activation_withdrawn_exists` (if withdrawn row exists); `409 module_activation_conflict` (concurrent unique conflict) |
| `PATCH` | `/api/v1/organisation/module-activations/:id` | Withdraw (`"withdrawn"`) or reactivate (`"active"`) an existing activation row | Param `:id` (UUID); Body: `{ status: "active" \| "withdrawn" }` | `200` `{ id, moduleCode, scopeType, scopeId, status, previousStatus, alreadyApplied, actorUserAccountId, changedAt }`; `400` malformed UUID / `module_activation_status_invalid` / `scope_not_found` / `owner_inactive`; `403` unauthorized; `404 module_activation_not_found` (missing or cross-tenant); `409 module_activation_conflict` (concurrent update or partial unique index `23505`) |
| `GET` | `/api/v1/organisation/module-activations/impact-preview` | Read-only preview of grants that remain active but become ineligible upon withdrawal | Query: `scopeType`, `scopeId` (optional for `tenant`), `withdrawModuleCode` (optional) | `200` `{ scopeType, scopeId, currentActiveModules, proposedActiveModules, withdrawModuleCode, ineligibleActiveGrants: { industryModulePermissionGrants, accessPermissionGrants, moduleAccessGrants } }` (each `{ count, samples }` capped at 25); `400 module_not_active` if no active row exists at exact `(scopeType, scopeId)`; `400 scope_not_found`; `403` unauthorized |
| `GET` | `/api/v1/organisation/module-activations/history` | List activity audit events scoped to authorized grant admin visibility | Optional `x-operating-business-id` header | `200` up to 200 `audit_events` rows (`object_type = 'industry_module_activations'`) ordered newest-first; `403` non-grant-admin |

**P-2 Explicit Revocation Routes (unchanged contracts, verified with CI-03):**

- `PATCH /api/v1/organisation/module-permission-grants/:id` (`{ "status": "revoked" }`) — industry module permission grants (`food_and_beverage`, `hospitality`, `construction`, etc.), idempotent (`alreadyRevoked: true` on repeat).
- `PATCH /api/v1/organisation/access-grants/:id` — access permission grants.
- `PATCH /api/v1/organisation/module-access-grants/:id` — cross-module access grants (`{ "status": "revoked" }`), idempotent.

---

## 3. Scope and Authorization Matrix

| Actor / Context | `GET module-activations` | `POST module-activations` | `PATCH module-activations/:id` | `GET impact-preview` | `GET history` | PWA `/management/access` Tenant Scope Controls |
|---|---|---|---|---|---|---|
| **Tenant grant admin** (`access.manage_grants` @ `tenant`) | Tenant-wide (or filtered by `x-operating-business-id`) | Allowed at any valid non-tenant scope in tenant | Allowed for any activation row in tenant | Allowed for any valid scope in tenant | All `industry_module_activations` audit rows in tenant (or operating business) | `allowTenantScope={true}`; sees tenant role templates |
| **Business-scoped grant admin** (`access.manage_grants` @ `business` B) | Scoped to business B and descendants | Allowed at business B (and descendants under B); `403` on other businesses | Allowed for rows in business B; `403` on business A rows | Allowed for business B & descendants; `403` on business A | Only `audit_events` for business B (enforced by RLS policy `audit_events_activity_grant_admin_select`) | `allowTenantScope={false}` (`canManageGrantsAtTenant`); tenant scope hidden in `AccessGrantForm`; tenant-scoped templates hidden in `RoleTemplateApplyForm` |
| **Wrong-business operating context** (`x-operating-business-id` set to unauthorized business) | `403 operating_context_scope_mismatch` | `403 operating_context_scope_mismatch` | `403 operating_context_scope_mismatch` | `403 operating_context_scope_mismatch` | `403 operating_context_scope_mismatch` | Operating context rejected fail-closed |
| **Unauthorized tenant member** (no `access.manage_grants`) | Read-only tenant/business activations (existing member read path) | `403` | `403` | `403` | `403` | No activity mutation controls |
| **Cross-tenant admin** (valid admin in Tenant B targeting Tenant A IDs) | Only Tenant B rows (RLS) | `400 scope_not_found` / `403` | `404 module_activation_not_found` (non-disclosing) | `400 scope_not_found` / `403` | Only Tenant B audit rows (empty for Tenant A) | Isolated by tenant session |

---

## 4. P-1 and P-2 Enforcement Behaviour

### P-1 — Preserve Grants, Enforce Immediate Ineligibility

When an industry activity (e.g., `food_and_beverage`) is withdrawn at a business scope:

1. **Historical grants are preserved untouched:** Active rows in `fb_permission_grants`, `hospitality_permission_grants`, `construction_permission_grants`, `access_permission_grants`, and `module_access_grants` remain `status = 'active'` — **no auto-revoke, auto-delete, or silent status mutation** occurs.
2. **Operational authorization stops immediately:**
   - Server `requirePermission()` checks `bomi.permission_grant_eligible_at_scope(code, duty_scope, scope_type, scope_id)` alongside the active grant.
   - Database RLS/trigger helpers updated in `0095` (`bomi.current_actor_holds_fb_permission`, `bomi.current_actor_may_cross_module`, `bomi.current_actor_holds_grant_administration`) enforce `bomi.module_active_for_grant_scope` and `bomi.permission_grant_eligible_at_scope` directly in SQL.
   - `bomi.actor_has_operational_grant_for_business(uuid)` and `bomi.authorised_operating_contexts(uuid)` exclude grants whose industry module is withdrawn, so an actor whose **only** grants at a business belonged to the withdrawn activity loses operating-business context (`403`) until reactivated or granted another eligible permission.
   - Cross-module operations (`bomi.current_actor_may_cross_module`) require **both** `source_module` and `target_module` to be active when either is an industry module.
3. **Effective-permission views match operational authorization:**
   - Both `/api/v1/operational/effective-permissions` and `/api/v1/directory/effective-permissions` (via `list-effective-permission-grants.ts`) filter using the exact same `bomi.permission_grant_eligible_at_scope(...)` predicate controlled by the shared `moduleEligibilityEnforced()` helper.
4. **New grants and role-template assignments blocked:**
   - Granting any permission for the withdrawn module returns `400 permission_not_eligible`.
   - Applying a role template containing permissions for the withdrawn module (e.g., `business_fb_kitchen_operator`) returns `400 permission_not_eligible`.
5. **Reactivation restores eligibility without recreating or expanding grants:**
   - Setting the withdrawn row back to `active` immediately restores operational authorization for preserved `active` grants, without inserting new grant rows or re-activating any grants that were explicitly `revoked`.

### P-2 — Explicit Audited Revocation

- Operators see ineligible-but-active grants surfaced in `/management/access` (`RegisteredActivitiesPanel` warning banner + grant tables) and remediate them via explicit `PATCH` revocation routes.
- Revoked rows remain in history with `status = 'revoked'`, emit `audit_events`, and repeat revocation calls return `200` idempotently (`alreadyRevoked: true`).

---

## 5. Database Migration `0095` and Dependency Ordering

**File:** `database/migrations/0095_ci_03_module_activation_authorization.sql`  
**Apply / Verify script:** `scripts/database/apply-multi-business-0095-ci-03-activation-authorization.mjs` (`pnpm db:apply-multi-business-0095` / `pnpm db:verify-multi-business-0095`)  
**Current status:** **LOCAL ONLY — NOT APPLIED TO HOSTED STAGING OR PRODUCTION.**

### Objects created / updated by `0095`

1. `bomi.permission_industry_module(p_code text, p_duty_scope text)` — canonical SQL mapping from permission code / duty scope to industry module (`food_and_beverage`, `hospitality`, `construction`, or `NULL` for core/shared).
2. `bomi.module_active_for_grant_scope_in_tenant(uuid, text, text, uuid)` & `bomi.module_active_for_grant_scope(text, text, uuid)` — checks active `industry_module_activations` at exact scope or owning business for `brand`/`branch`/`location` (fail-closed for `tenant`/other non-business scopes).
3. `bomi.permission_grant_eligible_at_scope_in_tenant(...)` & `bomi.permission_grant_eligible_at_scope(...)` — returns `true` for core permissions or when the mapped industry module is active at the grant scope.
4. `bomi.actor_has_operational_grant_for_business(uuid)` & `bomi.authorised_operating_contexts(uuid)` — updated to gate grant eligibility across all grant tables (including `commerce_permission_grants` and `recruitment_permission_grants`).
5. `bomi.current_actor_may_cross_module(text, text, text, text, uuid)` — checks `module_active_for_grant_scope` for both `source_module` and `target_module`.
6. `bomi.current_actor_holds_grant_administration(text, uuid)` — requires grant eligibility when checking `access.manage_grants`.
7. `bomi.current_actor_holds_fb_permission(text, text, uuid)` — checks `food_and_beverage` activation at grant scope.
8. `bomi.reject_inactive_owner()` — allows `UPDATE` on `industry_module_activations` when `owner_user_account_id` is unchanged (`NEW.owner_user_account_id IS NOT DISTINCT FROM OLD.owner_user_account_id`) so an admin can withdraw/reactivate an activity originally created by a now-inactive user.
9. `bomi.record_organisation_change()` — enriched audit payload for `industry_module_activations` updates to include `previous_status` alongside `status`, `module_code`, `scope_type`, `scope_id`.
10. RLS policy `audit_events_activity_grant_admin_select` on `audit_events` — allows grant administrators to read `object_type = 'industry_module_activations'` audit rows within their authorized tenant or business scope.
11. `EXECUTE` grants on helper functions to `bomi_app` while keeping trigger function `bomi.record_organisation_change()` non-executable by `bomi_app`.

### Dependency Order & Rollout Ordering

- **Prerequisites:** `0002_organisation_hierarchy.sql`, `0006_grant_administration.sql`, `0009_food_and_beverage.sql`, `0030_storefront_commerce_foundation.sql` (`commerce_permission_grants`), `0058_recruitment.sql` (`recruitment_permission_grants`), `0092_multi_business_operating_context.sql`, and `0093_multi_business_scope_and_provisioning.sql` (`bomi.scope_business_id`).
- **Critical Staging Deployment Order:** Because updated server code (`require-permission.ts`, `list-effective-permission-grants.ts`) calls `bomi.permission_grant_eligible_at_scope(...)`, **migration `0095` MUST be applied to hosted staging BEFORE deploying the updated `@bomi/server` build.**

### Disposable Database Schema Audit

| Harness | Action Taken | Rationale |
|---|---|---|
| `scripts/database/core-api-http-disposable-schema.mjs` | Verified complete (`0030`, `0058`, `0092`, `0093`, `0094`, `0095` in order) | Used by `test:ci-03`, `test:multi-business-tranche3`, core API suites. |
| `scripts/database/forms-disposable-schema.mjs` (`FORMS_SCHEMA_FILES`) | Added `0068`/`0069`/`0070` before `0090` (fixing missing `enforce_supply_write` dependency), added `0030`/`004`/`027` + `0058`/`009`/`034` before `0092`/`0093`, appended `0095` | Used by Forms HTTP + DB suites and Membership disposable suite, which execute updated `@bomi/server`. |
| `scripts/database/recruitment-63838-disposable-test.mjs` | Added `0064`/`036`/`0065`/`0066`/`037`/`0067` + `0092`/`0093`/`0095` after `0060` | Spins up full `@bomi/server` for `recruitment-http-database.spec.ts`. |
| `scripts/database/storefront-commerce-schema.mjs` (`STOREFRONT_COMMERCE_SCHEMA_FILES`) | **Left unchanged intentionally** | Pure storefront/payments SQL bundle; `storefront-commerce-disposable-test.mjs` slices `slice(0, -3)` assuming tail files, and storefront payment endpoints use `commerce_business_write_allowed` directly. Verified via `pnpm test:sc-pay-wp2-http-disposable` (10/10 PASS). |

---

## 6. Impact-Preview Semantics

Implemented in `apps/server/src/modules/organisation/application/module-activation-impact-preview.ts`:

- **Exact-scope validation:** When `withdrawModuleCode` is provided, the service requires an **active** `industry_module_activations` row matching `(module_code, scope_type, scope_id)` exactly. Inherited eligibility at `brand`, `branch`, or `location` (from an active parent `business` row) is **not** treated as a local activation and returns **`400 module_not_active`** rather than a misleading zero-impact preview.
- **Descendant scope coverage:** When previewing a `business`-level withdrawal, affected active grants are evaluated at both the `business` scope and all descendant `brand`, `branch`, and `location` scopes whose `bomi.scope_business_id(...)` equals the target business.
- **Segmented reporting:** Counts and up to 25 sample rows are returned across three grant families: `industryModulePermissionGrants` (all industry tables), `accessPermissionGrants`, and `moduleAccessGrants`.
- **Read-only:** Performs zero mutations; verified by before/after database row comparisons in CI-03 tests.

---

## 7. Reactivation, Duplicate Registration, and UI Consistency

- **`POST /api/v1/organisation/module-activations`:**
  - If an `active` row already exists at `(moduleCode, scopeType, scopeId)` → returns `201` idempotently with `alreadyApplied: true` (never creates a duplicate active row).
  - If a `withdrawn` row already exists at `(moduleCode, scopeType, scopeId)` → rejects with **`409 module_activation_withdrawn_exists`** instructing the caller to reactivate via `PATCH`.
  - If a concurrent insert races the partial unique index (`23505`) → returns **`409 module_activation_conflict`**.
- **`PATCH /api/v1/organisation/module-activations/:id`:**
  - `active -> withdrawn` and `withdrawn -> active` update the existing row in place (`WHERE status = $3` optimistic concurrency guard).
  - Repeating the same target status returns `200` with `alreadyApplied: true` and `previousStatus: null`.
  - Concurrent modification or partial unique index conflict (`23505`) returns `409 module_activation_conflict`.
- **PWA (`RegisteredActivitiesPanel.tsx`):**
  - The **Register** dropdown excludes **every** module code already present in `rows` (both `active` and `withdrawn`).
  - Withdrawn modules are shown in the activities list with a **Reactivate** action only, eliminating any UI path that could trigger `409 module_activation_withdrawn_exists`.

---

## 8. Enforcement Configuration (`BOMI_ENFORCE_MODULE_ELIGIBILITY`)

Unified across `module-eligibility.ts`, `require-permission.ts`, and `list-effective-permission-grants.ts`:

```ts
export function moduleEligibilityEnforced(): boolean {
  if (process.env.NODE_ENV !== "test") {
    return true;
  }
  return process.env.BOMI_ENFORCE_MODULE_ELIGIBILITY !== "0";
}
```

- **Production / Staging / Development (`NODE_ENV !== "test"`):** Always **fail-closed (`true`)**. Setting `BOMI_ENFORCE_MODULE_ELIGIBILITY=0` outside `NODE_ENV=test` has **no effect** and cannot silently weaken authorization.
- **Controlled testing (`NODE_ENV === "test"`):** Defaults to `true`; may be set to `"0"` only in test environments, and affects `requirePermission()`, `listEffectivePermissionGrants()`, and `module-eligibility.ts` **identically** so effective-permission previews and operational authorization can never diverge.
- **Database layer (`0095`):** SQL functions and RLS policies remain unconditionally fail-closed.

---

## 9. Test Commands and Actual Results

All tests were run locally against disposable Docker PostgreSQL 16 instances. First-run failures and post-fix retries are reported separately below.

### Core CI-03 & Multi-Business Suites

| Suite | Command | First Run | Retry / Final Result | Notes |
|---|---|---|---|---|
| Dedicated CI-03 HTTP/DB suite | `pnpm test:ci-03` | 10/11 passed (1 test expected `200` on `/operational/effective-permissions` with `x-operating-business-id` for a user whose sole business grants became ineligible; server + `0095` correctly returned `403` denying business context) | **PASS — 11/11** (`1 passed, 1 total`) | Updated test assertion to verify `403` with business header and `200` (without F&B codes) without business header. |
| Module eligibility unit tests | `pnpm test module-eligibility` | TS2540 readonly `process.env.NODE_ENV` compile error in spec | **PASS — 4/4** (`1 passed, 1 total`) | Fixed test env helper typing; verified fail-closed non-test + test-mode toggle. |
| Multi-business Tranche 3 (incl. Industry grant revoke + CI-03) | `pnpm test:multi-business-tranche3` | **PASS — 8/8 suites, 69/69 tests** | **PASS — 8/8 suites, 69/69 tests** | Covers `multi-business-tranche2-*`, `tranche3`, `tranche31`, `tranche32`, `model-a`, `industry-permission-grant-revoke-http-database`, and `ci-03-post-activation-activity-http-database`. |
| Server unit tests (non-DB) | `pnpm test -- apps/server/test/` | **PASS — 9/9 non-DB suites (32/32 tests; 27 DB suites skipped)** | **PASS** | All pure unit specs green. |

### Affected Disposable & Regression Suites

| Suite | Command | First Run | Retry / Final Result | Notes |
|---|---|---|---|---|
| Membership status disposable | `node scripts/database/membership-status-disposable-test.mjs` | **PASS — 16/16 checks** | **PASS** | Runs against updated `FORMS_SCHEMA_FILES` (with `0095`). |
| Forms canonical posting SQL disposable | `pnpm test:forms-canonical-posting` | **PASS — 4/4 checks (`migrationsApplied: 64, failed: 0`)** | **PASS** | Verifies clean application of updated `FORMS_SCHEMA_FILES` including `0095`. |
| Forms foundation disposable | `node scripts/database/forms-foundation-disposable-test.mjs` | **PASS — 19/19 checks** | **PASS** | Runs against updated `FORMS_SCHEMA_FILES`. |
| Forms HTTP integration specs (`forms-canonical-posting` + `forms-vendor-procurement-promotion`) | Disposable `FORMS_SCHEMA_FILES` + Jest (`forms-canonical-posting-http-database.spec.ts`, `forms-vendor-procurement-promotion-http-database.spec.ts`) | **PASS — 2/2 suites, 18/18 tests** | **PASS** | Exercises full `@bomi/server` Forms HTTP + canonical posting against updated `FORMS_SCHEMA_FILES`. |
| Recruitment 63838 disposable HTTP/DB | Fresh PG16 on `54329` + `node scripts/database/recruitment-63838-disposable-test.mjs` | Run 1: failed (`relation "recruitment_business_settings" does not exist` — harness missing pre-existing `0064`–`0067`); Run 2: container init race (`Connection terminated unexpectedly`) | **PASS — 7/7 tests (`recruitment-http-database.spec.ts`)** | Added missing `0064`–`0067` + `0092`/`0093`/`0095` to `recruitment-63838-disposable-test.mjs`; passed 7/7 with `psql` readiness wait. |
| Storefront payments HTTP disposable | `pnpm test:sc-pay-wp2-http-disposable` | **PASS — 10/10 tests (`ok: true`)** | **PASS** | Full HTTP + DB storefront payments verification. |
| RLS & Tenant isolation disposable | `pnpm test:isolation` | **PASS (`session lifecycle: passed`, `tenant isolation: passed`)** | **PASS** | Full RLS, session lifecycle, F1 hardening, and cross-tenant isolation matrix. |

### Pre-Existing Unrelated Legacy Script Failures Observed (Not Attributable to CI-03)

Recorded transparently without concealment:

1. `node scripts/database/forms-internal-http-disposable-test.mjs`:
   - First run crashed at `0090` (`expected UPDATE guard tail not found in enforce_supply_write()`) due to missing `0068`/`0069`/`0070` in `FORMS_SCHEMA_FILES` (pre-existing from commit `262cfc024`). Fixed dependency ordering in `FORMS_SCHEMA_FILES`.
   - Retry: 10/11 checks passed; 1 pre-existing failure (`FAIL approve by second actor: 200 posting_failed`) because the legacy pre-0085 script submits a `purchase_order` payload without `supplierId`/`itemId`, which `canonical-posting/handlers/purchase-order.ts` rejects during canonical posting. Replaced for canonical-posting coverage by the passing 18/18 Forms HTTP integration suites above.
2. `pnpm test:forms-scope-daily` (`scripts/database/forms-scope-daily-disposable-test.mjs`):
   - Failed at line 408 (`daily expense serial number cannot change`) because `FORMS_SCHEMA_FILES` historically omits `0083_daily_expense_purchase_date_edit.sql`. Unrelated to CI-03.
3. `pnpm test:storefront-disposable` (`scripts/database/storefront-commerce-disposable-test.mjs`):
   - Failed at line 3362 (`must be owner of table commerce_notification_settings`) inside `verifyNotificationMigrationAdmin`, where pre-existing `STOREFRONT_COMMERCE_SCHEMA_FILES.slice(0, -3)` stopped excluding `0036` after SC-PAY appended 5 payment files to `STOREFRONT_COMMERCE_SCHEMA_FILES`. Unrelated to CI-03; `pnpm test:sc-pay-wp2-http-disposable` passed 10/10.

### Typechecks and Builds

| Check | Command | Result |
|---|---|---|
| Workspace typecheck (all 9 projects incl. Prisma validate) | `pnpm typecheck` | **PASS** |
| `@bomi/validation` build | `pnpm --filter @bomi/validation build` | **PASS** |
| `@bomi/server` build | `pnpm --filter @bomi/server build` | **PASS** |
| `@bomi/web` production build + lint + typecheck | `pnpm --filter @bomi/web build` | **PASS** (1 pre-existing `<img>` ESLint warning in `StorefrontImage.tsx`) |

---

## 10. Known Limitations and Deferred Work

- **CI-03.1 (Deferred):** Filtering the PWA **Industries** sidebar navigation by the intersection of user permissions and business active modules remains deferred (explicitly marked optional / CI-03.1 in mandate §4 WP03).
- **CI-07 / Track A (Out of scope):** Hosted Acme activity/grant reconciliation remains out of scope for CI-03.
- **Playwright live-staging UI smoke:** Deferred to the separate staging-release & verification mandate once staging deployment is approved.

---

## 11. Staging Release Prerequisites (Separate Approval Required)

Before promoting CI-03 to hosted staging:

1. Obtain explicit owner approval for hosted staging migration and deployment.
2. Apply `database/migrations/0095_ci_03_module_activation_authorization.sql` to hosted staging **before** deploying `@bomi/server`:
   - `HOSTED_EXECUTION_APPROVED=1 pnpm db:apply-multi-business-0095`
   - `pnpm db:verify-multi-business-0095` (confirm `ok: true` and all 12 function signatures + RLS policy + ACL checks pass).
3. Deploy updated `@bomi/server` (Render) and `@bomi/web` (Vercel) to staging.
4. Execute WP05 staging verification on a designated non-Acme staging business (add → withdraw → verify eligibility block & preserved grant → explicit revoke → effective permissions + G-7 commerce isolation spot-check).
5. Production promotion requires a further separate authorization.

---

## 12. CI-03 Gate Matrix

| Gate | Criterion | Local Acceptance | Staging Acceptance | Evidence |
|---|---|---|---|---|
| **G-1** | Withdraw + reactivate API implemented with audit and idempotency | **PASS** | **BLOCKED** (pending staging approval) | `create-module-activation.ts`, `update-module-activation-status.ts`, `0095`, `pnpm test:ci-03` (11/11) |
| **G-2** | Impact preview available to authorized users (exact-scope validated, read-only) | **PASS** | **BLOCKED** (pending staging approval) | `module-activation-impact-preview.ts`, `GET .../impact-preview`, `pnpm test:ci-03` |
| **G-3** | PWA supports list / add / withdraw / reactivate with confirmation, preview & scoped access controls | **PASS** | **BLOCKED** (pending staging approval) | `RegisteredActivitiesPanel.tsx`, `/management/access/page.tsx`, `@bomi/web build` PASS |
| **G-4** | **P-1 verified:** withdraw preserves grant rows while blocking operational actions & new grants/templates | **PASS** | **BLOCKED** (pending staging approval) | `pnpm test:ci-03` P-1 assertions (DB rows remain `active`; F&B POST `403`; cross-module `false`; new grant/template `400 permission_not_eligible`) |
| **G-5** | **P-2 verified:** ineligible grants surfaced; explicit audited revoke path exercised & idempotent | **PASS** | **BLOCKED** (pending staging approval) | `pnpm test:ci-03` P-2 assertions + `industry-permission-grant-revoke-http-database.spec.ts` |
| **G-6** | Automated suite green (CI-03 + tranche3 + module-eligibility + affected disposable suites + builds) | **PASS** | **BLOCKED** (pending staging approval) | `test:ci-03` 11/11, `module-eligibility` 4/4, `test:multi-business-tranche3` 69/69, `membership` 16/16, `forms-http` 18/18, `recruitment` 7/7, `sc-pay-wp2-http` 10/10, `isolation` PASS, `typecheck` & builds PASS |
| **G-7** | MB-WP11 commerce isolation re-spot-checked | **PASS (local)** | **BLOCKED** (pending staging approval) | `test:multi-business-tranche3` (incl. `tranche32` commerce isolation) + `test:sc-pay-wp2-http-disposable` 10/10 PASS; hosted staging spot-check pending approval |
| **G-8** | Documentation: implementation report + investigation §17/§18 updated | **PASS** | **PASS (local docs ready)** | This report + updated `BOMI-COMPANY-IDENTITY-ACTIVITY-ONBOARDING-LIFECYCLE-INVESTIGATION-001.md` §17/§18 |
| **G-9** | Production | **N/A (not required for local/staging)** | **N/A (separate production approval)** | Production untouched |

---

*Local implementation and verification complete. Staging migration `0095` and hosted deployment await separate authorization.*
