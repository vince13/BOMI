# BOMI — BL-01 & BL-02 Coordinated Implementation, Integration & Local Acceptance Report

**Document ID:** `BOMI-BL-01-BL-02-IMPLEMENTATION-AND-LOCAL-ACCEPTANCE-REPORT-001`  
**Superseding Production Status (2027-01-02):** **PRODUCTION ACCEPTED / CLOSED** (with `BL01-PROD-001` at commit `296214ae22cbbf63167b47e1bd8b9a310acc672d`, migrations `0096` + `0097`, Render `dep-dcs323c0916s73c99ou0`, Vercel `MazUCDMT1koUmhfAZXKDFvgx4XCL` — see `BOMI-BL-01-BL-02-PRODUCTION-ACCEPTANCE-AND-CLOSURE-001.md`). Local acceptance record below is preserved verbatim.  
**Date (UTC):** 2027-01-01  
**Programme:** Company Identity, Business Activities and Lifecycle  
**Baseline Commit:** `c792150e96864d8d0547cdc4a29d19ec967dd5f2` (production-accepted `main`, including CI-03 and migration `0095`)  
**Migration Authored (Local Only — NOT Applied to Hosted):** `database/migrations/0096_bl_01_02_onboarding_and_profile_management.sql`  
**Execution Boundary:** Local repository implementation, local disposable PostgreSQL verification, automated testing, builds, documentation, and local git commit only. **No hosted Supabase changes, hosted DDL/DML, Render/Vercel deployments, `git push`, BL-03/BL-04 work, `DSams Oven & Table/` edits, or `zList` edits were performed.**

---

## 1. Locked Owner Policy Compliance

| Decision | Binding Policy | How BL-01 / BL-02 Complied |
|---|---|---|
| **D-1** | Tenant-scoped administrators only can suspend a business. | Recorded as binding BL-03 constraint in `BOMI-COMPANY-IDENTITY-LIFECYCLE-PROGRAMME-RECONCILIATION-001.md`. No lifecycle suspension APIs or business-admin suspend authority added in BL-01/BL-02. |
| **D-2** | `archived` is terminal (`suspended` reversible). | Recorded as binding BL-03 constraint. `0096` explicitly excludes `status` from `bomi_app` column-level `UPDATE` on `tenants` and blocks `status` mutations via `bomi.enforce_organisation_profile_update()` on all hierarchy tables. |
| **D-3** | Reuse existing permission codes (`access.manage_grants`, `shared.manage_organisation`) at exact/appropriate scope; no new permission codes or grant backfills. | Zero new permission codes seeded and zero grant backfills performed. Both server authorization (`requireOrganisationProfileAuthority`) and independent PostgreSQL RLS (`bomi.current_actor_may_manage_organisation_profile`) reuse `access.manage_grants` and `shared.manage_organisation` strictly at the target scope, subject to `bomi.permission_grant_eligible_at_scope(...)` and `bomi.scope_within_operating_business(...)`. |

---

## 2. Deliverable 1 — BL-01 Implementation Report (Onboarding Completion & Identity Clarity)

### 2.1 Changes Made

- **Backend & Database (`apps/server`, `database/migrations/0096_...sql`):**
  - `GET /api/v1/business-activations` (`apps/server/src/api/business-activation.controller.ts`, `apps/server/src/modules/organisation/application/business-activation.ts`): Lists caller's visible activation requests so the PWA can safely resume interrupted Model A/B workflows without duplicate creation.
  - Made `provisionIndependentTenantActivation` and `linkActivationOnboardingSession` idempotent on repeat calls (returning `idempotent: true` for identical retries and `409` on conflicting session links).
  - Enriched `GET /api/v1/onboarding/:id` (`apps/server/src/modules/onboarding/application/onboarding.ts`) with linked `business_activation` metadata (`id`, `arrangement`, `status`, `initiator_user_account_id`, `owner_confirmed_at`, `provisioned_tenant_id`) so the PWA Review screen reflects the exact server Model A activation contract.
  - Extended `activateOnboardingSession` (`apps/server/src/modules/onboarding/application/onboarding-activation.ts`) to support reusing an active existing `legal_entities` row via `draft.business.existingLegalEntityId` (Topology #2: multiple operating businesses under one legal entity) and persist `registration_number`, `jurisdiction`, `profile_summary`, `contact_email`, and `contact_phone` at activation time.
  - Updated `bomi.provision_independent_tenant_for_initiator(p_legal_name)` in `0096` (guarded by `bomi.model_b_bootstrap` in `bomi.enforce_grant_administration()`) so Model B independent tenant provisioning grants the initiating owner tenant-root `access.manage_grants` (`provisioned_by = 'model_b_independent_provision'`) + `workflow.read` + `workflow.submit` inside the newly provisioned tenant — deliberately omitting `workflow.approve` to preserve no-self-approval and leaving the host tenant completely untouched.
  - Restored `construction_permission_grants` in `bomi.enforce_grant_administration()` (closing a latent trigger gap from `0021`/`0023` when activating `construction` businesses) and aligned `bomi.onboarding_activation_grant_allowed()` with `assertMayActivateOnboarding()` so tenant-root `access.manage_grants` holders (including Model B independent-tenant owners without `workflow.approve`) can write activation bootstrap grants for a distinct bootstrap subject.
- **PWA (`apps/web`):**
  - `apps/web/src/app/api/bomi/[...path]/route.ts`: Added `"business-activations"` to proxied roots.
  - `apps/web/src/app/api/session/tenant/route.ts`: New authenticated same-origin `POST { tenantId }` route that verifies tenant visibility via `/api/v1/tenants` and `/api/v1/auth/session`, updates `TENANT_COOKIE`, and clears `OPERATING_BUSINESS_COOKIE` when entering a freshly provisioned Model B independent tenant.
  - `apps/web/src/app/(app)/onboarding/new/page.tsx` & `apps/web/src/components/onboarding/AddBusinessOnboardingFlow.tsx`: Consumes `?arrangement=group|independent` from `/businesses/add`, executes Model A (`create` → `confirm-owner` → create draft with new or existing legal entity → `link-onboarding`) and Model B (`create` → `confirm-owner` → `provision-independent` → `/api/session/tenant` → create draft in new independent tenant), preserves in-flight state across retries to prevent duplicates, and clearly displays Organisation (Tenant) vs Legal Entity vs Operating Business boundaries.
  - Dedicated **Activities** onboarding step: `apps/web/src/app/(app)/onboarding/[id]/activities/page.tsx`, integrated into `OnboardingSessionSubNav.tsx`, `OnboardingSessionStepStrip.tsx`, `OnboardingSessionProgress.tsx`, `onboarding-draft-readiness.ts`, and `OnboardingIndustryActivitiesForm.tsx`. Business details link directly to **Activities** before Locations, People, and Review; `OnboardingDraftSectionForm.tsx` preserves unmanaged nested keys (such as `existingLegalEntityId`) across navigation.
  - `apps/web/src/lib/onboarding-permissions.ts`, `apps/web/src/lib/nav-access.ts`, and `apps/web/src/app/(app)/onboarding/[id]/review/page.tsx`: Aligned PWA `canActivateOnboardingSession()` and `/onboarding` navigation with the server Model A initiating-owner contract (`shared.initiate_business_activation` + confirmed Model A initiator).
  - `apps/web/src/components/app-frame/BusinessContextSwitcher.tsx` & `AppFrameClient.tsx`: Explicitly distinguish **Operating business** and **Organisation (Tenant)** across single-business and multi-business shells.

### 2.2 Model A & Model B Workflows

- **Model A (Group business under existing tenant):**
  1. Owner selects **Group business** on `/businesses/add` → `/onboarding/new?arrangement=group`.
  2. PWA calls `POST /api/v1/business-activations` (`arrangement: "model_a"`) → `POST /:id/confirm-owner` → creates onboarding draft in the host tenant (either creating a new Legal Entity or selecting an active existing Legal Entity) → `POST /:id/link-onboarding`.
  3. Owner completes Business Details → **Activities** (explicit selection required; zero default) → Locations → People (distinct bootstrap admin) → Review.
  4. Independent reviewer approves → initiating owner (via `shared.initiate_business_activation`) or tenant admin activates → business & selected `industry_module_activations` persist under the host tenant without creating an independent tenant.
- **Model B (Independent business under its own tenant):**
  1. Owner selects **Independent business** on `/businesses/add` → `/onboarding/new?arrangement=independent`.
  2. PWA calls `POST /api/v1/business-activations` (`arrangement: "model_b"`) → `POST /:id/confirm-owner` → `POST /:id/provision-independent` (`{ legalName }`) — creating a brand-new isolated tenant and bootstrapping the initiating owner with tenant-root `access.manage_grants`, `workflow.read`, and `workflow.submit` (never `workflow.approve`).
  3. PWA calls `POST /api/session/tenant` to switch session context into the new independent tenant and creates the onboarding draft directly inside it (never attached to the initiating host tenant).
  4. Independent reviewer approves → owner activates → independent Legal Entity, Business, and activities live exclusively in the new tenant.

### 2.3 BL-01 Verification & Limitations

- Verified end-to-end in `pnpm test:bl-01-02` (Tests 1–4 + 10) and `tests/bl-01-02-contracts.spec.ts` (9/9 unit tests).
- **Known operational note (by design):** In a freshly provisioned Model B tenant, BOMI's strict no-self-approval and no-self-grant rules still require a distinct reviewer (`workflow.approve`) and distinct bootstrap admin (`bootstrapAdminUserAccountId`) before activation. The initiating owner holds tenant-root `access.manage_grants` in the new tenant so they can invite/appoint those roles without service-role DB intervention.

---

## 3. Deliverable 2 — BL-02 Implementation Report (Organisational & Business Profile Management)

### 3.1 Field Ownership Matrix

| Entity | Table | Editable Profile Fields (BL-02) | Immutable / Excluded Fields | Authorised Scope (D-3) | Distinct From |
|---|---|---|---|---|---|
| **Tenant** (Organisation / Security Boundary) | `public.tenants` | `legal_name` (1–200 chars), `display_time_zone` (valid IANA TZ), `display_time_zone_label` (1–80 chars) | `id`, `status` *(BL-03)*, `created_at` | `access.manage_grants` or `shared.manage_organisation` at **`tenant`** scope only | Legal entities, operating businesses, storefronts |
| **Legal Entity** (Registered Legal Person) | `public.legal_entities` | `name` (1–200 chars), `registration_number` (nullable, ≤120 chars), `jurisdiction` (nullable, ≤120 chars) | `id`, `tenant_id`, `status` *(BL-03)*, `owner_user_account_id`, `created_at` | **`tenant`** or exact **`legal_entity`** scope | Tenant security boundary; operating trading names |
| **Operating Business** (Trading / Operational Unit) | `public.businesses` | `name` (1–200 chars), `profile_summary` (nullable, ≤1000 chars), `contact_email` (nullable email, ≤200 chars), `contact_phone` (nullable, ≤50 chars) | `id`, `tenant_id`, `legal_entity_id`, `status` *(BL-03)*, `owner_user_account_id`, `created_at` | **`tenant`** or exact **`business`** scope (and must match active `X-Bomi-Business-Id` if pinned) | Legal entity registration; public storefront (`commerce_storefronts`) |
| **Brand / Branch / Location** (Sub-nodes) | `public.brands`, `public.branches`, `public.locations` | `name` (1–200 chars) | `id`, `tenant_id`, parent FKs (`business_id`, `brand_id`, `branch_id`), `status`, `owner_user_account_id`, `created_at` | **`tenant`**, owning **`business`**, or exact node scope (respecting active `X-Bomi-Business-Id`) | Storefront presentation |
| **Customer-Facing Storefront** *(Existing — Untouched)* | `public.commerce_storefronts` | Managed separately via `/storefront` (`PATCH /api/v1/commerce/storefronts/:id`: `name`, `slug`, `public_config`, media) | Not mutated by BL-02 | Commerce storefront permissions | Internal `businesses` identity |

### 3.2 API & Validation Changes

- **Validation (`packages/validation/src/core-api.ts`):** Added `.strict()` schemas `tenantProfileUpdateSchema` (validating IANA timezone via `Intl.DateTimeFormat`), `legalEntityProfileUpdateSchema`, `businessProfileUpdateSchema`, and `organisationNodeNameUpdateSchema`. All reject empty payloads, invalid types/lengths, and unknown/immutable keys (`status`, `tenant_id`, `legal_entity_id`, `owner_user_account_id`, etc.) with `400`.
- **Server (`apps/server/src/modules/organisation/application/organisation-profile.ts`, `apps/server/src/api/organisation.controller.ts`):**
  - `GET /api/v1/organisation/tenant`
  - `PATCH /api/v1/organisation/tenant`
  - `PATCH /api/v1/organisation/legal-entities/:id`
  - `PATCH /api/v1/organisation/businesses/:id`
  - `PATCH /api/v1/organisation/brands/:id`
  - `PATCH /api/v1/organisation/branches/:id`
  - `PATCH /api/v1/organisation/locations/:id`
  - `GET /api/v1/organisation/profile-history` (scoped audit trail)
  - Updated `GET /api/v1/organisation/legal-entities` and `GET /api/v1/organisation/businesses` to return the new profile columns.
  - Every mutation derives tenant/actor/operating-business scope strictly from the authenticated session, verifies entity ownership in the authorised tenant (non-disclosing `404` cross-tenant), applies partial updates via `COALESCE`/explicit column sets preserving unrelated fields, and enforces D-3 authority in both API and PostgreSQL RLS.

### 3.3 Permission, Database RLS, Trigger & Audit Changes (`0096`)

- **D-3 Helper:** `bomi.current_actor_may_manage_organisation_profile(target_scope_type, target_scope_id)` checks active `access.manage_grants` or `shared.manage_organisation` at exact/permitted scope, `bomi.permission_grant_eligible_at_scope(...)`, and `bomi.scope_within_operating_business(...)` when `bomi.operating_business_id` is set.
- **Independent RLS Boundaries:**
  - Column-level `GRANT UPDATE (legal_name, display_time_zone, display_time_zone_label, updated_at) ON public.tenants TO bomi_app` (excludes `status`).
  - Added `tenants_admin_update` policy and replaced broad `is_active_member` `UPDATE` policies on `legal_entities`, `businesses`, `brands`, `branches`, and `locations` with strict `current_actor_may_manage_organisation_profile(...)` policies.
- **Immutability Trigger:** `bomi.enforce_organisation_profile_update()` (`BEFORE UPDATE` on `tenants`, `legal_entities`, `businesses`, `brands`, `branches`, `locations`) blocks `bomi_app` from modifying `id`, `created_at`, `status`, `tenant_id`, or parent FKs (`legal_entity_id`, `business_id`, `brand_id`, `branch_id`) and sets `updated_at = now()`.
- **Disabled Original Owner (`bomi.reject_inactive_owner()`):** Verified that `0095`'s `reject_inactive_owner()` permits `UPDATE` when `owner_user_account_id IS NOT DISTINCT FROM OLD.owner_user_account_id` while continuing to reject changing ownership to an inactive member. Covered directly in BL-02 Test 6 (editing both a Legal Entity and a Business whose original `owner_user_account_id` is `disabled`/`revoked`).
- **Audit Evidence:** Upgraded `bomi.record_organisation_change()` to support `tenants` (`id = tenant_id`), record `changed_fields` and `previous_values` on `UPDATE` (while retaining `previous_status` for CI-03), attached `tenants_audit`, and added scoped RLS read policy `audit_events_organisation_profile_admin_select` on `audit_events`.

### 3.4 PWA Changes (`apps/web`)

- Added `/management/organisation` (`apps/web/src/app/(app)/management/organisation/page.tsx`, `apps/web/src/components/management/OrganisationProfileManager.tsx`) linked from `ManagementSubNav.tsx` and `/management/page.tsx`.
- Clearly separates **Organisation (Tenant)**, **Legal Entities**, **Operating Businesses**, **Brands / Branches / Locations**, and a read-only callout linking to `/storefront` for customer-facing presentation.
- Respects active operating-business context (`operatingBusinessId`) so non-active sibling businesses are never presented as editable while pinned to another business, and renders scoped **Profile change history**.
- Allow-listed `PATCH` for `organisation/tenant` and `organisation/{legal-entities,businesses,brands,branches,locations}/:id` in `apps/web/src/app/api/bomi/[...path]/route.ts`.

---

## 4. Deliverable 3 — Combined Integration & Local Acceptance Matrix (G1–G9)

| Gate | Requirement | Verification Evidence | Status |
|---|---|---|---|
| **G1 — Identity model** | Tenant, Legal Entity and Operating Business clearly represented and presented | `BusinessContextSwitcher`, `AppFrameClient`, `AddBusinessOnboardingFlow`, `/management/organisation`, Topology #1–#4 tested in `test:bl-01-02` | **PASS** |
| **G2 — Onboarding** | Model A (new LE & existing LE) and Model B work end to end | `test:bl-01-02` Tests 1, 2, 4; `test:onboarding-wp04` (5/5 stages PASS) | **PASS** |
| **G3 — Activity selection** | Explicit selections persist, survive navigation, and are enforced by server with no default | `/onboarding/[id]/activities`, `tests/bl-01-02-contracts.spec.ts` (9/9 PASS), `test:bl-01-02` Tests 1–4 (`400 industry_modules_required` on empty) | **PASS** |
| **G4 — Profile management** | Supported tenant, legal entity, business and sub-node fields editable post-activation | `test:bl-01-02` Tests 5, 6, 10; `/management/organisation` compiled & built cleanly | **PASS** |
| **G5 — Security** | API and PostgreSQL RLS independently enforce scope, D-3 permissions, sibling & cross-tenant isolation, and immutability | `test:bl-01-02` Tests 7 & 8 (direct `bomi_app` SQL RLS updates blocked for ordinary member, business-B sibling, cross-tenant, and immutable column triggers); `test:isolation` | **PASS** |
| **G6 — Audit** | Material profile changes emit field-diff audit evidence with scoped visibility | `test:bl-01-02` Test 9 (`changed_fields`, `previous_values`, `tenants`/`legal_entities`/`businesses`, tenant vs business-scoped history isolation) | **PASS** |
| **G7 — Regression** | CI-03 and Multi-Business behaviour remains intact | `test:ci-03` (11/11), `test:multi-business-tranche3` (69/69), `test:multi-business-tranche2` (18/18), `test:onboarding-wp04` (PASS), `pnpm test` (146/146 suites, 673/673 tests) | **PASS** |
| **G8 — Build and quality** | Tests, type checks, lint (changed files) and production builds pass | `pnpm typecheck` (PASS), `pnpm build` (PASS — all packages + server + Next.js web), ESLint on all 33 BL-01/BL-02 files (0 errors, 0 warnings) | **PASS** |
| **G9 — Documentation** | Implementation, schema/field ownership, API, migration readiness and programme reconciliation complete | This report + updated `BOMI-COMPANY-IDENTITY-LIFECYCLE-PROGRAMME-RECONCILIATION-001.md` | **PASS** |

### 4.1 Test Commands & Observed Results

| Command | Result |
|---|---|
| `pnpm typecheck` | **PASS** — 9/9 workspace packages (`database` Prisma validate, `contracts`, `permissions`, `validation`, `apps/server`, `apps/web`) |
| `npx jest --runInBand tests/bl-01-02-contracts.spec.ts` | **PASS** — 1/1 suite, 9/9 tests |
| `pnpm test:bl-01-02` | **PASS** — 1/1 suite, 10/10 tests (disposable Docker Postgres 16 + migrations through `0096` + NestJS HTTP + direct `bomi_app` SQL RLS) |
| `pnpm test:ci-03` | **PASS** — 1/1 suite, 11/11 tests |
| `pnpm test:multi-business-tranche3` | **PASS** — 8/8 suites, 69/69 tests |
| `pnpm test:multi-business-tranche2` | **PASS** — 2/2 suites, 18/18 tests |
| `pnpm test:onboarding-wp04` | **PASS** — 5/5 stages (WP01 structural, WP04 structural, WP01 disposable DB, WP02 tenant-reviewer disposable DB, WP04 disposable gaps) |
| `pnpm test:isolation` | **PASS** — Full PostgreSQL 16 RLS, role-privilege, construction/finance/procurement/F&B/hospitality/AI/reporting isolation & session lifecycle (`session lifecycle: passed`, `tenant isolation: passed`) |
| `pnpm test` | **PASS** — 146/146 active suites (32 skipped env-gated DB suites), 673/673 tests |
| `pnpm build` | **PASS** — `@bomi/contracts`, `@bomi/permissions`, `@bomi/validation`, `@bomi/server`, `@bomi/web` (Next.js 15.5.29 production build) |
| `npx eslint <33 BL-01/BL-02 changed & new files>` | **PASS** — 0 errors, 0 warnings *(note: full repo `pnpm lint` reports 2 pre-existing unused-import errors in untouched `apps/server/src/modules/organisation/application/revoke-module-permission-grant.ts` from baseline `c792150`)* |

---

## 5. Deliverable 5 — Migration & Deployment Readiness (`0096`)

**Migration file:** `database/migrations/0096_bl_01_02_onboarding_and_profile_management.sql`  
**Hosted status:** **NOT APPLIED TO HOSTED SUPABASE** (authored for review & tested against local disposable PostgreSQL 16 only).

### 5.1 Order of Release (When Separate Owner Release Authorization Is Granted)

1. **Preflight (read-only on hosted Supabase):**
   - Confirm hosted schema head includes `0095` (`bomi.permission_grant_eligible_at_scope`, `bomi.reject_inactive_owner()` with unchanged-owner bypass).
   - Confirm `public.legal_entities` does not already have incompatible `registration_number`/`jurisdiction` columns and `public.businesses` does not have incompatible `profile_summary`/`contact_email`/`contact_phone` columns.
   - Check if `bomi_ai_task_worker_owner` role exists (no changes needed; `0096` does not alter `0095` worker functions).
2. **Backup:** Take a logical `pg_dump` / Supabase PITR checkpoint prior to applying `0096`.
3. **Apply `0096` BEFORE deploying Render API & Vercel PWA:**
   - All DDL in `0096` is additive (`ADD COLUMN IF NOT EXISTS`) or idempotent (`CREATE OR REPLACE FUNCTION`, `DROP POLICY IF EXISTS` / `CREATE POLICY`, `DROP TRIGGER IF EXISTS` / `CREATE TRIGGER`).
   - Safe for existing records (all new columns are nullable; zero data backfills; zero permission-grant mutations).
4. **Post-migration DB verification (read-only SQL):**
   - Verify new columns exist on `legal_entities` and `businesses`.
   - Verify `bomi_app` has column-level `UPDATE` on `tenants` (`legal_name`, `display_time_zone`, `display_time_zone_label`, `updated_at`) and **NOT** on `tenants.status`.
   - Verify RLS policies `tenants_admin_update`, `legal_entities_update`, `businesses_update`, `brands_update`, `branches_update`, `locations_update`, and `audit_events_organisation_profile_admin_select` are active.
   - Verify `tenants_audit` and `*_profile_update_guard` triggers exist.
5. **Deploy Render (`apps/server`) then Vercel (`apps/web`)**, followed by controlled non-destructive verification on a disposable tenant (never mutating D Sams or Acme).

### 5.2 Rollback / Recovery Guidance

- **Application rollback:** Safe to roll back Render/Vercel to `c792150` while `0096` remains applied (all new columns are nullable and ignored by `c792150`; tightened RLS policies remain valid for existing `c792150` flows).
- **Database rollback (only if strictly required):**
  - Drop triggers `*_profile_update_guard` and `tenants_audit`, drop policy `tenants_admin_update` and `audit_events_organisation_profile_admin_select`, `REVOKE UPDATE ON public.tenants FROM bomi_app`, and restore prior `0095`/`0094`/`0093` function bodies from version control. Keep nullable columns (`registration_number`, `jurisdiction`, `profile_summary`, `contact_email`, `contact_phone`) or drop only after confirming zero populated production values.

---

## 6. Deferred Items & Explicit Boundaries

- **BL-03 (Business & Tenant Lifecycle Management — migration `0097`):** Deferred to a separate mandate; D-1 and D-2 recorded as binding constraints.
- **BL-04 (Final Multi-Business Lifecycle Integration & Acceptance):** Deferred until after BL-03.
- **Hosted Supabase migration `0096`, Render/Vercel deployment, and `git push`:** Explicitly NOT executed under this mandate; awaiting separate owner release authorization.
- **Pre-existing baseline lint issue:** 2 unused imports in untouched `apps/server/src/modules/organisation/application/revoke-module-permission-grant.ts` (left untouched to avoid scope creep).
- **Unrelated workspace files:** `DSams Oven & Table/`, `zList`, and pre-existing untracked logs/docs remain completely untouched and unstaged.
