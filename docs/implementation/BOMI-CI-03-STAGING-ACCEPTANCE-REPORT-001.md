# CI-03 — Hosted Staging Release and Acceptance Report

**Report ID:** `BOMI-CI-03-STAGING-ACCEPTANCE-REPORT-001`  
**Mandate reference:** `docs/implementation/BOMI-CI-03-POST-ACTIVATION-ACTIVITY-MANAGEMENT-MANDATE-001.md` (commit `c7a5668`)  
**Local acceptance baseline:** `docs/implementation/BOMI-CI-03-IMPLEMENTATION-AND-LOCAL-ACCEPTANCE-001.md`  
**Date (UTC):** 2027-01-01  
**Evidence (machine-local, gitignored):** `.local/ci-03-staging-acceptance.json`  
**Verification harness:** `scripts/hosted/ci-03-staging-acceptance.mjs`

---

## 1. Definitive Staging Decision

## **CI-03 Hosted Staging Release: STAGING ACCEPTED**

All CI-03 staging acceptance gates (**G-1** through **G-8**) are **PASS** against the live hosted staging database (`wadhuazwjgyvdcfceunu`), live Render staging API (`https://bomi-gtxf.onrender.com`), and live Vercel staging PWA (`https://bomi-murex.vercel.app`), with **zero 5xx responses**, **40/40 live staging checks passing**, and **zero mutations** to D Sams Oven & Table, Acme Building And Construction Nig Ltd, production, `DSams Oven & Table/`, or `zList/`.

**Production deployment (`G-9`) remains NOT AUTHORIZED and requires separate explicit approval.**

---

## 2. Release Identifiers and Execution Sequence

To eliminate any pre-migration 5xx window under Render's `autoDeploy: yes` configuration on `main`, the pre-migration backup and migration `0095` were applied and verified on hosted staging **before** pushing commit `49b9466a2bbe8317bdffa5ba7f0ded9724609e47` to `origin/main` (strictly maintaining the rule *"Deploy the API to Render only after migration verification"*).

| Artifact | Value / Identifier | Verification |
|---|---|---|
| **GitHub repository & branch** | `https://github.com/vince13/BOMI.git` (`refs/heads/main`) | `git ls-remote origin refs/heads/main` = `49b9466a2bbe8317bdffa5ba7f0ded9724609e47` |
| **Released implementation commit SHA** | `49b9466a2bbe8317bdffa5ba7f0ded9724609e47` | Base `c7a5668`; `DSams Oven & Table/` & `zList/` excluded |
| **Hosted staging database target** | Supabase staging `wadhuazwjgyvdcfceunu` (`aws-0-eu-west-1.pooler.supabase.com:5432/postgres`) | Confirmed staging tenant set (`Pooler Rehearsal Tenant A`, `IMPL-018 Pilot Activation Tenant (disposable)`, `D Sams Oven & Table`, etc.) |
| **Pre-migration staging backup** | `.local/backups/bomi-staging-ci-03-pre-0095-20270101.dump` (gitignored, 5.4 MB) | SHA-256 `a24323dfa9d5c158e774e0b5851e03a31075d8030742553531b5786edde43383`; `pg_restore --list` verified **4,044 TOC entries** incl. `industry_module_activations`, `fb_permission_grants`, `audit_events` |
| **Migration `0095`** | `database/migrations/0095_ci_03_module_activation_authorization.sql` | Applied via `HOSTED_EXECUTION_APPROVED=1 pnpm db:apply-multi-business-0095`; verified via `pnpm db:verify-multi-business-0095` (`ok: true`, `missing_functions: []`) |
| **Render staging API** | Service `srv-dcbdslflk1mc73d6v2qg` (`https://bomi-gtxf.onrender.com`), Deploy **`dep-dcrr9sgjo6nc73bk4vkg`** | Status `live` (`finishedAt: 2027-01-01T14:16:45Z`); `GET /health` `200`, `GET /health/ready` `200`, `GET /health/grant-routing` `buildCommit: 49b9466a2bbe8317bdffa5ba7f0ded9724609e47`; **0** `5xx` request logs since `14:15:00Z` |
| **Vercel staging PWA** | `https://bomi-murex.vercel.app`, Deployment **`ExaNEAYvkqRAyiJ1PPWqtqFk7L4F`** (`https://vercel.com/vincents-projects-634c172c/bomi/ExaNEAYvkqRAyiJ1PPWqtqFk7L4F`) | GitHub commit status `state: success` (`Deployment has completed`, `2027-01-01T14:16:30Z`); `GET /api/health` `200`, `GET /login` `200`, `GET /register` `200`, `GET /store/demo` `200`, `GET /management/access` `307 -> /login?next=%2Fmanagement%2Faccess` |

---

## 3. Migration `0095` Verification Evidence

Read-only verification (`pnpm db:verify-multi-business-0095`) and privilege audit on `wadhuazwjgyvdcfceunu`:

- **`multi_business_0095_verify_ok`:** `ok: true`, `missing_functions: []`
- `cross_module_checks_both: true`
- `grant_admin_eligibility: true`
- `inactive_owner_update_preserved: true`
- `audit_previous_status: true`
- `activity_history_policy: true` (`audit_events_activity_grant_admin_select`)
- `audit_trigger_not_app_executable: true`
- **Function ACL audit (`has_function_privilege`):**
  - `bomi_app` has `EXECUTE = true` and `PUBLIC` has `EXECUTE = false` on: `bomi.permission_industry_module`, `bomi.module_active_for_grant_scope`, `bomi.permission_grant_eligible_at_scope`, `bomi.actor_has_operational_grant_for_business`, `bomi.authorised_operating_contexts`, `bomi.current_actor_may_cross_module`, `bomi.current_actor_holds_grant_administration`, `bomi.current_actor_holds_fb_permission`, `bomi.reject_inactive_owner`.
  - `bomi.record_organisation_change()` has `bomi_app = false` and `PUBLIC = false`.

---

## 4. Hosted Staging Acceptance Test Results (`40 / 40 PASS`)

Executed via `node scripts/hosted/ci-03-staging-acceptance.mjs` against live Render (`49b9466`), live Vercel (`ExaNEAYvkqRAyiJ1PPWqtqFk7L4F`), and hosted staging DB (`wadhuazwjgyvdcfceunu`).

- **Run 1 note (harness defect, zero product defect):** First run passed 19/21 checks before stopping on two harness-only bugs: (1) the script looked up `g.code` instead of `g.permission_code` on `GET /api/v1/organisation/module-permission-grants`; (2) the script sent `x-operating-business-id` on the `legal_entity` impact-preview check (correctly rejected with `403 operating_context_scope_mismatch` before reaching exact-scope validation). Fixing both harness lines required zero server/web/DB changes.
- **Run 2 (complete run): `40 / 40 PASS, 0 FAIL`**.

### Summary of Verified Scenarios on Live Staging

| Area | Verified Live Staging Evidence | Result |
|---|---|---|
| **Deployments & Health** | GitHub `main` SHA `49b9466`; Render `/health`, `/health/ready`, `/health/grant-routing` (`buildCommit: 49b9466`); Vercel `/api/health`, `/login`, `/register`, `/store/demo`, `/management/access` (`307 -> /login`); 0 Render `5xx` logs | **PASS (6/6)** |
| **Activation Lifecycle** (on disposable `Pilot Hosted` `25aec17c-...`) | Register `hospitality` (`201`, activation `f8068a98-...`), idempotent re-register (`201`, `alreadyApplied: true`), withdraw (`200`, `previousStatus: "active"`), idempotent re-withdraw (`200`, `alreadyApplied: true`), duplicate `POST` on withdrawn (`409 module_activation_withdrawn_exists`), malformed ID (`400 validation_failed`), reactivate (`200`, `previousStatus: "withdrawn"`), idempotent re-reactivate (`200`, `alreadyApplied: true`) | **PASS** |
| **Exact-Scope Impact Preview** | Business preview (`200`, `current: ["food_and_beverage","hospitality"]`, `proposed: ["food_and_beverage"]`, `industryCount: 1`); inherited `branch` (`9008c1db-...`) -> `400 module_not_active`; inherited `location` (`ca4854eb-...`) -> `400 module_not_active`; unactivated `legal_entity` (`2ec7ed74-...`) -> `400 module_not_active` | **PASS** |
| **P-1 Preserve Grants & Immediate Ineligibility** | Before withdraw: `hospitality.manage_rooms` grant (`679760c4-...`) visible in `effective-permissions` and `POST /api/v1/hospitality/room-categories` returns `201`. After withdraw: DB row `679760c4-...` preserved `status = 'active'`; `effective-permissions` immediately omits `hospitality.manage_rooms` (keeps `food_and_beverage.read`); `POST /api/v1/hospitality/room-categories` denied `403 permission_denied`; new grant `hospitality.read` denied `400 permission_not_eligible`; template `business_hospitality_read` denied `400 permission_not_eligible`. After reactivate: `hospitality.manage_rooms` returns in `effective-permissions` with grant count unchanged (`1 -> 1`). | **PASS** |
| **Audit History & Actor Attribution** | `GET /api/v1/organisation/module-activations/history` returns `200` with audit event `ab4e96f7-...` attributing `actor_user_account_id: a0190180-0000-4000-8000-000000000002`, `payload.previous_status: "active"`, `payload.status: "withdrawn"` | **PASS** |
| **P-2 Explicit Audited Revocation & Cleanup** | Restored `Pilot Hosted` `hospitality` to `withdrawn`; explicitly revoked test grant `679760c4-...` via `PATCH /api/v1/organisation/module-permission-grants/:id` (`200`, `alreadyRevoked: false`, `grantTable: "hospitality_permission_grants"`); repeat revoke idempotent (`200`, `alreadyRevoked: true`); DB confirms `status = 'revoked'` + audit row `195f9618-...` | **PASS** |
| **Authorization & Isolation** | Unauthorized operator (`a0190180-...0006`) denied `403` on `PATCH`, `impact-preview`, and `history`; cross-tenant actor (`Hosted Assurance Tenant B`) receives non-disclosing `404 module_activation_not_found`; D Sams business-only admin (`8f5008a2-...`) gets `200` on own D Sams preview, `403` on Acme preview, `403` on `tenant_bootstrap_admin` template apply, and `403 operating_business_not_authorised` with Acme operating header | **PASS** |
| **MB-WP11 Commerce Isolation & Eligibility** | Acme `hospitality.read` grant rejected `400 permission_not_eligible`; D Sams storefronts `1`, Acme storefronts `0`, cross-business storefront read `403`; D Sams orders `1`, Acme orders `0`; before/after DB snapshot confirms D Sams & Acme activations and grant summaries **100% unchanged** | **PASS** |

---

## 5. CI-03 Staging Acceptance Gate Matrix

| Gate | Criterion | Staging Decision | Evidence |
|---|---|---|---|
| **G-1** | Withdraw + reactivate API implemented with audit and idempotency | **PASS** | Live Render `dep-dcrr9sgjo6nc73bk4vkg` (`49b9466`), `ci-03-staging-acceptance.mjs` (40/40 PASS), audit event `ab4e96f7-...` |
| **G-2** | Impact preview available to authorized users with exact-scope validation | **PASS** | Live business preview `200` + exact-scope `400 module_not_active` on `branch`, `location`, `legal_entity` |
| **G-3** | PWA supports list / add / withdraw / reactivate with confirmation, preview & scoped access controls | **PASS** | Vercel deploy `ExaNEAYvkqRAyiJ1PPWqtqFk7L4F` (`success` on `49b9466`), `/api/health` & `/login` `200`, `/management/access` auth guard `307`, `@bomi/web build` PASS |
| **G-4** | **P-1 verified:** withdraw preserves grant rows while blocking operational actions & new grants/templates | **PASS** | Grant `679760c4-...` preserved `active` in DB; `POST /api/v1/hospitality/room-categories` `403`; new grant & template `400 permission_not_eligible`; reactivation restores eligibility without recreating grants |
| **G-5** | **P-2 verified:** ineligible grants visible; explicit audited revoke path exercised & idempotent | **PASS** | `PATCH /api/v1/organisation/module-permission-grants/679760c4-...` `200` + idempotent repeat `200` + DB `revoked` & audit `195f9618-...` |
| **G-6** | Automated suite green (local regression + live hosted staging suite) | **PASS** | Local: `test:ci-03` 11/11, `module-eligibility` 4/4, `test:multi-business-tranche3` 69/69, affected disposable suites PASS; Hosted staging: `ci-03-staging-acceptance.mjs` 40/40 PASS |
| **G-7** | MB-WP11 commerce isolation re-spot-checked | **PASS** | Cross-storefront `403`, Acme orders `0`, D Sams orders `1`, Acme `hospitality.read` `400 permission_not_eligible`, zero mutation on Acme/D Sams |
| **G-8** | Documentation updated (implementation report, staging acceptance report, investigation §17/§18) | **PASS** | `BOMI-CI-03-STAGING-ACCEPTANCE-REPORT-001.md`, `BOMI-CI-03-IMPLEMENTATION-AND-LOCAL-ACCEPTANCE-001.md`, `BOMI-COMPANY-IDENTITY-ACTIVITY-ONBOARDING-LIFECYCLE-INVESTIGATION-001.md` |
| **G-9** | Production | **NOT AUTHORIZED (N/A for staging)** | Production DB and deployments untouched; requires separate explicit owner approval |

---

## 6. Boundary Confirmation

- **Production database / production deployments:** **Untouched.**
- **Acme Track A / D Sams persistent business data:** **Untouched** (verified by before/after database snapshot in `ci-03-staging-acceptance.mjs`).
- **`DSams Oven & Table/` and `zList/`:** **Untouched and excluded from Git.**
- **Deferred items (unchanged):** CI-03.1 (Industries sidebar nav filtering), CI-07 (Acme Track A), and production promotion (separate authorization required).
