# BOMI-IMPL-014 — Platform Runtime Authentication, Core HTTP API and R9 Security Closure Scope Gate

Status: **AUTHORISED IMPLEMENTATION SCOPE.** The owner authorised `BOMI-IMPL-014`. This scope remains bounded; implementation handback is **IMPLEMENTED. NOT ACCEPTED.**

Date: 4 December 2026.  
Candidate Identifier: **`BOMI-IMPL-014`** _(registered in `docs/implementation/implementation-register.md`; implementation authorised)._

Authority reference: Authorised planning/documentation direction of 4 December 2026 (_Platform Operationalisation before further Construction domain expansion: Platform Operationalisation → Authenticated Core HTTP APIs → F&B/Business-Control APIs and PWA → D Sams deployment readiness_).

> **Gate rule:** The owner confirmed candidate identifier `BOMI-IMPL-014` and authorised implementation. No cloud provisioning, credentials, deployment, live database operations, or Git history operation is implied. This implementation records no owner acceptance.

---

## 0. Scope Separation and Work-Package Boundary Assessment

Review of candidate `BOMI-IMPL-014` requires **strict separation of concerns** so infrastructure dependencies or cross-layer work never obscure acceptance:

1. **Authentication and session security must be independently verifiable** without requiring domain controllers or external R2 object storage.
2. **Core HTTP APIs must have clear acceptance criteria independent of live Cloudflare R2 bucket availability**, using metadata + fail-closed/contract-tested storage ports rather than making a live R2 bucket an undocumented prerequisite.
3. **Full platform R9 remediation (`0014`) is pure PostgreSQL security engineering** and must carry explicit database security and privilege acceptance tests (both locally on disposable PostgreSQL 16.16 and against intended Supabase staging roles).
4. **Capabilities with materially different infrastructure or UI verification requirements must stay in separate subsequent work packages** (or provisional next packages) without prematurely assigning new package IDs here.

### Recommended Structure Under Existing `BOMI-IMPL-XXX-WP01` / Phased Conventions

Within candidate **`BOMI-IMPL-014`**, work is structured into **two independently verifiable sub-work-packages** (per Master Instruction §8, `BOMI-IMPL-014-WP01` and `BOMI-IMPL-014-WP02`), while live R2 integration, background queues, operational PWA screens, and Business-Control/F&B endpoints remain cleanly outside this package:

| Work Unit                                                                                                    | Proposed Assignment                                                                                                                                                     | Dependencies                                                       | Independent Acceptance Boundary                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`BOMI-IMPL-014-WP01` — Full Platform R9 Database Security Closure**                                        | Included in `BOMI-IMPL-014` (pure SQL/RLS + isolation verification).                                                                                                    | Accepted `0001`–`0013`.                                            | Accepted purely on disposable PG 16.16 catalog, `EXECUTE`/`TEMP`/nested-trigger/bypass verification (and Supabase staging role/`TEMP` verification once staging exists). Zero NestJS or R2 dependency. **R9 stays open until verified closure.**                                                                                                                                                                                                                                              |
| **`BOMI-IMPL-014-WP02` — Runtime Auth, Authorised Session Guard & Core HTTP APIs (Zero Live-R2 Dependency)** | Included in `BOMI-IMPL-014` (NestJS runtime + Core controllers over PG).                                                                                                | `WP01`, `IMPL-001`–`006`, ADR-004 ruling (`HS256` vs `JWKS`).      | Split cleanly into two verifiable verification gates inside `WP02`: **(a) Auth/Session gate** (`verifySupabaseAccessToken` + `openAuthorisedSession` guard + `/auth/session`/`/tenants`), independently testable before domain controllers; and **(b) Core API gate** (Organisation, Workforce, Workflow, Evidence metadata & Audit HTTP routes), fully testable and acceptable **without a live R2 bucket** (using `R2ObjectStorage` interface contracts & fail-closed unconfigured checks). |
| **Live R2 Bucket Integration & Byte/Checksum Lifecycle (`PLAT-R2-LIFECYCLE`)**                               | **EXCLUDED** from `BOMI-IMPL-014`; deferred to a separate later package/gate (`provisional IMPL-015` or separate post-R2 package once `ADR-007` bucket is provisioned). | `ADR-007` R2 bucket provisioning, `BOMI-IMPL-014`.                 | Requires live S3-compatible R2 endpoint, bucket CORS/credentials, real presigned PUT/GET round-trip, checksum verification, and retention/orphan rules. Kept completely out of `IMPL-014` so R2 never blocks Auth/Core API acceptance.                                                                                                                                                                                                                                                        |
| **Background Queue Activation (`pgmq` Workers, `PLAT-QUEUE-WORKERS`)**                                       | **EXCLUDED** (`BOMI-IMPL-015+` provisional track).                                                                                                                      | `ADR-002` worker host, `ADR-003` Supabase `pgmq`, `BOMI-IMPL-014`. | Asynchronous worker polling, transactional outbox, failed-job tables, and worker tenant-context restoration belong in their own reviewable slice.                                                                                                                                                                                                                                                                                                                                             |
| **Operational PWA & Placeholder Replacement (`apps/web`, `PLAT-BIZ-API-PWA`)**                               | **FULL PWA & `apps/web` CODE CHANGES EXCLUDED** (`BOMI-IMPL-015+` provisional track).                                                                                   | `BOMI-IMPL-014`, `ADR-001` Vercel Pro.                             | P16 role workspaces, offline capture/sync, Playwright E2E, WCAG 2.2 AA, and `apps/web/src/app/page.tsx` replacement belong with frontend/PWA delivery rather than backend Auth/API/R9 hardening.                                                                                                                                                                                                                                                                                              |

> **Candidate `IMPL-015` note:** Mentioning a provisional subsequent package (`BOMI-IMPL-015` candidate for Business-Control / F&B APIs + PWA or Live R2/Workers) is planning context only. No `BOMI-IMPL-015` identifier is assigned or registered here.

---

## 1. Objectives

Deliver BOMI's first independently verifiable **platform R9 database closure (`WP01`)** and **authenticated Core HTTP API runtime (`WP02`)** over the accepted `IMPL-001`–`013` database/domain kernel:

1. Close inherited **R9** trigger-depth and direct-helper exposure across migrations `0003`–`012` and shared `reporting_require_source`/`ai_require_source`, and establish verifiable effective-privilege and pooler checks for both local PostgreSQL 16.16 and the intended Supabase provisioning model (`WP01`).
2. Wire verified JWT authentication and `openAuthorisedSession` (`bomi_app` transaction boundary) into an independently verifiable NestJS Auth/Session HTTP layer (`WP02-a`).
3. Expose REST/OpenAPI Core HTTP endpoints (`P18`) for Organisation/Grants, Workforce, Workflow, Evidence metadata registration/annotation, and Audit reads (`WP02-b`), completely testable and acceptable independent of live R2 availability.

---

## 2. Existing Foundations Being Reused

- **`IMPL-001` & `IMPL-002`:** `apps/server` NestJS bootstrap, `packages/permissions` (`resolveAuthorisedTenant`), `verifySupabaseAccessToken`, `openAuthorisedSession`, `bomi_app` / `bomi_login` split, `R2ObjectStorage` port (used only via contract/fail-closed checks here), `foundation.yml` CI.
- **`IMPL-003`–`006` + `0006` grants:** Organisation hierarchy, activations, permission catalogue, `access.manage_grants` (`0006`), evidence metadata + audit triggers, workforce, workflow tasks/decisions/delegations.
- **`IMPL-010`–`013` shared patterns:** Typed refusal mapping (`42501`/`23514`/`23505` -> structured errors), `SECURITY DEFINER` (`search_path = pg_catalog`) trigger extraction pattern (`bomi.enforce_construction_references()`), and `scripts/database/tenant-isolation.mjs`.

---

## 3. In-Scope Capabilities

### `BOMI-IMPL-014-WP01` — Database R9 Security Closure

1. Additive migration `0014_r9_hardening.sql` + `014_r9_hardening_rls.sql` eliminating `pg_trigger_depth() < 1` as an authorisation boundary for request-callable functions across `0003`–`012`:
   - Refactor inherited helpers (`bomi.append_audit_event`, `bomi.workflow_task_state`, `bomi.effect_workflow_task_change`, `bomi.finance_invoice_scope`, `bomi.finance_account_is_in_scope`, `bomi.enforce_posted_journal_balance`, `bomi.supply_reference_scope`, `bomi.record_count_snapshot`, `bomi.enforce_stock_on_hand`, `bomi.enforce_receipt_posts_stock`, `bomi.fb_product_scope`, `bomi.fb_menu_scope`, `bomi.fb_order_scope`, `bomi.enforce_fb_production_stock`, `bomi.enforce_fb_waste_stock`, `bomi.enforce_fb_settlement_journal`, `bomi.enforce_movement_cause`, `bomi.enforce_fb_movement_claim`, `bomi.enforce_requisition_quantity`, `bomi.reporting_require_source`, `bomi.enforce_management_report_sources`, `bomi.ai_require_source`, `bomi.enforce_ai_analysis_sources`, `bomi.hospitality_reference`, `bomi.refuse_room_double_booking`, `bomi.enforce_hospitality_settlement`, and related validation paths) so internal reference/effect helpers execute strictly from `SECURITY DEFINER` (`SET search_path = pg_catalog`) callers/triggers and `EXECUTE` is **revoked from `PUBLIC`, `bomi_app`, and `bomi_login`** on every internal helper and `SECURITY DEFINER` trigger function.
   - Audit `0004` scope helpers (`department_scope`, `team_scope`, `position_scope`, `department_parent_is_safe`) similarly so no unnecessary `EXECUTE` exposure remains where callers can be `SECURITY DEFINER`.
   - Preserve `REVOKE TEMPORARY ON DATABASE` from `PUBLIC`, `bomi_app`, and `bomi_login` and verify full role/ACL behaviour locally and against Supabase staging provisioning roles.

### `BOMI-IMPL-014-WP02` — Authentication, Authorised Session & Core HTTP APIs

1. **Authentication & Authorised Session (`WP02-a`, independently verifiable):**
   - NestJS Auth Guard + Request Transaction Runner executing inside `openAuthorisedSession` (`SET LOCAL ROLE bomi_app`, `bomi.user_account_id`, `bomi.tenant_id`, automatic rollback and setting cleanup on commit/failure).
   - Updated JWT verifier per owner **ADR-004** ruling (HS256 or asymmetric `RS256`/`ES256` + `JWKS` caching & key rotation).
   - `GET /api/v1/auth/session` and `GET /api/v1/tenants` (active-membership discovery + explicit selected-tenant enforcement returning `401`/`403` fail-closed).
2. **Core HTTP Controllers & Contracts (`WP02-b`, independent of live R2):**
   - Versioned NestJS REST/OpenAPI controllers (`P18`):
     - **Organisation & Grants:** list/create legal entities, businesses, brands, branches, locations, module activations, `access.manage_grants`, and `module_access_grants`.
     - **Workforce:** list/create/update departments (`workforce.read + workforce.manage_structure` preserved), teams, positions, `recordEmployment`, assignments.
     - **Workflow:** submit task (`submitWorkflowTask`), record explicit decision (`recordWorkflowDecision`), escalate/delegate (`workflow.read` preserved).
     - **Evidence Metadata & Audit:** register `evidence_objects` metadata, list metadata/annotations (`evidence.read`), annotate (`evidence.annotate`), list `audit_events` (`audit.read`). _Object byte upload/download to live Cloudflare R2 is NOT required for Core Evidence metadata acceptance._
   - Validation schemas (`packages/contracts` / `packages/validation`), deterministic HTTP error mapper (`400`/`401`/`403`/`409`), OpenAPI `/docs` generation, and redacted structured logging (`docs/operations/monitoring.md`).

---

## 4. Explicit Exclusions

- **No live Cloudflare R2 bucket dependency, presigned PUT/GET round-trip verification, or object-byte retention automation** (deferred to `PLAT-R2-LIFECYCLE`).
- **No `apps/web` PWA UI work or placeholder replacement** (deferred to Business-Control/PWA operationalisation; `apps/web/src/app/page.tsx` remains untouched here).
- **No Business-Control or Industry HTTP controllers:** Finance, Procurement, Inventory, Assets, Food & Beverage, Reporting, AI, Hospitality, and Construction HTTP routes remain out of scope.
- **No `P10 C4–C12` Construction domain schema or tables.**
- **No `pgmq` background worker loops or `Resend` email dispatch.**
- **No `authority_limits.enforcement` activation** (control stays `'not_enforced'` unless separately approved in a later dedicated control change; **accepting `BOMI-IMPL-014` never implicitly activates `authority_limits`**).
- **No production provisioning, live client data, payments, or CCTV (`DEC-023`).**

---

## 5. Dependencies

1. **Accepted Domain & Session Baseline:** Accepted `BOMI-IMPL-001` through `BOMI-IMPL-013` (met).
2. **Required Pre-Execution Decisions (`BOMI-PLATFORM-OPERATIONALISATION-GOVERNANCE.md`):**
   - Owner confirmation of candidate ID `BOMI-IMPL-014` and `WP01`/`WP02` split.
   - Owner resolution of **ADR-004** JWT mode (`HS256` vs `JWKS`) required before `WP02-a` coding.
   - Owner resolution of **ADR-002**, **ADR-003** (Supabase staging), and **ADR-011** (monitoring) required before any **staging deployment/verification** of `WP01`/`WP02` (local disposable PG 16.16 verification of `WP01` & `WP02` has zero cloud dependency).

---

## 6. Security and Control Requirements

### `WP01` — Mandatory R9 Acceptance & Verification Criteria

R9 closure **must not** rely solely on verifying that `EXECUTE` or `TEMPORARY` was revoked. Verification must cover **both (a) local disposable PostgreSQL 16.16** AND **(b) explicit pre-live verification against the actual Supabase staging database and connection pooler** once staging is provisioned:

1. Effective privileges (`pg_default_acl`, `pg_roles`, `pg_auth_members`, `pg_database.datacl`, `has_database_privilege(..., 'TEMP')`, `has_schema_privilege`, `table_privileges`, `column_privileges` / `pg_attribute.attacl`) for `PUBLIC`, `bomi_app`, `bomi_login`, and provisioning/owner roles (`postgres`, `supabase_admin`, etc.).
2. Function ownership (`proowner`) and `SECURITY DEFINER` (`prosecdef=true`) vs `SECURITY INVOKER` (`prosecdef=false`) configuration across all `bomi.*` helpers and triggers.
3. Function `EXECUTE` grants (`pg_proc.proacl` / `routine_privileges`) proving zero `EXECUTE` for `PUBLIC`, `bomi_app`, and `bomi_login` on all internal resolvers, effect helpers, and `SECURITY DEFINER` triggers.
4. `search_path` lock (`proconfig = ["search_path=pg_catalog"]`) on every affected function.
5. Trigger and chained/nested-trigger execution (`record_fb_production` -> `record_stock_movement`, `record_posted_journal`, `settle_hospitality_stay`, `prepare_management_report`, `record_ai_analysis`, `record_construction_progress`, `verify_construction_progress`) proving legitimate `bomi_app` operations succeed without `EXECUTE` on internal definer helpers.
6. Explicit regression coverage of `bomi.reporting_require_source(...)`, `bomi.ai_require_source(...)`, and all relevant `0003`–`012` triggers/helpers listed in §3.
7. Actual **Supabase staging database and Supavisor/PgBouncer pooler** verification proving `REVOKE TEMPORARY ON DATABASE` holds under managed Supabase roles and `SET LOCAL ROLE bomi_app` + `set_config(..., true)` behave cleanly across pooled connections _(explicitly distinguished from local Docker PG 16.16 results)_.
8. Adversarial bypass attempts: direct `SELECT`/call of internal helpers (`42501`), `CREATE TEMP TABLE` + temporary trigger bypass attempts (including negative simulation where a temporary trigger attempts to invoke `0003`–`012` helpers even if `TEMP` existed), nested-trigger spoofing, search-path shadowing, and unauthorised role switching.

> **Strict closure rule:** **R9 must not be described as closed** until `WP01` implementation AND independent verification (including Supabase staging role verification before cloud exposure) demonstrate closure.

### `WP02` — HTTP Auth & Core API Control Requirements

- Zero trust of client-supplied actor IDs, tenant IDs, or roles; `openAuthorisedSession` is the sole tenant/transaction entry path.
- Disabled accounts, unknown subjects, bad/expired/wrong-aud/iss JWTs, suspended memberships, and unselected/unauthorised tenants return `401`/`403` without running protected domain SQL and without leaking row existence.
- `authority_limits.enforcement` stays `'not_enforced'`.
- Core Evidence HTTP routes operate solely on metadata + `R2ObjectStorage` port contracts without requiring live cloud buckets or exposing secrets.

---

## 7. Acceptance Criteria

1. **`WP01` Independent Acceptance:** Full local PG 16.16 catalog inspection + adversarial R9 bypass tests + all `0001`–`014` isolation cases pass (`0` skipped); Supabase staging role/pooler checklist defined (and executed once staging exists before R9 can be marked closed in cloud).
2. **`WP02-a` Independent Acceptance (Auth & Session):** JWT guard + `openAuthorisedSession` + `/auth/session` & `/tenants` pass integration and negative auth/pool-reuse tests over real PG `bomi_login` -> `bomi_app`.
3. **`WP02-b` Independent Acceptance (Core HTTP APIs):** Organisation/Grants, Workforce, Workflow, Evidence metadata, and Audit HTTP controllers pass DTO validation, OpenAPI `/docs` check, deterministic `401`/`403`/`409` refusal tests, and tenant/node isolation tests **with zero live R2 bucket dependency**.
4. **Compatibility & Continuity:** All prior `IMPL-001`–`013` test suites (`jest`, `tsc`, `eslint`, `prisma validate`, `run-isolation.mjs`) pass cleanly with zero regressions.

---

## 8. Verification Requirements

Before handback as **`IMPLEMENTED. NOT ACCEPTED.`**:

- `prisma validate` (if schema touched), workspace `tsc --noEmit`, `eslint`, `prettier --check`.
- Jest unit tests (guards, HS256/JWKS verifier, DTO validation, error translation, OpenAPI).
- HTTP integration suite against real disposable PostgreSQL (`bomi_login` -> `openAuthorisedSession` -> `bomi_app`), verifying connection pool cleanup, rollback on errors, and multi-tenant isolation.
- Full `scripts/database/run-isolation.mjs` across `0001`–`014`, explicit R9 pre-fix/post-fix regression matrix for `0003`–`012` + reporting + AI helpers, and effective-privilege catalog probe.
- Separate **Supabase staging verification evidence** explicitly distinguished from local PG 16.16 results when staging exists.

---

## 9. Deferred Capabilities

Tracked in `docs/implementation/deferred-scope-register.md` (this package must reconcile the deferred-scope register on handback and acceptance):

- Live R2 bucket provisioning, byte/checksum round-trip & lifecycle (`PLAT-R2-LIFECYCLE`).
- Business-Control & F&B HTTP APIs + full `P16` PWA screens + `apps/web` placeholder replacement (`PLAT-BIZ-API-PWA`, `PLAT-OFFLINE-SYNC`).
- `pgmq` workers (`PLAT-QUEUE-WORKERS`), monitoring alerts (`PLAT-OBSERVABILITY`), backup/restore drill (`PLAT-BACKUP-RECOVERY`).
- Hospitality & Construction HTTP/PWA layers + `P10 C4–C12` + `D Sams` deployment gate + Production (`DEC-023`).

---

## 10. Risks and Inherited Residuals

- **All eight inherited residuals (`RES-1`–`RES-8`) remain open unchanged** (never closed/waived by this package).
- **R9** remains a **bounded open platform residual** until `WP01` is implemented and independently verified locally and against Supabase staging roles.
- **`authority_limits.enforcement`** remains **`not_enforced`** (`IMPL-014` acceptance does not activate it).
- **Supavisor/PgBouncer pooling risk:** Supabase transaction pooling interaction with `SET LOCAL ROLE bomi_app` and transaction-local `set_config` must be explicitly verified on staging before live runtime acceptance.

---

## 11. Required Owner Decisions Before Authorisation

1. Confirm candidate package ID **`BOMI-IMPL-014`** and approve the `WP01` (R9 Database Closure) + `WP02` (Auth/Session & Core HTTP APIs, zero live-R2 dependency) scope separation above.
2. Confirm excluding live R2 integration, `pgmq` workers, and `apps/web` PWA changes from `BOMI-IMPL-014` into subsequent provisional deliverables.
3. Resolve **ADR-004** JWT mode (`HS256` vs `JWKS`) for `WP02-a`, and **ADR-001/002/003/007/009/011** staging governance decisions (`BOMI-PLATFORM-OPERATIONALISATION-GOVERNANCE.md`) prior to staging verification/provisioning.
4. Confirm **`authority_limits.enforcement`** stays disabled (`not_enforced`) in `IMPL-014` until its rules (`§3.B` of governance doc) are separately approved, implemented, and tested.

---

## 12. Implementation Handback and Acceptance Requirements

Upon completion, the engineering agent must:

- Hand back as **`IMPLEMENTED. NOT ACCEPTED.`** in `docs/implementation/BOMI-IMPL-014.md`.
- Reconcile `docs/implementation/deferred-scope-register.md` explicitly identifying capabilities completed, partially completed, remaining deferred, newly deferred, changed dependencies/risks, and new owner decisions.
- Report exact `WP01` / `WP02` test results, clearly separating **disposable local PostgreSQL 16.16** runs from **Supabase staging** verification.
- Obtain independent source-level security/review verification before separate owner acceptance.
